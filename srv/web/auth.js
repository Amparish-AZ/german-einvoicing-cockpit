// Tells CAP who sent a request. package.json registers this file as "auth".
const cds = require('@sap/cds')
const session = require('./session')
const workspaces = require('./workspaces')

module.exports = async function auth(req, res, next) {
  try {
    const user = session.read(req)
    // The workspace is gone if the demo expired or an in-memory database restarted.
    const isValid = user && await workspaces.exists(user.workspace)
    req.user = cds.context.user = isValid
      ? new cds.User({ id: user.id, roles: [user.role], attr: { workspace: user.workspace } })
      : new cds.User.Anonymous()
    if (!isValid) return res.status(401).json({ error: { code: '401', message: 'Please sign in again.' } })
    next()
  } catch (error) {
    next(error)
  }
}
