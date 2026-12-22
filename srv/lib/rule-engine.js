// Runs all rules on one invoice. Knows nothing about CAP, the database or the screens.
const rules = [
  ...require('./rules/required-fields'),
  ...require('./rules/amounts'),
  ...require('./rules/plausibility')
]

/**
 * @param invoice plain object with seller, buyer, lines and vatTotals
 * @param context facts from outside the invoice, e.g. { invoiceNoIsTaken: true }
 * @returns {{ status: 'READY'|'ERROR', messages: object[] }}
 */
function validate(invoice, context = {}) {
  const messages = rules.flatMap(rule =>
    rule.check(invoice, context).map(message => ({ ruleId: rule.id, severity: rule.severity, ...message })))
  const status = messages.some(message => message.severity === 'E') ? 'ERROR' : 'READY'
  return { status, messages }
}

module.exports = { rules, validate }
