// Exports every Ready sample plus some special cases, and lets the official KoSIT validator judge them:
// the XRechnung file, and the data inside the ZUGFeRD PDF. The validator does not check the PDF itself.
// Needs Java 11 or newer. Downloads the validator once into .kosit/ and checks its fingerprint.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { spawnSync } = require('node:child_process')
const AdmZip = require('adm-zip')
const { validate } = require('../srv/lib/rule-engine')
const { calculate } = require('../srv/lib/amounts')
const { toXRechnung } = require('../srv/lib/xrechnung')
const { toCii } = require('../srv/lib/cii')
const samples = require('../samples/invoices.json')

const root = path.join(__dirname, '..')
const kosit = path.join(root, '.kosit')
const out = path.join(root, 'out', 'kosit')
const DOWNLOADS = {
  validator: {
    file: 'validator-1.6.3-standalone.jar',
    url: 'https://repo1.maven.org/maven2/org/kosit/validator/1.6.3/validator-1.6.3-standalone.jar',
    sha256: '799e64befca97d4080e03608c80b85dd5a5ecc5f4ae4f35d1116ec2855b9a7c9'
  },
  configuration: {
    file: 'xrechnung-3.0.2-validator-configuration-2026-08-31.zip',
    url: 'https://github.com/itplr-kosit/validator-configuration-xrechnung/releases/download/v2026-08-31/xrechnung-3.0.2-validator-configuration-2026-08-31.zip',
    sha256: '2530cd107c414511c5d0462ec10f886910395abfca820db82e83d70bf01221a8'
  }
}

async function download({ file, url, sha256 }) {
  const target = path.join(kosit, file)
  if (!fs.existsSync(target)) {
    console.log(`Downloading ${file} ...`)
    const response = await fetch(url)
    if (!response.ok) throw new Error(`Download failed (${response.status}): ${url}`)
    fs.writeFileSync(target, Buffer.from(await response.arrayBuffer()))
  }
  const actual = crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex')
  if (actual !== sha256) throw new Error(`${file} has an unexpected fingerprint. Delete .kosit/ and try again.`)
  return target
}

/** Cases the 17 samples do not cover. Each one must be Ready in the app. */
function specialCases() {
  const variant = (name, change) => {
    const invoice = structuredClone(samples[0])
    change(invoice)
    return { ...invoice, ...calculate(invoice), sample: name }
  }
  return [
    variant('special_umlauts', i => {
      i.buyer.name = 'Müller & Söhne <Großhandel> GmbH'
      i.lines[0].description = 'Türgriff "Größe 5" – weiß'
    }),
    variant('special_tax_number_only', i => { i.seller.vatId = null; i.seller.taxNumber = '99/123/45678' }),
    variant('special_zero_rate', i => { i.lines = [{ ...i.lines[0], description: 'Solarmodul', vatRate: '0' }] }),
    variant('special_three_rates', i => { i.lines.push({ ...i.lines[0], lineNo: 3, vatRate: '0' }) }),
    variant('special_rounding', i => { i.lines = [1, 2, 3].map(no => ({ ...i.lines[0], lineNo: no, quantity: '1', unitPrice: '0.33' })) }),
    variant('special_decimals', i => { i.lines[0].quantity = '1.125'; i.lines[0].unitPrice = '3.3333'; i.lines[0].unitCode = 'KGM' }),
    variant('special_credit_line', i => { i.lines[1].quantity = '-1' }),
    variant('special_correction', i => { i.typeCode = '384'; i.precedingInvoiceNo = 'RE-2026-0099' }),
    variant('special_iban_spaces', i => { i.seller.iban = 'DE02 1203 0000 0000 2020 51' })
  ]
}

async function main() {
  fs.mkdirSync(kosit, { recursive: true })
  const jar = await download(DOWNLOADS.validator)
  const zip = await download(DOWNLOADS.configuration)
  const configuration = path.join(kosit, 'configuration')
  if (!fs.existsSync(path.join(configuration, 'scenarios.xml'))) new AdmZip(zip).extractAllTo(configuration, true)

  fs.rmSync(out, { recursive: true, force: true })
  fs.mkdirSync(path.join(out, 'reports'), { recursive: true })
  const special = specialCases()
  const notReady = special.filter(invoice => validate(invoice).status !== 'READY')
  if (notReady.length) throw new Error(`Must be Ready in the app: ${notReady.map(i => i.sample)}`)

  const ready = [...samples.filter(invoice => validate(invoice).status === 'READY'), ...special]
  const names = []
  for (const invoice of ready) {
    for (const [name, xml] of [[invoice.sample, toXRechnung(invoice)], [`${invoice.sample}_zugferd`, toCii(invoice)]]) {
      fs.writeFileSync(path.join(out, `${name}.xml`), xml)
      names.push(name)
    }
  }

  const java = spawnSync('java', ['-jar', jar, '-s', path.join(configuration, 'scenarios.xml'),
    '-r', configuration, '-o', path.join(out, 'reports'),
    ...names.map(name => path.join(out, `${name}.xml`))], { encoding: 'utf8' })
  if (java.error) throw new Error('Java was not found. Install Java 11 or newer.')

  let rejected = 0
  for (const name of names) {
    const file = path.join(out, 'reports', `${name}-report.xml`)
    const report = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
    const accepted = /<rep:accept\b/.test(report)
    if (!accepted) rejected++
    const codes = [...new Set([...report.matchAll(/<rep:message\b[^>]*\bcode="([^"]+)"/g)].map(match => match[1]))]
    console.log(`${accepted ? 'ACCEPTED' : 'REJECTED'}  ${name}${codes.length ? `  (${codes.join(', ')})` : ''}`)
  }
  if (rejected) {
    if (!fs.readdirSync(path.join(out, 'reports')).length) console.error(java.stderr)
    throw new Error(`${rejected} of ${names.length} files were rejected. See out/kosit/reports/.`)
  }
  console.log(`\nThe official validator accepted all ${names.length} files.`)
}

main().catch(error => { console.error(error.message); process.exitCode = 1 })
