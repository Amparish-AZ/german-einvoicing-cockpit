// Every demo visitor gets a private workspace with the sample invoices. It is deleted after seven days.
const cds = require('@sap/cds')
const { createInvoices, addHistory } = require('../lib/repository')
const samples = require('../../samples/invoices.json')
const { SELECT, INSERT, DELETE } = cds.ql

const DEMO_DAYS = 7
const MAX_DEMOS = 300 // the oldest ones go first

const WORKSPACES = 'einvoicing.Workspaces'
const DRAFT = 'CockpitService.Invoices.drafts'

const exists = async ID => Boolean(await SELECT.one.from(WORKSPACES).columns('ID').where({ ID }))

async function fillWithSamples(workspace) {
  const IDs = await createInvoices(samples, workspace)
  for (const [index, { invoiceNo }] of samples.entries()) {
    await addHistory({ ID: IDs[index], workspace, invoiceNo }, 'system', 'CREATED')
  }
}

async function empty(workspaces) {
  if (!workspaces.length) return
  const workspace = { in: workspaces }
  // Open drafts first. Their admin data sits in a table of its own.
  const drafts = await SELECT.from(DRAFT).columns('ID', 'DraftAdministrativeData_DraftUUID as admin').where({ workspace })
  if (drafts.length) {
    const invoice_ID = { in: drafts.map(draft => draft.ID) }
    for (const child of ['InvoiceLines', 'VatTotals', 'Messages']) await DELETE.from(`CockpitService.${child}.drafts`).where({ invoice_ID })
    await DELETE.from(DRAFT).where({ workspace })
    await DELETE.from('DRAFT.DraftAdministrativeData').where({ DraftUUID: { in: drafts.map(draft => draft.admin) } })
  }
  await DELETE.from('einvoicing.Invoices').where({ workspace }) // also deletes lines, VAT groups and messages
  await DELETE.from('einvoicing.History').where({ workspace })
}

async function createDemo() {
  const ID = cds.utils.uuid()
  await INSERT.into(WORKSPACES).entries({ ID, demo: true, createdAt: new Date().toISOString() })
  await fillWithSamples(ID)
  return ID
}

async function resetDemo(ID) {
  await empty([ID])
  await fillWithSamples(ID)
}

/** Deletes demo workspaces that are too old or too many. Real workspaces are never touched. */
async function removeOldDemos() {
  const demos = await SELECT.from(WORKSPACES).columns('ID', 'createdAt').where({ demo: true }).orderBy('createdAt desc')
  const oldest = Date.now() - DEMO_DAYS * 24 * 60 * 60 * 1000
  const old = demos.filter((demo, index) => index >= MAX_DEMOS || new Date(demo.createdAt).getTime() < oldest).map(demo => demo.ID)
  if (!old.length) return
  await empty(old)
  await DELETE.from(WORKSPACES).where({ ID: { in: old } })
}

module.exports = { DEMO_DAYS, exists, createDemo, resetDemo, removeOldDemos }
