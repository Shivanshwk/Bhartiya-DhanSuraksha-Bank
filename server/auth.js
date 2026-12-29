import jwt from 'jsonwebtoken'
import { config } from './config.js'
import { pool } from './database.js'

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
    if (typeof payload.sub !== 'string' || !/^\d+$/.test(payload.sub)) {
      response.status(401).json({ error: 'Your session is invalid. Please sign in again.' })
      return
    }
    request.userId = Number(payload.sub)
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
    pool.execute('SELECT role FROM users WHERE id = ?', [request.userId])
      .then(([rows]) => {
        if (!rows[0]) {
          response.status(401).json({ error: 'Your employee account no longer exists.' })
          return
        }
        if (rows[0].role !== 'employee') {
          response.status(403).json({ error: 'Employee access is required.' })
          return
        }
        next()
      })
      .catch(next)
  })
}
