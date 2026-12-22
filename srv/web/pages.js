// The website around the app. Each page is a file in site/en and site/de; site/layout.html is the frame around it.
const fs = require('node:fs')
const path = require('node:path')
const express = require('express')
const { rules } = require('../lib/rule-engine')

const SITE = path.join(__dirname, '../../site')
const PAGES = ['', 'why', 'how-it-works', 'features', 'about', 'sign-in'] // '' is the home page
const MENU = ['why', 'how-it-works', 'features', 'about']
const TEXTS = {
  en: {
    why: 'Why e-invoices', 'how-it-works': 'How it works', features: 'Features', about: 'About the project', 'sign-in': 'Sign in',
    menu: 'Menu', skip: 'Skip to the content', demo: 'Start the demo', other: 'de', otherName: 'Deutsch',
    note: 'A learning project with invented data. Not for real invoices, and not tax advice.', code: 'Source code on GitHub'
  },
  de: {
    why: 'Warum E-Rechnungen', 'how-it-works': 'So funktioniert es', features: 'Funktionen', about: 'Über das Projekt', 'sign-in': 'Anmelden',
    menu: 'Menü', skip: 'Zum Inhalt', demo: 'Demo starten', other: 'en', otherName: 'English',
    note: 'Ein Lernprojekt mit erfundenen Daten. Nicht für echte Rechnungen und keine Steuerberatung.', code: 'Quellcode auf GitHub'
  }
}

/** Replaces every {{name}} in a text by its value. */
const fill = (text, values) => text.replace(/{{([\w-]+)}}/g, (_, name) => {
  if (!(name in values)) throw new Error(`Unknown placeholder {{${name}}}`)
  return values[name]
})

function build(language, page) {
  const file = fs.readFileSync(path.join(SITE, language, `${page || 'home'}.html`), 'utf8')
  const shared = { ...TEXTS[language], language, page, ruleCount: rules.length }
  // The first line of each file holds the title and the description of the page.
  const [, title, description, content] = fill(file, shared).match(/^<!-- (.+?) \| (.+?) -->\n([\s\S]+)$/)
  const menu = MENU
    .map(name => `<a href="/${language}/${name}"${name === page ? ' aria-current="page"' : ''}>${shared[name]}</a>`)
    .join('\n      ')
  return fill(fs.readFileSync(path.join(SITE, 'layout.html'), 'utf8'), { ...shared, title, description, links: menu, content })
}

const router = express.Router()
const toLanguage = (req, res) => res.vary('Accept-Language').redirect(`/${req.acceptsLanguages('en', 'de') || 'en'}/`)
router.get(['/', '/index.html'], toLanguage)

for (const language of ['en', 'de']) {
  for (const page of PAGES) {
    const html = build(language, page)
    router.get(`/${language}/${page}`, (req, res) => res.type('html').send(html))
  }
  const missing = build(language, 'not-found')
  router.get(`/${language}/{*path}`, (req, res) => res.status(404).type('html').send(missing))
}

module.exports = router
