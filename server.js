const cds = require('@sap/cds')

// The database lives in memory, so every start begins with fresh sample invoices.
cds.once('served', () => cds.services.CockpitService.resetDemoData())

module.exports = cds.server
