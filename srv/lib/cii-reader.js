// Reads invoice data in CII format, as in ZUGFeRD files. The opposite of cii.js.
// It refuses files with content this app cannot store, because dropping it silently would change the invoice.
const { XMLParser } = require('fast-xml-parser')
const { ImportError, text, number, date } = require('./xml-values')

const MAX_LINES = 200

const parser = new XMLParser({
  removeNSPrefix: true, ignoreAttributes: false, attributeNamePrefix: '@', parseTagValue: false,
  isArray: name => ['IncludedSupplyChainTradeLineItem', 'ApplicableTradeTax', 'SpecifiedTaxRegistration', 'TaxTotalAmount',
    'SpecifiedTradeSettlementPaymentMeans', 'InvoiceReferencedDocument'].includes(name)
})

/** CII writes a date as 20270115. */
const compactDate = (node, field) => {
  const value = text(node?.DateTimeString)
  return date(value?.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3'), field)
}

function party(node) {
  const taxId = scheme => text(node?.SpecifiedTaxRegistration?.find(({ ID }) => ID?.['@schemeID'] === scheme)?.ID)
  const contact = node?.DefinedTradeContact
  return {
    name: text(node?.Name),
    street: text(node?.PostalTradeAddress?.LineOne),
    postalCode: text(node?.PostalTradeAddress?.PostcodeCode),
    city: text(node?.PostalTradeAddress?.CityName),
    country: text(node?.PostalTradeAddress?.CountryID),
    vatId: taxId('VA'),
    endpointId: text(node?.URIUniversalCommunication?.URIID),
    taxNumber: taxId('FC'),
    contactName: text(contact?.PersonName),
    contactPhone: text(contact?.TelephoneUniversalCommunication?.CompleteNumber),
    contactEmail: text(contact?.EmailURIUniversalCommunication?.URIID)
  }
}

function refuseUnsupported(typeCode, settlement, totals, lines) {
  const refuse = what => { throw new ImportError('IMPORT_NOT_SUPPORTED', what) }
  const isNotZero = node => Number(text(node) ?? 0) !== 0
  const priceOf = line => line.SpecifiedLineTradeAgreement?.NetPriceProductTradePrice
  const currency = text(settlement.InvoiceCurrencyCode)
  if (currency !== null && currency !== 'EUR') refuse(`currency ${currency.slice(0, 10)}`)
  if (!['380', '384'].includes(typeCode)) refuse(`invoice type ${typeCode.slice(0, 10)}`)
  if (settlement.SpecifiedTradeAllowanceCharge || settlement.SpecifiedLogisticsServiceCharge ||
    lines.some(line => line.SpecifiedLineTradeSettlement?.SpecifiedTradeAllowanceCharge)) refuse('allowances or charges')
  if (isNotZero(totals.TotalPrepaidAmount)) refuse('prepaid amounts')
  if (isNotZero(totals.RoundingAmount)) refuse('rounding amounts')
  if (lines.some(line => Number(text(priceOf(line)?.BasisQuantity) ?? 1) !== 1)) refuse('prices for more than one unit')
  if (lines.some(line => !['S', 'Z'].includes(text(line.SpecifiedLineTradeSettlement?.ApplicableTradeTax?.[0]?.CategoryCode) ?? 'S'))) {
    refuse('tax-free or reverse charge lines')
  }
  if (totals.TaxTotalAmount?.length > 1) refuse('VAT in a second currency')
  if (settlement.SpecifiedTradeSettlementPaymentMeans?.length > 1) refuse('more than one payment method')
  if (settlement.InvoiceReferencedDocument?.length > 1) refuse('more than one original invoice')
  if (lines.length > MAX_LINES) refuse(`more than ${MAX_LINES} lines`)
}

/** Returns the invoice as nested data. Missing fields are null, so that the rules can report them. */
function fromCii(xml) {
  const { CrossIndustryInvoice } = parser.parse(xml)
  const header = CrossIndustryInvoice.ExchangedDocument ?? {}
  const trade = CrossIndustryInvoice.SupplyChainTradeTransaction ?? {}
  const agreement = trade.ApplicableHeaderTradeAgreement ?? {}
  const settlement = trade.ApplicableHeaderTradeSettlement ?? {}
  const totals = settlement.SpecifiedTradeSettlementHeaderMonetarySummation ?? {}
  const lines = trade.IncludedSupplyChainTradeLineItem ?? []
  const typeCode = text(header.TypeCode) ?? '380'
  refuseUnsupported(typeCode, settlement, totals, lines)
  const { taxNumber, contactName, contactPhone, contactEmail, ...buyer } = party(agreement.BuyerTradeParty)

  return {
    invoiceNo: text(header.ID),
    typeCode,
    issueDate: compactDate(header.IssueDateTime, 'IssueDateTime'),
    dueDate: compactDate(settlement.SpecifiedTradePaymentTerms?.DueDateDateTime, 'DueDateDateTime'),
    deliveryDate: compactDate(trade.ApplicableHeaderTradeDelivery?.ActualDeliverySupplyChainEvent?.OccurrenceDateTime, 'OccurrenceDateTime'),
    buyerReference: text(agreement.BuyerReference),
    precedingInvoiceNo: text(settlement.InvoiceReferencedDocument?.[0]?.IssuerAssignedID),
    seller: {
      ...party(agreement.SellerTradeParty),
      iban: text(settlement.SpecifiedTradeSettlementPaymentMeans?.[0]?.PayeePartyCreditorFinancialAccount?.IBANID)
    },
    buyer,
    currency: 'EUR',
    netTotal: number(totals.TaxBasisTotalAmount, 'TaxBasisTotalAmount', 2),
    vatTotal: number(totals.TaxTotalAmount?.[0], 'TaxTotalAmount', 2),
    grossTotal: number(totals.GrandTotalAmount, 'GrandTotalAmount', 2),
    lines: lines.map((line, index) => {
      const lineSettlement = line.SpecifiedLineTradeSettlement
      const quantity = line.SpecifiedLineTradeDelivery?.BilledQuantity
      return {
        lineNo: index + 1,
        description: text(line.SpecifiedTradeProduct?.Name),
        quantity: number(quantity, 'BilledQuantity', 3),
        unitCode: quantity?.['@unitCode'] ?? null,
        unitPrice: number(line.SpecifiedLineTradeAgreement?.NetPriceProductTradePrice?.ChargeAmount, 'ChargeAmount', 4),
        netAmount: number(lineSettlement?.SpecifiedTradeSettlementLineMonetarySummation?.LineTotalAmount, 'LineTotalAmount', 2),
        vatRate: number(lineSettlement?.ApplicableTradeTax?.[0]?.RateApplicablePercent, 'RateApplicablePercent', 2)
      }
    }),
    vatTotals: (settlement.ApplicableTradeTax ?? []).map(group => ({
      vatRate: number(group.RateApplicablePercent, 'RateApplicablePercent', 2),
      netAmount: number(group.BasisAmount, 'BasisAmount', 2),
      vatAmount: number(group.CalculatedAmount, 'CalculatedAmount', 2)
    }))
  }
}

module.exports = { fromCii }
