// Small helpers that write XML. Empty values never become empty elements.
const { isEmpty } = require('./rules/required-fields')

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }
const escape = value => String(value).trim()
  .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '') // not allowed in XML
  .replace(/[&<>"]/g, character => ESCAPES[character])

/** One element with text. Returns nothing if the value is empty. */
const el = (name, value, attributes = '') => (isEmpty(value) ? '' : `<${name}${attributes}>${escape(value)}</${name}>`)
/** One element with children. Returns nothing if all children are empty. */
const group = (name, ...children) => {
  const content = children.flat().join('')
  return content ? `<${name}>${content}</${name}>` : ''
}

module.exports = { escape, el, group }
