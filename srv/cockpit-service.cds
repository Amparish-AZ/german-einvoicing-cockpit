using einvoicing from '../db/schema';

/**
 * Two roles: a clerk works on invoices, an auditor only reads them.
 * Every "where" below keeps users inside their own workspace.
 */
@requires: ['clerk', 'auditor']
service CockpitService @(path: '/odata/v4/cockpit') {

  @odata.draft.enabled
  @restrict: [
    { grant: 'READ', to: 'auditor', where: (workspace = $user.workspace) },
    { grant: '*',    to: 'clerk',   where: (workspace = $user.workspace) }
  ]
  entity Invoices as projection on einvoicing.Invoices {
    *,
    status.criticality as statusCriticality : Integer,
    // Which buttons the screens show. The service checks again before it does anything.
    (status.code <> 'EXPORTED') as canCheck   : Boolean,
    (status.code = 'READY')     as canExport  : Boolean,
    (status.code = 'EXPORTED')  as canCorrect : Boolean,
    (status.code = 'EXPORTED')  as isExported : Boolean,
    (status.code = 'EXPORTED')  as isLocked   : Boolean
  } actions {
    /** Runs all rules, replaces the messages and sets the status. */
    action validate()         returns Invoices;
    /** Rebuilds line amounts, VAT groups and totals from quantity x price. */
    action recalculate()      returns Invoices;
    /** Creates the XRechnung file and the ZUGFeRD PDF, and locks the invoice. */
    action exportXml()        returns Invoices;
    /** Copies an exported invoice into a new one of type 384. */
    action createCorrection() returns Invoices;
  };

  /** Creates an invoice from an XRechnung file (UBL or CII) and checks it. */
  @requires: 'clerk'
  action importXRechnung(xml : LargeString) returns Invoices;

  /** Creates an invoice from the data inside a ZUGFeRD PDF and checks it. */
  @requires: 'clerk'
  action importZugferd(pdf : LargeBinary) returns Invoices;

  /** Checks every invoice with the status New. Returns how many. */
  @requires: 'clerk'
  action checkAllNew() returns Integer;

  /** Who is signed in. The screens hide what this person may not do. */
  @readonly @odata.singleton
  entity Me {
    key id       : String(80);
        readOnly : Boolean;
  }

  @restrict: [
    { grant: 'READ', to: 'auditor', where: (invoice.workspace = $user.workspace) },
    { grant: '*',    to: 'clerk',   where: (invoice.workspace = $user.workspace) }
  ]
  entity InvoiceLines as projection on einvoicing.InvoiceLines;

  @restrict: [{ grant: 'READ', where: (invoice.workspace = $user.workspace) }]
  entity VatTotals as projection on einvoicing.VatTotals;

  @restrict: [{ grant: 'READ', where: (invoice.workspace = $user.workspace) }]
  entity Messages as projection on einvoicing.Messages {
    *,
    (case when $user.locale = 'de' then textDe else textEn end) as text : String(400),
    (case when severity = 'E' then 1 else 2 end) as criticality : Integer
  };

  @restrict: [{ grant: 'READ', where: (workspace = $user.workspace) }]
  entity History as projection on einvoicing.History;

  @restrict: [{ grant: 'READ', where: (workspace = $user.workspace) }]
  @cds.redirection.target: false
  entity StatusFigures as projection on einvoicing.StatusFigures;

  @restrict: [{ grant: 'READ', where: (workspace = $user.workspace) }]
  @cds.redirection.target: false
  entity AreaFigures as projection on einvoicing.AreaFigures;

  @readonly entity InvoiceFields as projection on einvoicing.InvoiceFields;
  @readonly entity Areas     as projection on einvoicing.Areas;
  @readonly entity Statuses  as projection on einvoicing.Statuses;
  @readonly entity TypeCodes as projection on einvoicing.TypeCodes;
  @readonly entity Units     as projection on einvoicing.Units;
  @readonly entity Events    as projection on einvoicing.Events;
}

// Only the service may set these fields, never a client.
annotate CockpitService.Invoices with {
  workspace @readonly; status @readonly; netTotal @readonly; vatTotal @readonly; grossTotal @readonly;
  exportedAt @readonly; xmlFile @readonly; xmlFileName @readonly; pdfFile @readonly; pdfFileName @readonly; currency @readonly;
  vatTotals @readonly; messages @readonly;
};
annotate CockpitService.InvoiceLines with { lineNo @readonly; netAmount @readonly; };
