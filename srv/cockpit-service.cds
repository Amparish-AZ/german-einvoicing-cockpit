using einvoicing from '../db/schema';

service CockpitService @(path: '/odata/v4/cockpit') {

  @odata.draft.enabled
  entity Invoices as projection on einvoicing.Invoices {
    *,
    status.criticality as statusCriticality : Integer,
    (status.code <> 'EXPORTED') as canCheck       : Boolean,
    (status.code = 'READY')     as canExport      : Boolean,
    (status.code = 'EXPORTED')  as canCorrect     : Boolean
  } actions {
    /** Runs all rules, replaces the messages and sets the status. */
    action validate()         returns Invoices;
    /** Rebuilds line amounts, VAT groups and totals from quantity x price. */
    action recalculate()      returns Invoices;
    /** Creates the XRechnung file and locks the invoice. */
    action exportXml()        returns Invoices;
    /** Copies an exported invoice into a new one of type 384. */
    action createCorrection() returns Invoices;
  };

  entity InvoiceLines as projection on einvoicing.InvoiceLines;

  @readonly entity VatTotals as projection on einvoicing.VatTotals;

  @readonly entity Messages as projection on einvoicing.Messages {
    *,
    (case when $user.locale = 'de' then textDe else textEn end) as text : String(400),
    (case when severity = 'E' then 1 else 2 end) as criticality : Integer
  };

  @readonly entity Statuses  as projection on einvoicing.Statuses;
  @readonly entity TypeCodes as projection on einvoicing.TypeCodes;
  @readonly entity Units     as projection on einvoicing.Units;

  /** Deletes everything and loads the 17 sample invoices again. */
  action resetDemoData();
}

// Only the service may set these fields, never a client.
annotate CockpitService.Invoices with {
  status @readonly; netTotal @readonly; vatTotal @readonly; grossTotal @readonly;
  exportedAt @readonly; xmlFile @readonly; xmlFileName @readonly; currency @readonly;
  vatTotals @readonly; messages @readonly;
};
annotate CockpitService.InvoiceLines with { lineNo @readonly; netAmount @readonly; };
