const cds = require('@sap/cds')
const helmet = require('helmet')
const session = require('./srv/web/session')
const workspaces = require('./srv/web/workspaces')
const { usePostgres } = require('./srv/web/database')
const pages = require('./srv/web/pages')
const { router, limit } = require('./srv/web/routes')

if (process.env.DATABASE_URL) {
  usePostgres()
  // Creates or updates the tables before the server accepts requests.
  cds.once('served', () => cds.deploy('*').to(cds.db))
}

// Delete old demo data at every start and once a day.
const removeOldDemos = () => cds.tx(() => workspaces.removeOldDemos()).catch(error => cds.log('demo').error('Clean-up failed:', error))
cds.once('listening', () => {
  removeOldDemos()
  setInterval(removeOldDemos, 24 * 60 * 60 * 1000).unref()
})

const UI5 = 'https://ui5.sap.com'

cds.once('bootstrap', app => {
  app.set('trust proxy', 1) // the hosting service puts one server in front of the app
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", UI5, "'unsafe-eval'"], // SAPUI5 needs eval to load some of its files
        styleSrc: ["'self'", "'unsafe-inline'", UI5], // SAPUI5 sets styles on its controls
        fontSrc: ["'self'", 'data:', UI5],
        imgSrc: ["'self'", 'data:', 'blob:', UI5],
        workerSrc: ["'self'", 'blob:'],
        connectSrc: ["'self'", UI5],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null
      }
    }
  }))
  app.use(pages)
  app.use('/auth', router)
  app.use('/odata', limit(600, 1))
  // Without a session, the invoice screens lead to the home page.
  app.get(['/invoices/webapp', '/invoices/webapp/index.html'], (req, res, next) => (session.read(req) ? next() : res.redirect('/')))
})

module.exports = cds.server
