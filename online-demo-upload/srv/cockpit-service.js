const cds = require('@sap/cds')
const { validate } = require('./lib/rule-engine')
const { calculate } = require('./lib/amounts')
const { toXRechnung } = require('./lib/xrechnung')
const invoices = require('./lib/repository')
const samples = require('../samples/invoices.json')

const today = () => new Date().toISOString().slice(0, 10)

module.exports = class CockpitService extends cds.ApplicationService {
  init() {
    const { Invoices, InvoiceLines, VatTotals, Messages } = this.entities

    /** Loads the invoice an action was called for. */
    const load = async req => {
      const { ID, IsActiveEntity } = req.params.at(-1)
      if (String(IsActiveEntity) === 'false') return req.reject(409, 'SAVE_FIRST')
      return (await invoices.readInvoice(ID)) ?? req.reject(404, 'INVOICE_NOT_FOUND')
    }
    const refuseExported = (req, invoice) => {
      if (invoice?.status === 'EXPORTED') req.reject(409, 'INVOICE_LOCKED')
    }
    const result = ID => this.read(Invoices).where({ ID, IsActiveEntity: true }).then(rows => rows[0])

    // ---- Saving -------------------------------------------------------------------------

    this.before('NEW', Invoices.drafts, req => {
      const { seller } = samples[0] // the demo company is the default seller
      for (const [field, value] of Object.entries(seller)) req.data[`seller_${field}`] ??= value
      req.data.issueDate ??= today()
    })

    this.before(['EDIT', 'UPDATE', 'DELETE'], Invoices, async req => {
      const { ID } = req.params.at(-1) ?? req.data
      refuseExported(req, await invoices.readInvoice(ID))
    })

    // Every saved change makes the last check worthless.
    this.before(['CREATE', 'UPDATE'], Invoices, req => {
      req.data.status_code = 'NEW'
      req.data.messages = []
      req.data.lines?.sort((a, b) => (a.lineNo ?? Infinity) - (b.lineNo ?? Infinity))
        .forEach((line, index) => { line.lineNo = index + 1 })
    })

    // Lines may only change together with their invoice, otherwise the checks above are skipped.
    this.before(['CREATE', 'UPDATE', 'DELETE'], InvoiceLines, req => req.reject(405, 'EDIT_VIA_INVOICE'))

    // ---- Actions ------------------------------------------------------------------------

    this.on('validate', Invoices, async req => {
      const invoice = await load(req)
      refuseExported(req, invoice)
      const { status, messages } = validate(invoice, { invoiceNoIsTaken: await invoices.isInvoiceNoTaken(invoice) })
      await invoices.replaceMessages(invoice.ID, messages)
      await invoices.updateHeader(invoice.ID, { status_code: status })
      return result(invoice.ID)
    })

    this.on('recalculate', Invoices, async req => {
      const invoice = await load(req)
      refuseExported(req, invoice)
      await invoices.saveAmounts(invoice.ID, calculate(invoice))
      await invoices.replaceMessages(invoice.ID, [])
      await invoices.updateHeader(invoice.ID, { status_code: 'NEW' })
      return result(invoice.ID)
    })

    this.on('exportXml', Invoices, async req => {
      const invoice = await load(req)
      refuseExported(req, invoice)
      if (invoice.status !== 'READY') return req.reject(409, 'NOT_READY')
      // Another invoice may have taken the number since the last check.
      if (await invoices.isInvoiceNoTaken(invoice)) return req.reject(409, 'CHECK_AGAIN')
      await invoices.updateHeader(invoice.ID, {
        xmlFile: Buffer.from(toXRechnung(invoice), 'utf8'),
        xmlFileName: `${invoice.invoiceNo.replace(/[^\w-]+/g, '_')}.xml`,
        exportedAt: new Date().toISOString(),
        status_code: 'EXPORTED'
      })
      return result(invoice.ID)
    })

    this.on('createCorrection', Invoices, async req => {
      const original = await load(req)
      if (original.status !== 'EXPORTED') return req.reject(409, 'NOT_EXPORTED')
      const correction = { ...original, typeCode: '384', precedingInvoiceNo: original.invoiceNo, issueDate: today() }
      for (let n = 1; ; n++) {
        correction.invoiceNo = `${original.invoiceNo.slice(0, 26)}-K${n}`
        if (!(await invoices.isInvoiceNoTaken(correction))) break
      }
      return result(await invoices.createInvoice(correction))
    })

    this.on('resetDemoData', async () => {
      await invoices.deleteAll()
      const drafts = [Messages, VatTotals, InvoiceLines, Invoices].map(entity => entity.drafts)
      for (const entity of [...drafts, 'DRAFT.DraftAdministrativeData']) await cds.ql.DELETE.from(entity)
      for (const sample of samples) await invoices.createInvoice(sample)
    })

    return super.init()
  }
}
