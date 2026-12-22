// Reads any invoice file the app knows: XRechnung in both XML formats (UBL and CII), and ZUGFeRD PDFs.
const zlib = require('node:zlib')
const { XMLParser, XMLValidator } = require('fast-xml-parser')
const { ImportError } = require('./xml-values')
const { fromUbl } = require('./ubl-reader')
const { fromCii } = require('./cii-reader')

const MAX_XML = 2 * 1024 * 1024 // a small PDF can hide gigabytes of compressed data
const MAX_SEARCHES = 50 // places where a PDF mentions attachments

const outline = new XMLParser({ removeNSPrefix: true, ignoreDeclaration: true, ignorePiTags: true })

function readXml(xml) {
  // A DOCTYPE can define entities that grow to gigabytes. No e-invoice needs one.
  if (typeof xml !== 'string' || /<!DOCTYPE/i.test(xml) || XMLValidator.validate(xml) !== true) throw new ImportError('IMPORT_NOT_XML')
  const [root] = Object.keys(outline.parse(xml))
  if (root === 'Invoice') return fromUbl(xml)
  if (root === 'CrossIndustryInvoice') return fromCii(xml)
  throw new ImportError('IMPORT_NOT_INVOICE')
}

/**
 * Finds the XML files attached to a PDF. Attachments are objects like
 *   7 0 obj << /Type /EmbeddedFile /Filter /FlateDecode ... >> stream ... endstream
 * so it is enough to look for them. The rest of the PDF is never interpreted.
 */
function attachmentsOf(pdf) {
  const found = []
  let at = -1
  for (let search = 0; search < MAX_SEARCHES; search++) {
    at = pdf.indexOf('/EmbeddedFile', at + 1)
    if (at === -1) break
    const start = pdf.indexOf('stream', at)
    const objectStart = pdf.lastIndexOf(' obj', at)
    const objectEnd = pdf.indexOf('endobj', at)
    if (start === -1 || objectStart === -1 || start > objectEnd) continue // "/EmbeddedFiles" in the table of contents
    const description = pdf.subarray(objectStart, start).toString('latin1')
    const lineBreak = pdf[start + 6] === 0x0d ? 2 : 1 // after "stream" comes CR LF or LF
    const data = pdf.subarray(start + 6 + lineBreak, pdf.indexOf('endstream', start))
    if (!/\/Filter/.test(description)) found.push(data.subarray(0, MAX_XML))
    else if (/\/Filter\s*\[?\s*\/FlateDecode\s*\]?/.test(description)) {
      try {
        found.push(zlib.inflateSync(data, { maxOutputLength: MAX_XML }))
      } catch { /* damaged or too large: not an invoice this app can read */ }
    }
  }
  return found.map(data => data.toString('utf8').replace(/^\uFEFF/, ''))
}

function readPdf(pdf) {
  if (!Buffer.isBuffer(pdf) || pdf.indexOf('%PDF-') !== 0) throw new ImportError('IMPORT_NOT_PDF')
  const xml = attachmentsOf(pdf).findLast(text => /<(\w+:)?CrossIndustryInvoice\b/.test(text))
  if (!xml) throw new ImportError('IMPORT_NO_DATA')
  return readXml(xml)
}

module.exports = { readXml, readPdf, ImportError }
