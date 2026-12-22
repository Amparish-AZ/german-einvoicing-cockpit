// Rules about lines, VAT groups and totals.
const { Decimal, isNumber, sum, equal, lineAmount, vatAmount, netByRate } = require('../amounts')
const { isEmpty } = require('./required-fields')

const show = value => (isNumber(value) ? new Decimal(value).toFixed(2) : '–')
const perLine = check => ({ lines }) => lines.flatMap((line, index) => check(line, line.lineNo ?? index + 1))

const FIX_EN = 'Choose Recalculate, or correct the lines.'
const FIX_DE = 'Wählen Sie "Neu berechnen" oder korrigieren Sie die Positionen.'

module.exports = [
  { id: 'BR-16', severity: 'E',
    check: ({ lines }) => (lines.length ? [] : [{ field: 'BG-25',
      textEn: 'The invoice has no lines. Add at least one line.',
      textDe: 'Die Rechnung hat keine Positionen. Fügen Sie mindestens eine Position hinzu.' }]) },

  { id: 'BR-22', severity: 'E',
    check: perLine((line, no) => (isNumber(line.quantity) ? [] : [{ field: 'BT-129',
      textEn: `Line ${no} has no quantity. Enter the quantity.`,
      textDe: `Position ${no} hat keine Menge. Tragen Sie die Menge ein.` }])) },

  { id: 'BR-25', severity: 'E',
    check: perLine((line, no) => (!isEmpty(line.description) ? [] : [{ field: 'BT-153',
      textEn: `Line ${no} has no description. Enter the usual trade name of the goods or service.`,
      textDe: `Position ${no} hat keine Bezeichnung. Tragen Sie die handelsübliche Bezeichnung ein.` }])) },

  { id: 'BR-26', severity: 'E',
    check: perLine((line, no) => (isNumber(line.unitPrice) ? [] : [{ field: 'BT-146',
      textEn: `Line ${no} has no unit price. Enter the net price per unit.`,
      textDe: `Position ${no} hat keinen Einzelpreis. Tragen Sie den Nettopreis pro Einheit ein.` }])) },

  { id: 'BR-27', severity: 'E',
    check: perLine((line, no) => (!isNumber(line.unitPrice) || new Decimal(line.unitPrice).gte(0) ? [] : [{ field: 'BT-146',
      textEn: `The unit price in line ${no} is negative. Use a negative quantity instead.`,
      textDe: `Der Einzelpreis in Position ${no} ist negativ. Verwenden Sie stattdessen eine negative Menge.` }])) },

  { id: 'PEPPOL-EN16931-R120', severity: 'E',
    check: perLine((line, no) => (equal(line.netAmount, lineAmount(line)) ? [] : [{ field: 'BT-131',
      textEn: `The net amount of line ${no} is ${show(line.netAmount)}, but quantity x price is ${show(lineAmount(line))}. ${FIX_EN}`,
      textDe: `Der Nettobetrag von Position ${no} ist ${show(line.netAmount)}, Menge x Preis ergibt aber ${show(lineAmount(line))}. ${FIX_DE}` }])) },

  { id: 'BR-CO-10', severity: 'E',
    check: ({ lines, netTotal }) => {
      const expected = sum(lines.map(line => line.netAmount))
      return equal(netTotal, expected) ? [] : [{ field: 'BT-106',
        textEn: `The net total is ${show(netTotal)}, but the lines add up to ${show(expected)}. ${FIX_EN}`,
        textDe: `Die Nettosumme ist ${show(netTotal)}, die Positionen ergeben aber ${show(expected)}. ${FIX_DE}` }]
    } },

  { id: 'BR-DE-14', severity: 'E',
    check: ({ vatTotals }) => (vatTotals.every(group => isNumber(group.vatRate)) ? [] : [{ field: 'BT-119',
      textEn: `A VAT group has no VAT rate. ${FIX_EN}`,
      textDe: `Eine Steuergruppe hat keinen Steuersatz. ${FIX_DE}` }]) },

  { id: 'BR-S-08', severity: 'E',
    check: ({ lines, vatTotals }) => {
      const key = group => `${new Decimal(group.vatRate ?? 0)}:${new Decimal(group.netAmount ?? 0)}`
      const stated = vatTotals.map(key).sort().join()
      const expected = netByRate(lines).map(key).sort().join()
      return stated === expected ? [] : [{ field: 'BT-116',
        textEn: `The net amounts per VAT rate do not match the lines. ${FIX_EN}`,
        textDe: `Die Nettobeträge je Steuersatz passen nicht zu den Positionen. ${FIX_DE}` }]
    } },

  { id: 'BR-CO-17', severity: 'E',
    check: ({ vatTotals }) => vatTotals
      .filter(group => isNumber(group.vatRate) && isNumber(group.netAmount))
      .flatMap(group => {
        const expected = vatAmount(group.netAmount, group.vatRate)
        const rate = new Decimal(group.vatRate).toString()
        return equal(group.vatAmount, expected) ? [] : [{ field: 'BT-117',
          textEn: `The VAT at ${rate}% is ${show(group.vatAmount)}, but it should be ${show(expected)}. ${FIX_EN}`,
          textDe: `Die Umsatzsteuer zu ${rate} % ist ${show(group.vatAmount)}, richtig ist ${show(expected)}. ${FIX_DE}` }]
      }) },

  { id: 'BR-CO-14', severity: 'E',
    check: ({ vatTotals, vatTotal }) => {
      const expected = sum(vatTotals.map(group => group.vatAmount))
      return equal(vatTotal, expected) ? [] : [{ field: 'BT-110',
        textEn: `The VAT total is ${show(vatTotal)}, but the VAT groups add up to ${show(expected)}. ${FIX_EN}`,
        textDe: `Die Umsatzsteuer gesamt ist ${show(vatTotal)}, die Steuergruppen ergeben aber ${show(expected)}. ${FIX_DE}` }]
    } },

  { id: 'BR-CO-15', severity: 'E',
    check: ({ netTotal, vatTotal, grossTotal }) => {
      const expected = sum([netTotal, vatTotal])
      return equal(grossTotal, expected) ? [] : [{ field: 'BT-112',
        textEn: `The gross total is ${show(grossTotal)}, but net plus VAT is ${show(expected)}. ${FIX_EN}`,
        textDe: `Die Bruttosumme ist ${show(grossTotal)}, netto plus Umsatzsteuer ergibt aber ${show(expected)}. ${FIX_DE}` }]
    } }
]
