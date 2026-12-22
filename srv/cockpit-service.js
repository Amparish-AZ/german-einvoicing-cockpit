const cds = require('@sap/cds')
const { validate } = require('./lib/rule-engine')
const { calculate } = require('./lib/amounts')
const { listChanges } = require('./lib/changes')
const { toXRechnung } = require('./lib/xrechnung')
const { toZugferd } = require('./lib/zugferd')
const { readXml, readPdf, ImportError } = require('./lib/invoice-file')
const invoices = require('./lib/repository')
const samples = require('../samples/invoices.json')

const MAX_INVOICES = 500 // per workspace, so that one user cannot fill the database

const today = () => new Date().toISOString().slice(0, 10)
const workspaceOf = req => req.user.attr.workspace

module.exports = class CockpitService extends cds.ApplicationService {
  init() {
    const { Invoices, InvoiceLines, Me } = this.entities

    /** Loads the invoice an action was called for. */
    const load = async req => {
      const { ID, IsActiveEntity } = req.params.at(-1)
      if (String(IsActiveEntity) === 'false') return req.reject(409, 'SAVE_FIRST')
      return (await invoices.readInvoice(ID, workspaceOf(req))) ?? req.reject(404, 'INVOICE_NOT_FOUND')
    }
    const refuseExported = (req, invoice) => {
      if (invoice?.status === 'EXPORTED') req.reject(409, 'INVOICE_LOCKED')
    }
    const refuseWhenFull = async req => {
      if (await invoices.countInvoices(workspaceOf(req)) >= MAX_INVOICES) req.reject(409, 'WORKSPACE_FULL', [MAX_INVOICES])
    }
    const remember = (req, invoice, event, changes) => invoices.addHistory(invoice, req.user.id, event, changes)
    const result = ID => this.read(Invoices).where({ ID, IsActiveEntity: true }).then(rows => rows[0])

    /** Runs the rules on an invoice and saves the outcome. */
    const check = async (req, invoice) => {
      const { status, messages } = validate(invoice, { invoiceNoIsTaken: await invoices.isInvoiceNoTaken(invoice) })
      await invoices.replaceMessages(invoice.ID, messages)
      await invoices.updateHeader(invoice.ID, { status_code: status })
      await remember(req, invoice, 'CHECKED', [{ field: 'status', oldValue: invoice.status, newValue: status }])
    }

    // ---- Who may do what ----------------------------------------------------------------

    this.on('READ', Me, req => ({ id: req.user.id, readOnly: !req.user.is('clerk') }))

    // An auditor sees no buttons that change something.
    this.after('READ', [Invoices, Invoices.drafts], (rows, req) => {
      if (req.user.is('clerk')) return
      for (const row of [rows].flat()) {
        if (!row) continue
        if ('canCheck' in row) row.canCheck = false
        if ('canExport' in row) row.canExport = false
        if ('canCorrect' in row) row.canCorrect = false
        if ('isLocked' in row) row.isLocked = true
      }
    })

    // ---- Saving -------------------------------------------------------------------------

    this.before('NEW', Invoices.drafts, async req => {
      await refuseWhenFull(req)
      const { seller } = samples[0] // the demo company is the default seller
      for (const [field, value] of Object.entries(seller)) req.data[`seller_${field}`] ??= value
      req.data.issueDate ??= today()
      req.data.workspace = workspaceOf(req)
    })

    this.before(['EDIT', 'UPDATE', 'DELETE'], Invoices, async req => {
      const { ID } = req.params.at(-1) ?? req.data
      const invoice = await invoices.readInvoice(ID, workspaceOf(req))
      if (!invoice) req.reject(404, 'INVOICE_NOT_FOUND')
      refuseExported(req, invoice)
    })

    // Every saved change makes the last check worthless.
    this.before(['CREATE', 'UPDATE'], Invoices, req => {
      req.data.workspace = workspaceOf(req)
      req.data.status_code = 'NEW'
      req.data.messages = []
      req.data.lines?.sort((a, b) => (a.lineNo ?? Infinity) - (b.lineNo ?? Infinity))
        .forEach((line, index) => { line.lineNo = index + 1 })
    })

    this.on('CREATE', Invoices, async (req, next) => {
      await refuseWhenFull(req)
      const created = await next()
      await remember(req, req.data, 'CREATED')
      return created
    })

    this.on('UPDATE', Invoices, async (req, next) => {
      const ID = req.params.at(-1)?.ID ?? req.data.ID
      const before = await invoices.readInvoice(ID, workspaceOf(req))
      const updated = await next()
      const after = await invoices.readInvoice(ID, workspaceOf(req))
      await remember(req, after, 'CHANGED', listChanges(before, after))
      return updated
    })

    this.on('DELETE', Invoices, async (req, next) => {
      const invoice = await invoices.readInvoice(req.params.at(-1)?.ID ?? req.data.ID, workspaceOf(req))
      await next()
      await remember(req, invoice, 'DELETED')
    })

    // Lines may only change together with their invoice, otherwise the checks above are skipped.
    this.before(['CREATE', 'UPDATE', 'DELETE'], InvoiceLines, req => req.reject(405, 'EDIT_VIA_INVOICE'))

    // ---- Actions ------------------------------------------------------------------------

    this.on('validate', Invoices, async req => {
      const invoice = await load(req)
      refuseExported(req, invoice)
      await check(req, invoice)
      return result(invoice.ID)
    })

    this.on('checkAllNew', async req => {
      const newInvoices = await invoices.readNewInvoices(workspaceOf(req))
      for (const invoice of newInvoices) await check(req, invoice)
      return newInvoices.length
    })

    this.on('recalculate', Invoices, async req => {
      const invoice = await load(req)
      refuseExported(req, invoice)
      const amounts = calculate(invoice)
      await invoices.saveAmounts(invoice.ID, amounts)
      await invoices.replaceMessages(invoice.ID, [])
      await invoices.updateHeader(invoice.ID, { status_code: 'NEW' })
      await remember(req, invoice, 'CALCULATED', [{ field: 'grossTotal', oldValue: invoice.grossTotal, newValue: amounts.grossTotal }])
      return result(invoice.ID)
    })

    this.on('exportXml', Invoices, async req => {
      const invoice = await load(req)
      refuseExported(req, invoice)
      if (invoice.status !== 'READY') return req.reject(409, 'NOT_READY')
      // Another invoice may have taken the number since the last check.
      if (await invoices.isInvoiceNoTaken(invoice)) return req.reject(409, 'CHECK_AGAIN')
      const fileName = invoice.invoiceNo.replace(/[^\w-]+/g, '_')
      const [xmlFileName, pdfFileName] = [`${fileName}.xml`, `${fileName}.pdf`]
      await invoices.updateHeader(invoice.ID, {
        xmlFile: Buffer.from(toXRechnung(invoice), 'utf8'),
        xmlFileName,
        pdfFile: await toZugferd(invoice),
        pdfFileName,
        exportedAt: new Date().toISOString(),
        status_code: 'EXPORTED'
      })
      await remember(req, invoice, 'EXPORTED', [{ field: 'xmlFile', newValue: xmlFileName }, { field: 'pdfFile', newValue: pdfFileName }])
      return result(invoice.ID)
    })

    this.on('createCorrection', Invoices, async req => {
      const original = await load(req)
      if (original.status !== 'EXPORTED') return req.reject(409, 'NOT_EXPORTED')
      await refuseWhenFull(req)
      const correction = {
        ...original, ID: null, typeCode: '384', precedingInvoiceNo: original.invoiceNo, issueDate: today()
      }
      for (let n = 1; ; n++) {
        correction.invoiceNo = `${original.invoiceNo.slice(0, 26)}-K${n}`
        if (!(await invoices.isInvoiceNoTaken(correction))) break
      }
      const [ID] = await invoices.createInvoices([correction], workspaceOf(req))
      await remember(req, { ...correction, ID }, 'CREATED', [{ field: 'precedingInvoiceNo', newValue: original.invoiceNo }])
      return result(ID)
    })

    /** Saves and checks the invoice that "read" finds in the uploaded file. */
    const importFile = async (req, read) => {
      await refuseWhenFull(req)
      let imported
      try {
        imported = read()
      } catch (error) {
        if (error instanceof ImportError) return req.reject(400, error.code, error.args)
        throw error
      }
      const units = Object.values(InvoiceLines.elements.unitCode.enum).map(unit => unit.val)
      const unknown = imported.lines.find(({ unitCode }) => unitCode !== null && !units.includes(unitCode))
      if (unknown) return req.reject(400, 'IMPORT_NOT_SUPPORTED', [`unit ${unknown.unitCode.slice(0, 10)}`])
      const tooLong = findTooLong(imported, Invoices, InvoiceLines)
      if (tooLong) return req.reject(400, 'IMPORT_TOO_LONG', [tooLong])

      const [ID] = await invoices.createInvoices([imported], workspaceOf(req))
      const invoice = await invoices.readInvoice(ID, workspaceOf(req))
      await remember(req, invoice, 'IMPORTED')
      await check(req, invoice)
      return result(ID)
    }
    this.on('importXRechnung', req => importFile(req, () => readXml(req.data.xml)))
    this.on('importZugferd', async req => {
      const pdf = await toBuffer(req.data.pdf)
      return importFile(req, () => readPdf(pdf))
    })

    return super.init()
  }
}

/** CAP passes binary data as a buffer, as base64 text or as a stream. */
async function toBuffer(data) {
  if (Buffer.isBuffer(data) || !data) return data
  if (typeof data === 'string') return Buffer.from(data, 'base64')
  return Buffer.concat(await Array.fromAsync(data))
}

/** Returns the name of the first text that does not fit into its database column. */
function findTooLong({ seller, buyer, lines, vatTotals, ...header }, Invoices, InvoiceLines) {
  const find = (data, elements, prefix = '') => Object.keys(data).find(field =>
    typeof data[field] === 'string' && data[field].length > (elements[prefix + field]?.length ?? Infinity))
  return find(header, Invoices.elements)
    ?? find(seller, Invoices.elements, 'seller_')
    ?? find(buyer, Invoices.elements, 'buyer_')
    ?? lines.map(line => find(line, InvoiceLines.elements)).find(Boolean)
}
