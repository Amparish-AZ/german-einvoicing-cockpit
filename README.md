# German E-Invoicing Cockpit

Checks German B2B invoices, explains every problem in German and English, and exports valid invoices as
XRechnung 3.0 and as ZUGFeRD PDF. Built with SAP CAP, OData V4 and Fiori elements. The invoice rules also exist as ABAP classes with
ABAP Unit tests. Everything runs on a laptop without an SAP system.

> Learning demo with invented data. Not for productive use, and not tax advice.

![An invoice with an error message in German](docs/images/messages-de.png)

## Start

You need [Node.js](https://nodejs.org) 22.12 or newer and an internet connection (the screens load SAPUI5 from SAP).

```
npm install
npm start
```

Then open <http://localhost:4004> and choose **Start the demo**. You get your own copy of 17 sample invoices. The data
lives in memory, so it is gone when you stop the app. See *Permanent database* to keep it.

## Try it: fix a broken invoice

The demo opens a broken invoice, and a guide at the top says what to do next. It puts a blue frame around the right button
and the field to correct. **Hide guide** turns it off. These are the steps:

1. In invoice `RE-2027-0013`, choose **Check**. The message says the phone number is missing.
2. Choose **Edit**, enter a phone number under *Contact and Payment*, and **Save**. The status is *New* again.
3. Choose **Check**, then **Export**. Download the invoice in the guide, as XRechnung or as PDF (ZUGFeRD).
4. The invoice is now locked. **Create Correction** makes a new invoice that refers to the original.
5. *History* shows who did what and when, with the old and the new value of every changed field.
6. Choose **Import invoice** in the list and pick a file from `samples/xml`, or a ZUGFeRD PDF. The app reads it and checks it at
   once.
7. Choose **Overview** at the top, then **Check all new invoices**. The charts show where the mistakes are. Click a number or a
   bar to see the invoices behind it.
8. Choose **View as Auditor** at the top. An auditor can read everything and change nothing.

## Tests

| Command | What it does |
| --- | --- |
| `npm test` | Tests every rule, the amounts, the running service and the access rights |
| `npm run kosit` | Exports 12 invoices in both XML formats and has the official KoSIT validator check them (needs Java 11 or newer) |
| `npm run abap` | Checks the ABAP syntax, runs the 24 ABAP Unit tests, and compares ABAP with JavaScript (needs git) |
| `npm run samples` | Rebuilds `samples/invoices.json` from the XML files |

GitHub runs the first three on every push.

## Online demo

`render.yaml` holds the settings for a free demo on [Render](https://render.com).

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Amparish-AZ/german-einvoicing-cockpit)

- The free server sleeps after 15 quiet minutes. The next visitor then waits about a minute.
- Every visitor works in a private workspace. It is deleted after about seven days.

## Settings

All settings are environment variables. None is needed on your own computer.

| Name | What it does |
| --- | --- |
| `DATABASE_URL` | Address of a PostgreSQL database, for example from [Neon](https://neon.com). Without it, the data lives in memory |
| `PUBLIC_DEMO` | `true` allows visitors to try the demo without an account |
| `SESSION_SECRET` | Signs the session cookie. Without it, the app derives a secret from `DATABASE_URL` |

**Permanent database:** set `DATABASE_URL` and start the app. It creates the tables, and adds new fields after an update.
Then you can create accounts:

```
npm run add-user -- anna clerk
npm run add-user -- ben auditor anna      (ben shares the workspace of anna)
```

To run the service tests on PostgreSQL, set `DATABASE_URL` to an **empty test database** and run
`node --test test/service.test.js`.

## Security

- Two roles, and every query is limited to the workspace of the user. `test/access.test.js` plays an attacker who tries to get at the data of others.
- Passwords are stored as scrypt hashes. The session cookie is signed, and scripts and other websites cannot use it.
- Repeated sign-in attempts are slowed down. Security headers limit which scripts a page may load.
- Imported files are refused if they contain a DOCTYPE, unknown content or values that do not fit.

## How it is built

```
site                  The text of the website, in English and German. srv/web/pages.js builds the pages
app/site              Styles, script, fonts and pictures of the website
app/guide             The bar and the guide above the screens
app/invoices          Screens. annotations.cds describes them; Fiori elements builds the pages. The overview is a custom page
srv/cockpit-service   The OData service: status logic and actions
srv/web               Sign-in, sessions, workspaces and the database connection
srv/lib/rules         The rules. They know nothing about the database or the screens
srv/lib/xrechnung     Writes the XRechnung (UBL format). ubl-reader reads it
srv/lib/zugferd       Writes the PDF. cii.js writes the data inside it (CII format), and cii-reader reads it
srv/lib/invoice-file  Opens an imported file and chooses the right reader
db/schema.cds         The data model
abap/src              The same rules as ABAP classes, with ABAP Unit tests
samples               17 invoices: one correct, 16 with one deliberate mistake each
```

New here? Read the [code walkthrough](docs/WALKTHROUGH.md).

## The rules in ABAP

`abap/src` holds the same rules as ABAP classes. They pass the abaplint syntax check for ABAP Cloud.

There is no SAP system behind this project. The open-source [abaplint transpiler](https://github.com/abaplint/transpiler)
translates the ABAP code to JavaScript, and Node.js runs its ABAP Unit tests. A second test sends the 17 samples, one
mistake per rule and 300 random invoices to both versions. Both must return the same messages.

This is a good check, but not the same as a real SAP system. The classes have **not yet** been activated on one.

**Two decisions worth knowing**

- Seller and buyer are saved on the invoice itself. An exported invoice must not change when an address changes later.
- The official validator accepts a correctly calculated invoice at 16% VAT, or one without a delivery date.
  German VAT law does not, so the app adds its own rules for this. Their IDs start with `ZDE`.

## What is missing for real company use

This is a portfolio project built to production standards, not a product. A company would still need:

- **A licence.** SAP's developer licence for CAP allows productive use only on SAP BTP or another platform licensed from SAP.
- **Company sign-in.** Single sign-on (for example SAP Cloud Identity Services) with a second factor, instead of local passwords.
- **An archive.** German tax law (GoBD) asks for unchangeable storage of invoices for years, and written procedures.
- **Data protection.** Contracts with the hosting services, deletion rules and a privacy notice (GDPR).
- **Operations.** Paid servers that do not sleep, tested backups, monitoring, and an independent security test.

**Limits of the app itself**

- The KoSIT validator checks the data inside the ZUGFeRD PDF, but not the PDF itself. For that, two sample PDFs were checked by
  hand with [Mustang](https://github.com/ZUGFeRD/mustangproject) 2.27.0, which found them valid (PDF/A-3b, EN 16931 profile).
- The PDF is always in German. Characters outside its font, such as Chinese, appear as `?` on the page. The data keeps them.
- Domestic invoices in euros only, with 19%, 7% or 0% VAT. 0% is exported as "zero rated" (for example solar modules).
  Tax-exempt supplies, reverse charge, discounts and prepayments are not covered. The import refuses such files.
- The app does not send invoices or post them to accounting.
- Some checks are stricter than the official ones: VAT must match to the cent, and German VAT IDs need nine digits.

## Next

Build the app as an ABAP RAP app on top of these classes, once an SAP system is available. The message texts then move
from the code into a message class, so that they can be translated the SAP way.
