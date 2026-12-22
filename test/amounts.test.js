const { test } = require('node:test')
const assert = require('node:assert/strict')
const { calculate } = require('../srv/lib/amounts')
const isValidIban = require('../srv/lib/iban')

const line = (quantity, unitPrice, vatRate = 19) => ({ quantity, unitPrice, vatRate })

test('mixed VAT rates are split into groups', () => {
  const { netTotal, vatTotal, grossTotal, vatTotals } = calculate({ lines: [line(10, 100), line(4, 50, 7)] })
  assert.deepEqual([netTotal, vatTotal, grossTotal], ['1200.00', '204.00', '1404.00'])
  assert.deepEqual(vatTotals, [
    { vatRate: 19, netAmount: '1000.00', vatAmount: '190.00' },
    { vatRate: 7, netAmount: '200.00', vatAmount: '14.00' }
  ])
})

test('VAT is rounded on the group total, not per line', () => {
  // 3 x 0.33 = 0.99, and 19% of it is 0.1881. Rounded per line it would be 3 x 0.06 = 0.18.
  assert.equal(calculate({ lines: [line(1, '0.33'), line(1, '0.33'), line(1, '0.33')] }).vatTotal, '0.19')
})

test('half a cent is rounded up, without floating point errors', () => {
  assert.equal(calculate({ lines: [line(1, '1.005', 0)] }).netTotal, '1.01')
  assert.equal(calculate({ lines: [line(3, '0.1', 0)] }).netTotal, '0.30')
})

test('IBAN check', () => {
  assert.equal(isValidIban('DE02 1203 0000 0000 2020 51'), true)
  assert.equal(isValidIban('DE02120300000000202052'), false)
  assert.equal(isValidIban('DE0212030000000020205'), false)
  assert.equal(isValidIban(null), false)
})
