// Sign-in, sign-out and the demo. Everything else goes through the OData service.
const crypto = require('node:crypto')
const cds = require('@sap/cds')
const express = require('express')
const { rateLimit } = require('express-rate-limit')
const session = require('./session')
const passwords = require('./passwords')
const workspaces = require('./workspaces')

const WORKDAY = 8 // hours
const ROLES = ['clerk', 'auditor']
const isDemoAllowed = () => process.env.PUBLIC_DEMO === 'true' || process.env.NODE_ENV !== 'production'
const limit = (max, minutes, options) => rateLimit({
  limit: max, windowMs: minutes * 60 * 1000, legacyHeaders: false,
  message: { message: 'Too many attempts. Please try again later.' }, ...options
})

const router = express.Router()
router.use(express.json({ limit: '10kb' }))

/** Runs a handler in one database transaction and passes errors on. */
const handle = handler => (req, res, next) => cds.tx(() => handler(req, res)).catch(next)

router.get('/me', handle(async (req, res) => {
  const user = session.read(req)
  if (!user || !(await workspaces.exists(user.workspace))) return res.json({ demoAllowed: isDemoAllowed() })
  res.json({ demoAllowed: isDemoAllowed(), id: user.id, role: user.role, demo: Boolean(user.demo) })
}))

// Starts the demo, or switches the role inside the same workspace.
router.post('/demo', limit(30, 10), handle(async (req, res) => {
  const { role } = req.body ?? {}
  if (!isDemoAllowed() || !ROLES.includes(role)) return res.status(400).json({ message: 'The demo is not available.' })
  const current = session.read(req)
  let workspace = current?.demo && await workspaces.exists(current.workspace) ? current.workspace : null
  if (!workspace) {
    await workspaces.removeOldDemos()
    workspace = await workspaces.createDemo()
  }
  session.start(res, { id: `demo-${role}-${workspace.slice(0, 8)}`, role, workspace, demo: true }, workspaces.DEMO_DAYS * 24)
  res.json({ role })
}))

router.post('/demo/reset', limit(30, 10), handle(async (req, res) => {
  const user = session.read(req)
  if (!user?.demo || !(await workspaces.exists(user.workspace))) return res.status(401).json({ message: 'Start the demo first.' })
  await workspaces.resetDemo(user.workspace)
  res.json({})
}))

// Comparing with a hash also for unknown names takes the same time, so nobody can find out which names exist.
const unknownUser = passwords.hash(crypto.randomUUID())

router.post('/login', limit(10, 15, { skipSuccessfulRequests: true }), handle(async (req, res) => {
  const { name, password } = req.body ?? {}
  if (typeof name !== 'string' || typeof password !== 'string') return res.status(400).json({ message: 'Enter a name and a password.' })
  const user = await cds.ql.SELECT.one.from('einvoicing.Users').where({ name })
  const isCorrect = await passwords.matches(password, user?.passwordHash ?? await unknownUser)
  if (!user || !isCorrect) return res.status(401).json({ message: 'Name or password is wrong.' })
  session.start(res, { id: user.name, role: user.role, workspace: user.workspace_ID }, WORKDAY)
  res.json({ role: user.role })
}))

router.post('/logout', (req, res) => {
  session.end(res)
  res.json({})
})

module.exports = { router, limit }
