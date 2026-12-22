# Code walkthrough

Read the files in this order. Each step names one idea to learn and one question to answer aloud.
If you can answer all nine, you can explain this project in an interview.

## 1. The data model: `db/schema.cds`

This file describes the tables. `entity Invoices` becomes a database table and later an OData resource.

- `Composition of many InvoiceLines` means the invoice **owns** its lines. Delete the invoice and the lines go too.
- `type Address` is used for seller and buyer, so the fields are written only once.
- `cuid` adds a technical key. `managed` adds who created and changed the record, and when.

**Learn:** the difference between a composition (owns) and an association (points to).
**Question:** why is the invoice number not the key of the table?
*Because a broken invoice may have no number yet, and two sellers may use the same one.*

## 2. The service: `srv/cockpit-service.cds`

The database is private. This file decides what the outside world may see and do.

- `as projection on` publishes a table through the service.
- `@odata.draft.enabled` lets a user edit without saving half-finished data.
- `actions` are the buttons: `validate`, `recalculate`, `exportXml`, `createCorrection`.
- `@readonly` stops a client from setting the status or the totals itself.
- `@restrict` says which role may do what. `where: (workspace = $user.workspace)` hides the data of everybody else.

**Question:** what could go wrong if `status` were not read-only?

## 3. The rules: `srv/lib/rule-engine.js` and `srv/lib/rules/`

A rule has an ID, a severity and a `check` function. The function gets an invoice and returns a list of messages.
An empty list means everything is fine. The engine runs all rules and collects the messages.

- `required-fields.js`: "this field must be filled", one row per rule.
- `amounts.js`: lines, VAT groups and totals must add up.
- `plausibility.js`: IBAN, VAT ID and our own `ZDE` rules.

The rules never read the database. The one fact they need from it, "is this number taken?", is passed in as `context`.
That is why they can be tested in milliseconds, and why the same rules could be written in ABAP (step 8).

**Learn:** a *pure function* gives the same result for the same input and changes nothing else.
**Question:** how would you add a rule that the due date must not be before the issue date?

## 4. The money: `srv/lib/amounts.js`

In JavaScript, `0.1 + 0.2` gives `0.30000000000000004`. For money that is not acceptable, so all amounts use `Decimal`.

VAT is rounded once per VAT rate, not once per line. Three lines of €0.33 at 19% give €0.19 VAT.
Rounding each line would give €0.18.

**Question:** where would a one-cent difference be noticed first in a real company?

## 5. The service logic: `srv/cockpit-service.js`

This file connects everything. `before` handlers run ahead of CAP's own logic, and `on` handlers replace it.

- `before(['EDIT', 'UPDATE', 'DELETE'])` refuses changes to an exported invoice.
- `before(['CREATE', 'UPDATE'])` sets the status back to *New*, because an old check says nothing about new data.
- `on('validate')` loads the invoice, runs the rules, and saves the messages and the status.
- `on('UPDATE')` compares the invoice before and after saving. `srv/lib/changes.js` lists the differences for the history.
- `on('importXRechnung')` and `on('importZugferd')` read a file with `srv/lib/invoice-file.js`. What the app cannot store, it refuses.

All database access is in `srv/lib/repository.js`.

**Question:** the button is already hidden for exported invoices. Why does the service check again?
*Because anyone can call the service directly. Hiding a button is comfort, not protection.*

## 6. The export: `srv/lib/xrechnung.js`

`el` writes one XML element and `group` writes an element with children. Both leave out empty values.
The order of the elements is fixed by the standard, so do not sort them.

`escape` turns `&` into `&amp;`. Without it, a buyer called "Müller & Söhne" would produce a broken file.

**Question:** what is the difference between `S` and `Z` in `taxCategory`?

There are two official XML formats for the same content. XRechnung uses UBL here, and a ZUGFeRD PDF contains CII (`srv/lib/cii.js`).
`srv/lib/zugferd.js` draws the page and attaches the CII data. A test reads both formats back and compares them.

