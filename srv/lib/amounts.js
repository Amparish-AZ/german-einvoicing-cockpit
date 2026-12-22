// All money maths lives here. Decimal avoids floating point errors
// (in plain JavaScript, 0.1 + 0.2 is 0.30000000000000004).
const Decimal = require('decimal.js')

const isNumber = value => value !== null && value !== undefined && value !== ''
const round = value => new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
const sum = values => values.reduce((total, value) => total.plus(value ?? 0), new Decimal(0))
const equal = (a, b) => isNumber(a) && isNumber(b) && new Decimal(a).equals(b)

const lineAmount = line => round(new Decimal(line.quantity ?? 0).times(line.unitPrice ?? 0))
const vatAmount = (netAmount, vatRate) => round(new Decimal(netAmount).times(vatRate).dividedBy(100))

/** Net amount per VAT rate, highest rate first. */
function netByRate(lines) {
  const groups = new Map()
  for (const line of lines) {
    const rate = new Decimal(line.vatRate ?? 0).toNumber()
    groups.set(rate, (groups.get(rate) ?? new Decimal(0)).plus(line.netAmount ?? 0))
  }
  return [...groups].sort(([a], [b]) => b - a).map(([vatRate, netAmount]) => ({ vatRate, netAmount }))
}

/** Calculates every amount of an invoice from quantity and unit price. */
function calculate(invoice) {
  const lines = invoice.lines.map(line => ({ ...line, netAmount: lineAmount(line).toFixed(2) }))
  // VAT is rounded once per rate, not once per line.
  const vatTotals = netByRate(lines).map(({ vatRate, netAmount }) => ({
    vatRate,
    netAmount: netAmount.toFixed(2),
    vatAmount: vatAmount(netAmount, vatRate).toFixed(2)
  }))
  const net = sum(lines.map(line => line.netAmount))
  const vat = sum(vatTotals.map(group => group.vatAmount))
  return {
    lines,
    vatTotals,
    netTotal: net.toFixed(2),
    vatTotal: vat.toFixed(2),
    grossTotal: net.plus(vat).toFixed(2)
  }
}

module.exports = { Decimal, isNumber, round, sum, equal, lineAmount, vatAmount, netByRate, calculate }
