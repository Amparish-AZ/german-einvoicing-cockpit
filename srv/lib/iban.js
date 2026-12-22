/** Checks an IBAN with the ISO 7064 "mod 97" method. */
module.exports = function isValidIban(value) {
  const iban = String(value ?? '').replace(/\s/g, '').toUpperCase()
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false
  if (iban.startsWith('DE') && iban.length !== 22) return false
  const moved = iban.slice(4) + iban.slice(0, 4)
  const digits = moved.replace(/[A-Z]/g, letter => letter.charCodeAt(0) - 55)
  return BigInt(digits) % 97n === 1n
}