An uploaded PDF can come from anyone, so `srv/lib/invoice-file.js` only looks for the attached data and never interprets the rest.

**Question:** why does `invoice-file.js` limit how much data it unpacks?
*A small compressed file can grow to gigabytes. Without the limit, one upload could stop the server.*

## 7. The screens: `app/invoices/annotations.cds`

There is almost no screen code. The annotations describe **what** to show, and Fiori elements decides **how**.

- `UI.LineItem` is a table, `UI.FieldGroup` a form and `UI.Facets` the sections of the page.
- `Common.SideEffects` tells the page what to reload after a button. Without it, the status stayed "New" on the screen
  although the check had worked.

The same annotations exist in ABAP RAP, so this knowledge carries over to stage 3.

The overview is a custom page inside the same Fiori elements app (`app/invoices/webapp/ext/Overview.view.xml`). Its numbers
come from two CDS views in `db/schema.cds`: `StatusFigures` and `AreaFigures`. The database counts and adds, not the browser.

**Question:** why does `StatusFigures` add 0 instead of the amount when the type is 384?

The guide above the screens is in `app/guide/guide.js`. `nextStep` looks at the status and the first message of the open
invoice and returns what to say and which button to mark. It only reads data, so the screens work the same without it.

## 8. The rules in ABAP: `abap/src/`

Read the files in this order. Compare each one with its JavaScript twin.

| ABAP | JavaScript | What it does |
| --- | --- | --- |
| `zif_einv_types` | the invoice object | Data types of an invoice and of a message |
| `zcl_einv_validator` | `rule-engine.js` | Runs all rules and sets the status |
| `zif_einv_rule` | the `check` function | The interface: what every rule class must offer |
| `zcl_einv_rules_required`, `_amounts`, `_plausible` | `rules/*.js` | The rules |
| `zcl_einv_amounts`, `zcl_einv_iban` | `amounts.js`, `iban.js` | Money and IBAN |

- `zif_` is an interface and `zcl_` a class. The `z` marks customer code, so it never collides with SAP's own names.
- Type `p` calculates with exact decimals. JavaScript needs a library for that.
- ABAP has no `null`: an empty number is 0. That is why the types have fields such as `has_unit_price`.
  A free item (price 0) is allowed, a forgotten price is not.
- `*.testclasses.abap` holds the ABAP Unit tests. `setup` builds a correct invoice before every test, and each test
  breaks one thing.

Run `npm run abap`. It translates the ABAP code to JavaScript, because this project has no SAP system.

**Learn:** the validator only knows the interface, not the rule classes behind it. This is called polymorphism.
**Question:** what must change if you add a fourth rule class?
*Only one line in the constructor of `zcl_einv_validator`.*

## 9. Who are you, and what may you do: `srv/web/`

These are two different questions. *Authentication* asks who you are. *Authorization* asks what you may do.

- `routes.js` handles the sign-in. For the demo, it creates a private workspace with the sample invoices.
- `session.js` puts your name, role and workspace into a cookie and signs it. You can read the cookie, but if you change
  one letter, the signature no longer fits.
- `auth.js` runs before every request. It checks the cookie and tells CAP who you are.
- `@restrict` in `srv/cockpit-service.cds` then decides what you may see and do.
- `database.js` connects to PostgreSQL if `DATABASE_URL` is set. The rest of the code does not notice the difference.

Now read `test/access.test.js`. Ben tries to read, change and delete an invoice of Anna, and must always fail.

**Question:** the auditor sees no Edit button. Why does the test still send an edit request as auditor?
**Question:** why does the app store a hash of the password, and not the password?
*If somebody steals the database, they still do not know the passwords.*

## Your turn

These changes are small, and they make the project yours:

1. Add the rule "due date is not before issue date" as `ZDE-06`, in both languages, with a mistake in `test/mistakes.js`.
   Then `npm run abap` fails, because the ABAP version does not know the rule yet. Add it there too.
2. Add the unit "Set" (code `SET`) to the model and the two `Units` files.
3. Show the net total in the invoice list.
