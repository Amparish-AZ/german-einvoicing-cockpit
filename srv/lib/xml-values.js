// Helpers for reading values from an invoice file, shared by both XML formats.

/** An error the user can fix. "code" is a text key in _i18n/messages.properties. */
class ImportError extends Error {
  constructor(code, ...args) {
    super(code)
    this.code = code
    this.args = args
  }
}

const text = node => {
  const value = typeof node === 'object' && node !== null ? node['#text'] : node
  return value === undefined || value === '' ? null : String(value)
}

/** A number in the format of the standard, for example -12.50. */
function number(node, field, decimals) {
  const value = text(node)
  if (value === null) return null
  if (!/^[+-]?\d{1,11}(\.\d+)?$/.test(value)) throw new ImportError('IMPORT_BAD_VALUE', field, value.slice(0, 40))
  if ((value.split('.')[1] ?? '').replace(/0+$/, '').length > decimals) throw new ImportError('IMPORT_BAD_VALUE', field, value.slice(0, 40))
  return value
}

function date(node, field) {
  const value = text(node)
  if (value === null) return null
  const parsed = new Date(`${value}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new ImportError('IMPORT_BAD_VALUE', field, value.slice(0, 40))
  }
  return value
}

module.exports = { ImportError, text, number, date }
