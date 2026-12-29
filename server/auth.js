import jwt from 'jsonwebtoken'
import { ObjectId } from 'mongodb'
import { config } from './config.js'
import { getDatabase } from './database.js'

export const sessionCookie = 'bank_session'
export const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
  maxAge: 4 * 60 * 60 * 1000,
}
const clearCookieOptions = {
  httpOnly: cookieOptions.httpOnly,
  secure: cookieOptions.secure,
  sameSite: cookieOptions.sameSite,
  path: cookieOptions.path,
}

export const setSessionCookie = (response, userId) => {
  const token = jwt.sign({ sub: String(userId) }, config.jwtSecret, { expiresIn: '4h' })
  response.cookie(sessionCookie, token, cookieOptions)
}

export const clearSessionCookie = (response) => response.clearCookie(sessionCookie, clearCookieOptions)

export const requireAuth = (request, response, next) => {
  const token = request.cookies[sessionCookie]
  if (!token) {
    response.status(401).json({ error: 'Please sign in to continue.' })
    return
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret)
    if (typeof payload.sub !== 'string' || !ObjectId.isValid(payload.sub)) {
      response.status(401).json({ error: 'Your session is invalid. Please sign in again.' })
      return
    }
    request.userId = new ObjectId(payload.sub)
    next()
  } catch {
    clearSessionCookie(response)
    response.status(401).json({ error: 'Your session has expired. Please sign in again.' })
  }
}

export const requireEmployee = (request, response, next) => {
  requireAuth(request, response, (error) => {
    if (error) {
      next(error)
      return
    }
    getDatabase().collection('users').findOne(
      { _id: request.userId },
      { projection: { role: 1 } },
    )
      .then((employee) => {
        if (!employee) {
          response.status(401).json({ error: 'Your employee account no longer exists.' })
          return
        }
        if (employee.role !== 'employee') {
          response.status(403).json({ error: 'Employee access is required.' })
          return
        }
        next()
      })
      .catch(next)
  })
}
