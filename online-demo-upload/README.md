# German E-Invoicing Cockpit

Checks German B2B invoices, explains every problem in German and English, and exports valid invoices as
XRechnung 3.0. Built with SAP CAP, OData V4 and Fiori elements. The invoice rules also exist as ABAP classes with
ABAP Unit tests. Everything runs on a laptop without an SAP system.

> Learning demo with invented data. Not for productive use, and not tax advice.

![An invoice with an error message in German](docs/images/messages-de.png)

## Start

You need [Node.js](https://nodejs.org) 22.12 or newer and an internet connection (the screens load SAPUI5 from SAP).

```
npm install
npm start
```

Then open <http://localhost:4004> and choose English or German.

The data lives in memory, so every start begins with the same 17 sample invoices.

## Try it: fix a broken invoice

1. Open invoice `RE-2027-0013` and choose **Check**. The message says the phone number is missing.
2. Choose **Edit**, enter a phone number under *Contact and Payment*, and **Save**. The status is *New* again.
3. Choose **Check**, then **Export XRechnung**. Download the file under *XRechnung File*.
4. The invoice is now locked. **Create Correction** makes a new invoice that refers to the original.

## Tests

| Command | What it does |
| --- | --- |
| `npm test` | Tests every rule, the amounts and the running service |
| `npm run kosit` | Exports 12 invoices and has the official KoSIT validator check them (needs Java 11 or newer) |
| `npm run abap` | Checks the ABAP syntax, runs the 24 ABAP Unit tests, and compares ABAP with JavaScript (needs git) |
| `npm run samples` | Rebuilds `samples/invoices.json` from the XML files |

GitHub runs the first three on every push.

## Online demo

`render.yaml` holds the settings for a free demo on [Render](https://render.com).

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Amparish-AZ/german-einvoicing-cockpit)

- The free server sleeps after 15 quiet minutes. The next visitor then waits about a minute.
- All visitors share the same sample invoices. They are reset after 15 quiet minutes, or with the button on the start page.
- The demo is only for trying the app. SAP's developer licence for CAP does not allow productive use on such a server.

## How it is built

```
app/index.html      The start page
app/invoices        Screens. annotations.cds describes them; Fiori elements builds the pages
srv/cockpit-service The OData service: status logic and actions
srv/lib/rules       The rules. They know nothing about the database or the screens
srv/lib/xrechnung   Writes the XML
db/schema.cds       The data model
abap/src            The same rules as ABAP classes, with ABAP Unit tests
samples             17 invoices: one correct, 16 with one deliberate mistake each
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

## Limits

- Domestic invoices in euros only, with 19%, 7% or 0% VAT. 0% is exported as "zero rated" (for example solar modules).
  Tax-exempt supplies and reverse charge are not covered.
- The app does not send invoices, receive them or post them to accounting.
- No login and no permanent database. Both would be needed for real use.
- Some checks are stricter than the official ones: VAT must match to the cent, and German VAT IDs need nine digits.

## Next

Build the app as an ABAP RAP app on top of these classes, once an SAP system is available. The message texts then move
from the code into a message class, so that they can be translated the SAP way.
