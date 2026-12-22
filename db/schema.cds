namespace einvoicing;

using { cuid, managed, sap.common.CodeList } from '@sap/cds/common';

type Amount   : Decimal(15, 2);
type TypeCode : String(3) enum { invoice = '380'; correction = '384'; };
type UnitCode : String(3) enum { piece = 'C62'; hour = 'HUR'; day = 'DAY'; kilogram = 'KGM'; metre = 'MTR'; litre = 'LTR';
  item = 'H87'; flatRate = 'LS'; month = 'MON'; minute = 'MIN'; kilometre = 'KTM'; squareMetre = 'MTK'; tonne = 'TNE'; };

/** Address data that seller and buyer have in common. */
type Address {
  name       : String(120);
  street     : String(120);
  postalCode : String(10);
  city       : String(80);
  country    : String(2) default 'DE';
  vatId      : String(20);
  endpointId : String(120);
}

type Seller : Address {
  taxNumber    : String(20);
  contactName  : String(80);
  contactPhone : String(40);
  contactEmail : String(120);
  iban         : String(34);
}

/**
 * Seller and buyer are stored on the invoice itself, not linked to master data.
 * An exported invoice must never change because somebody edits an address later.
 */
entity Invoices : cuid, managed {
  workspace          : UUID;
  invoiceNo          : String(30);
  typeCode           : TypeCode default '380' @assert.range;
  type               : Association to TypeCodes on type.code = typeCode;
  issueDate          : Date;
  dueDate            : Date;
  deliveryDate       : Date;
  buyerReference     : String(100);
  precedingInvoiceNo : String(30);
  seller             : Seller;
  buyer              : Address;
  currency           : String(3) default 'EUR';
  netTotal           : Amount;
  vatTotal           : Amount;
  grossTotal         : Amount;
  status             : Association to Statuses default 'NEW';
  exportedAt         : Timestamp;
  xmlFileName        : String(60);
  xmlFile            : LargeBinary;
  pdfFileName        : String(60);
  pdfFile            : LargeBinary;
  lines              : Composition of many InvoiceLines on lines.invoice = $self;
  vatTotals          : Composition of many VatTotals on vatTotals.invoice = $self;
  messages           : Composition of many Messages on messages.invoice = $self;
  // Not a composition: the history must survive when the invoice is deleted.
  history            : Association to many History on history.invoice = $self;
}

entity InvoiceLines : cuid {
  invoice     : Association to Invoices;
  lineNo      : Integer;
  description : String(200);
  quantity    : Decimal(13, 3);
  unitCode    : UnitCode default 'C62' @assert.range;
  unit        : Association to Units on unit.code = unitCode;
  unitPrice   : Decimal(15, 4);
  netAmount   : Amount;
  vatRate     : Decimal(5, 2) default 19;
}

entity VatTotals : cuid {
  invoice   : Association to Invoices;
  vatRate   : Decimal(5, 2);
  netAmount : Amount;
  vatAmount : Amount;
}

entity Messages : cuid {
  invoice   : Association to Invoices;
  position  : Integer;
  ruleId    : String(30);
  severity  : String(1) enum { error = 'E'; warning = 'W'; };
  field     : String(20);
  fieldInfo : Association to InvoiceFields on fieldInfo.code = field;
  textEn    : String(400);
  textDe    : String(400);
}

/** One row per event, or per changed field. Rows are only added, never changed. */
entity History : cuid {
  workspace : UUID;
  invoice   : Association to Invoices;
  invoiceNo : String(30);
  at        : Timestamp;
  position  : Integer;
  user      : String(80);
  event     : Association to Events;
  field     : String(60);
  oldValue  : String(200);
  newValue  : String(200);
}

entity Events : CodeList {
  key code : String(10) enum {
    created = 'CREATED'; imported = 'IMPORTED'; changed = 'CHANGED'; checked = 'CHECKED';
    calculated = 'CALCULATED'; exported = 'EXPORTED'; deleted = 'DELETED';
  };
}

/** Invoices belong to a workspace. Users only ever see their own workspace. */
entity Workspaces {
  key ID        : UUID;
      demo      : Boolean default false;
      createdAt : Timestamp;
}

/** Accounts for people who are not just trying the demo. Never published by a service. */
entity Users {
  key name         : String(60);
      passwordHash : String(200);
      role         : String(10) enum { clerk; auditor; };
      workspace    : Association to Workspaces;
}

entity Statuses : CodeList {
  key code        : String(10) enum { new = 'NEW'; error = 'ERROR'; ready = 'READY'; exported = 'EXPORTED'; };
      criticality : Integer;
}

/** The parts of an invoice a message can point to, such as BT-42 for the phone number. */
entity InvoiceFields : CodeList {
  key code : String(20);
      area : Association to Areas;
}

/** Groups the fields for the overview: seller, buyer, amounts and so on. */
entity Areas : CodeList { key code : String(10); }

entity TypeCodes : CodeList { key code : TypeCode; }

entity Units : CodeList { key code : UnitCode; }

// ---- Figures for the overview --------------------------------------------------------------------

/** How many invoices have which status, and what they are worth. A correction replaces its original, so its amount does not count again. */
entity StatusFigures as select from Invoices {
  key workspace,
  key status.code as status : String(10),
      count(*) as invoices : Integer,
      sum(case when typeCode = '384' then 0 else grossTotal end) as grossTotal : Amount
} group by workspace, status.code;

/** How many invoices have a mistake in which area. Warnings do not count. */
entity AreaFigures as select from Messages {
  key invoice.workspace as workspace,
  key fieldInfo.area.code as area : String(10),
      count(distinct invoice.ID) as invoices : Integer
} where severity = 'E' group by invoice.workspace, fieldInfo.area.code;
