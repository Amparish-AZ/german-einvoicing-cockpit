const cds = require('@sap/cds')

// The database lives in memory, so every start begins with fresh sample invoices.
const loadSamples = () => cds.services.CockpitService.resetDemoData()
cds.once('served', loadSamples)

// Visitors of the public demo share one set of invoices.
// After 15 quiet minutes it is reset, so the next visitor does not see what others typed.
if (process.env.PUBLIC_DEMO === 'true') {
  const QUIET_TIME = Number(process.env.DEMO_RESET_SECONDS || 15 * 60) * 1000
  let timer
  cds.once('bootstrap', app => app.use('/odata', (req, res, next) => {
    clearTimeout(timer)
    timer = setTimeout(() => loadSamples().catch(error => cds.log('demo').error('Reset failed:', error)), QUIET_TIME)
    next()
  }))
}

module.exports = cds.server
