import bcrypt from 'bcryptjs'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { z } from 'zod'
import { closeDatabase, connectDatabase } from './database.js'

const promptPassword = (label) => new Promise((resolve, reject) => {
  if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
    reject(new Error('Run npm run employee:create in an interactive terminal so the password can be entered privately.'))
    return
  }

  let password = ''
  stdout.write(label)
  stdin.setRawMode(true)
  stdin.resume()
  const cleanup = () => {
    stdin.removeListener('data', onData)
    stdin.setRawMode(false)
    stdout.write('\n')
  }
  const onData = (chunk) => {
    for (const byte of chunk) {
      if (byte === 3) {
        cleanup()
        reject(new Error('Employee setup was cancelled.'))
        return
      }
      if (byte === 13 || byte === 10) {
        cleanup()
        resolve(password)
        return
      }
      if (byte === 8 || byte === 127) {
        if (password.length > 0) {
          password = password.slice(0, -1)
          stdout.write('\b \b')
        }
        continue
      }
      if (byte >= 32 && byte <= 126) {
        password += String.fromCharCode(byte)
        stdout.write('*')
      }
    }
  }
  stdin.on('data', onData)
})

const prompts = createInterface({ input: stdin, output: stdout })

try {
  const database = await connectDatabase()
  const users = database.collection('users')
  if (await users.findOne({ role: 'employee' }, { projection: { _id: 1 } })) {
    throw new Error('An employee login already exists. This initial setup command can only be used once.')
  }

  const identity = z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(254),
  }).parse({
    name: await prompts.question('Employee full name: '),
    email: await prompts.question('Employee email: '),
  })
  const email = identity.email.toLowerCase()
  prompts.close()

  const password = await promptPassword('Employee password (8-72 characters; input hidden): ')
  const passwordAgain = await promptPassword('Confirm password (input hidden): ')
  if (password !== passwordAgain) throw new Error('The passwords did not match.')
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('Password must be at least 8 characters and no more than 72 bytes.')
  }

  const passwordHash = await bcrypt.hash(password, 12)
  await users.insertOne({
    fullName: identity.name,
    email,
    passwordHash,
    role: 'employee',
    createdAt: new Date(),
    updatedAt: new Date(),
  })
  console.log(`Employee login created for ${email}.`)
} catch (error) {
  prompts.close()
  console.error(error.message)
  process.exitCode = 1
} finally {
  await closeDatabase()
}
