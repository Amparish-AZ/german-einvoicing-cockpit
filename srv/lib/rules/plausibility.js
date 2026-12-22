// The VAT ID format, two official warnings, and our own ZDE rules. ZDE rules are not official:
// they cover German law and this app's scope, which the official validator does not enforce.
const isValidIban = require('../iban')
const { Decimal } = require('../amounts')
const { isEmpty } = require('./required-fields')

const ALLOWED_VAT_RATES = [19, 7, 0]

const isGermanVatId = value => isEmpty(value) || /^DE\d{9}$/.test(value.trim())

module.exports = [
  // The official rule only looks at the country code. German VAT IDs always have nine digits.
  { id: 'BR-CO-09', severity: 'E',
    check: ({ seller, buyer }) => [
      ...(isGermanVatId(seller.vatId) ? [] : [{ field: 'BT-31',
        textEn: 'The VAT ID of the seller is not valid. It must be DE followed by nine digits.',
        textDe: 'Die USt-IdNr. des Verkäufers ist nicht gültig. Sie besteht aus DE und neun Ziffern.' }]),
      ...(isGermanVatId(buyer.vatId) ? [] : [{ field: 'BT-48',
        textEn: 'The VAT ID of the buyer is not valid. It must be DE followed by nine digits.',
        textDe: 'Die USt-IdNr. des Käufers ist nicht gültig. Sie besteht aus DE und neun Ziffern.' }])
    ] },

  { id: 'BR-DE-19', severity: 'W',
    check: ({ seller }) => (isEmpty(seller.iban) || isValidIban(seller.iban) ? [] : [{ field: 'BT-84',
      textEn: 'The IBAN is not valid. Compare it with the bank details of the seller.',
      textDe: 'Die IBAN ist nicht gültig. Vergleichen Sie sie mit den Bankdaten des Verkäufers.' }]) },

  { id: 'BR-DE-26', severity: 'W',
    check: ({ typeCode, precedingInvoiceNo }) => (typeCode !== '384' || !isEmpty(precedingInvoiceNo) ? [] : [{ field: 'BG-3',
      textEn: 'This is a corrected invoice, but the original invoice number is missing. Enter it.',
      textDe: 'Dies ist eine korrigierte Rechnung, aber die Nummer der ursprünglichen Rechnung fehlt. Tragen Sie sie ein.' }]) },

  // § 14 (4) no. 6 UStG
  { id: 'ZDE-01', severity: 'E',
    check: ({ deliveryDate }) => (deliveryDate ? [] : [{ field: 'BT-72',
      textEn: 'The delivery or service date is missing. German VAT law requires it, so enter the date.',
      textDe: 'Das Liefer- oder Leistungsdatum fehlt. Es ist nach § 14 UStG Pflicht. Tragen Sie das Datum ein.' }]) },

  // § 12 UStG
  { id: 'ZDE-02', severity: 'E',
    check: ({ lines }) => lines.flatMap((line, index) => {
      if (!isEmpty(line.vatRate) && ALLOWED_VAT_RATES.includes(Number(line.vatRate))) return []
      const no = line.lineNo ?? index + 1
      const rate = isEmpty(line.vatRate) ? '–' : new Decimal(line.vatRate).toString()
      return [{ field: 'BT-152',
        textEn: `Line ${no} has a VAT rate of ${rate}%. Use 19, 7 or 0, then choose Recalculate.`,
        textDe: `Position ${no} hat den Steuersatz ${rate} %. Verwenden Sie 19, 7 oder 0 und wählen Sie "Neu berechnen".` }]
    }) },

  // § 14 (4) no. 4 UStG. The caller looks up other invoices, so this rule needs no database.
  { id: 'ZDE-03', severity: 'E',
    check: ({ invoiceNo }, { invoiceNoIsTaken = false } = {}) => {
      if (isEmpty(invoiceNo)) return [{ field: 'BT-1',
        textEn: 'The invoice number is missing. Enter the next number in your sequence.',
        textDe: 'Die Rechnungsnummer fehlt. Tragen Sie die nächste fortlaufende Nummer ein.' }]
      return invoiceNoIsTaken ? [{ field: 'BT-1',
        textEn: `Invoice number ${invoiceNo} is already used by this seller. Enter a new number.`,
        textDe: `Die Rechnungsnummer ${invoiceNo} ist bei diesem Verkäufer schon vergeben. Tragen Sie eine neue Nummer ein.` }] : []
    } },

  // Scope of this app: domestic invoices only
  { id: 'ZDE-04', severity: 'E',
    check: ({ seller, buyer }) => (seller.country === 'DE' && buyer.country === 'DE' ? [] : [{ field: 'BT-40',
      textEn: 'Seller and buyer must both be in Germany (DE). This app does not cover foreign trade.',
      textDe: 'Verkäufer und Käufer müssen beide in Deutschland (DE) sein. Auslandsgeschäfte deckt diese App nicht ab.' }]) },

  // § 14 (4) no. 1 UStG: full address
  { id: 'ZDE-05', severity: 'E',
    check: ({ seller, buyer }) => [
      ...(isEmpty(seller.street) ? [{ field: 'BT-35',
        textEn: 'The seller street is missing. The law requires a full address.',
        textDe: 'Die Straße des Verkäufers fehlt. Das Gesetz verlangt eine vollständige Anschrift.' }] : []),
      ...(isEmpty(buyer.street) ? [{ field: 'BT-50',
        textEn: 'The buyer street is missing. The law requires a full address.',
        textDe: 'Die Straße des Käufers fehlt. Das Gesetz verlangt eine vollständige Anschrift.' }] : [])
    ] }
]
