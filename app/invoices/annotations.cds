// What the Fiori screens show. There is no screen code: Fiori elements builds the pages from this file.
using CockpitService from '../../srv/cockpit-service';

// ---- Labels ----------------------------------------------------------------------------------

annotate CockpitService.Invoices with @title: '{i18n>Invoice}' {
  ID                  @UI.Hidden;
  invoiceNo           @title: '{i18n>InvoiceNo}';
  typeCode            @title: '{i18n>TypeCode}' @Common: {
    Text: type.name, TextArrangement: #TextOnly, ValueListWithFixedValues,
    ValueList: {
      CollectionPath: 'TypeCodes',
      Parameters: [
        { $Type: 'Common.ValueListParameterInOut', LocalDataProperty: typeCode, ValueListProperty: 'code' },
        { $Type: 'Common.ValueListParameterDisplayOnly', ValueListProperty: 'name' }
      ]
    }
  };
  issueDate           @title: '{i18n>IssueDate}';
  dueDate             @title: '{i18n>DueDate}';
  deliveryDate        @title: '{i18n>DeliveryDate}';
  buyerReference      @title: '{i18n>BuyerReference}';
  precedingInvoiceNo  @title: '{i18n>PrecedingInvoiceNo}';
  currency            @UI.Hidden;
  netTotal            @title: '{i18n>NetTotal}'   @Measures.ISOCurrency: currency;
  vatTotal            @title: '{i18n>VatTotal}'   @Measures.ISOCurrency: currency;
  grossTotal          @title: '{i18n>GrossTotal}' @Measures.ISOCurrency: currency;
  exportedAt          @title: '{i18n>ExportedAt}';
  xmlFileName         @title: '{i18n>XmlFileName}';
  xmlFile             @title: '{i18n>XmlFile}' @Core.MediaType: 'application/xml'
                      @Core.ContentDisposition: { Filename: xmlFileName, Type: 'attachment' };
  pdfFileName         @title: '{i18n>XmlFileName}';
  pdfFile             @title: '{i18n>PdfFile}' @Core.MediaType: 'application/pdf'
                      @Core.ContentDisposition: { Filename: pdfFileName, Type: 'attachment' };
  statusCriticality   @UI.Hidden;
  canCheck            @UI.Hidden;
  canExport           @UI.Hidden;
  canCorrect          @UI.Hidden;
  isExported          @UI.Hidden;
  isLocked            @UI.Hidden;
  workspace           @UI.Hidden;
  seller {
    name         @title: '{i18n>Name}';
    street       @title: '{i18n>Street}';
    postalCode   @title: '{i18n>PostalCode}';
    city         @title: '{i18n>City}';
    country      @title: '{i18n>Country}';
    vatId        @title: '{i18n>VatId}';
    taxNumber    @title: '{i18n>TaxNumber}';
    endpointId   @title: '{i18n>EndpointId}';
    contactName  @title: '{i18n>ContactName}';
    contactPhone @title: '{i18n>ContactPhone}';
    contactEmail @title: '{i18n>ContactEmail}';
    iban         @title: '{i18n>Iban}';
  };
  buyer {
    name       @title: '{i18n>Buyer}';
    street     @title: '{i18n>Street}';
    postalCode @title: '{i18n>PostalCode}';
    city       @title: '{i18n>City}';
    country    @title: '{i18n>Country}';
    vatId      @title: '{i18n>VatId}';
    endpointId @title: '{i18n>EndpointId}';
  };
  status              @title: '{i18n>Status}' @Common: {
    Text: status.name, TextArrangement: #TextOnly, ValueListWithFixedValues,
    ValueList: {
      CollectionPath: 'Statuses',
      Parameters: [
        { $Type: 'Common.ValueListParameterInOut', LocalDataProperty: status_code, ValueListProperty: 'code' },
        { $Type: 'Common.ValueListParameterDisplayOnly', ValueListProperty: 'name' }
      ]
    }
  };
};

annotate CockpitService.Statuses  with { code @Common: { Text: name, TextArrangement: #TextOnly }; };
annotate CockpitService.TypeCodes with { code @Common: { Text: name, TextArrangement: #TextOnly }; };
annotate CockpitService.Units     with { code @Common: { Text: name, TextArrangement: #TextOnly }; };

annotate CockpitService.InvoiceLines with @title: '{i18n>Line}' {
  ID          @UI.Hidden;
  lineNo      @title: '{i18n>LineNo}';
  description @title: '{i18n>Description}';
  quantity    @title: '{i18n>Quantity}';
  unitCode    @title: '{i18n>UnitCode}' @Common: {
    Text: unit.name, TextArrangement: #TextOnly, ValueListWithFixedValues,
    ValueList: {
      CollectionPath: 'Units',
      Parameters: [
        { $Type: 'Common.ValueListParameterInOut', LocalDataProperty: unitCode, ValueListProperty: 'code' },
        { $Type: 'Common.ValueListParameterDisplayOnly', ValueListProperty: 'name' }
      ]
    }
  };
  unitPrice   @title: '{i18n>UnitPrice}';
  netAmount   @title: '{i18n>NetAmount}';
  vatRate     @title: '{i18n>VatRate}';
};

annotate CockpitService.VatTotals with {
  vatRate @title: '{i18n>VatRate}'; netAmount @title: '{i18n>NetAmount}'; vatAmount @title: '{i18n>VatAmount}';
};

annotate CockpitService.Messages with {
  ruleId @title: '{i18n>Rule}'; text @title: '{i18n>Message}' @UI.MultiLineText;
};

annotate CockpitService.Messages with {
  field @title: '{i18n>Field}' @Common: { Text: fieldInfo.name, TextArrangement: #TextFirst };
};

annotate CockpitService.History with {
  ID        @UI.Hidden;
  workspace @UI.Hidden;
  position  @UI.Hidden;
  at        @title: '{i18n>HistoryAt}';
  user      @title: '{i18n>HistoryUser}';
  event     @title: '{i18n>HistoryEvent}' @Common: { Text: event.name, TextArrangement: #TextOnly };
  field     @title: '{i18n>Field}';
  oldValue  @title: '{i18n>OldValue}';
  newValue  @title: '{i18n>NewValue}';
};

// ---- Invoice list ----------------------------------------------------------------------------

annotate CockpitService.Invoices with @(
  UI.HeaderInfo: {
    TypeName: '{i18n>Invoice}', TypeNamePlural: '{i18n>Invoices}',
    Title: { Value: invoiceNo }, Description: { Value: buyer_name }
  },
  UI.SelectionFields: [ status_code, buyer_name, issueDate ],
  UI.PresentationVariant: { SortOrder: [{ Property: invoiceNo }], Visualizations: ['@UI.LineItem'] },
  UI.LineItem: [
    { Value: invoiceNo, ![@UI.Importance]: #High },
    { Value: buyer_name },
    { Value: issueDate },
    { Value: typeCode },
    { Value: grossTotal, ![@UI.Importance]: #High },
    { Value: status_code, Criticality: statusCriticality, ![@UI.Importance]: #High },
    { $Type: 'UI.DataFieldForAction', Action: 'CockpitService.validate',    Label: '{i18n>Check}' },
    { $Type: 'UI.DataFieldForAction', Action: 'CockpitService.recalculate', Label: '{i18n>Recalculate}' },
    { $Type: 'UI.DataFieldForAction', Action: 'CockpitService.exportXml',   Label: '{i18n>Export}' }
  ]
);

// ---- Invoice page ----------------------------------------------------------------------------

annotate CockpitService.Invoices with @(
  UI.HeaderFacets: [
    { $Type: 'UI.ReferenceFacet', Target: '@UI.DataPoint#Status' },
    { $Type: 'UI.ReferenceFacet', Target: '@UI.DataPoint#Gross' }
  ],
  UI.DataPoint #Status: { Value: status_code, Title: '{i18n>Status}', Criticality: statusCriticality },
  UI.DataPoint #Gross:  { Value: grossTotal,  Title: '{i18n>GrossTotal}' },
  UI.Identification: [
    { $Type: 'UI.DataFieldForAction', Action: 'CockpitService.validate',         Label: '{i18n>Check}',            ![@UI.Hidden]: {$edmJson: {$Or: [{$Not: {$Path: 'IsActiveEntity'}}, {$Not: {$Path: 'canCheck'}}]}} },
    { $Type: 'UI.DataFieldForAction', Action: 'CockpitService.recalculate',      Label: '{i18n>Recalculate}',      ![@UI.Hidden]: {$edmJson: {$Or: [{$Not: {$Path: 'IsActiveEntity'}}, {$Not: {$Path: 'canCheck'}}]}} },
    { $Type: 'UI.DataFieldForAction', Action: 'CockpitService.exportXml',        Label: '{i18n>Export}',           ![@UI.Hidden]: {$edmJson: {$Or: [{$Not: {$Path: 'IsActiveEntity'}}, {$Not: {$Path: 'canExport'}}]}} },
    { $Type: 'UI.DataFieldForAction', Action: 'CockpitService.createCorrection', Label: '{i18n>CreateCorrection}', ![@UI.Hidden]: {$edmJson: {$Or: [{$Not: {$Path: 'IsActiveEntity'}}, {$Not: {$Path: 'canCorrect'}}]}} }
  ],
  UI.Facets: [
    { $Type: 'UI.ReferenceFacet', ID: 'Messages', Label: '{i18n>Messages}', Target: 'messages/@UI.LineItem' },
    { $Type: 'UI.CollectionFacet', ID: 'General', Label: '{i18n>General}', Facets: [
      { $Type: 'UI.ReferenceFacet', Label: '{i18n>Invoice}', Target: '@UI.FieldGroup#Invoice' },
      { $Type: 'UI.ReferenceFacet', Label: '{i18n>Totals}',  Target: '@UI.FieldGroup#Totals' },
      { $Type: 'UI.ReferenceFacet', Label: '{i18n>Files}', Target: '@UI.FieldGroup#Export', ![@UI.Hidden]: {$edmJson: {$Not: {$Path: 'isExported'}}} }
    ] },
    { $Type: 'UI.ReferenceFacet', ID: 'Lines', Label: '{i18n>Lines}', Target: 'lines/@UI.LineItem' },
    { $Type: 'UI.ReferenceFacet', ID: 'VatTotals', Label: '{i18n>VatTotals}', Target: 'vatTotals/@UI.LineItem' },
    { $Type: 'UI.CollectionFacet', ID: 'Parties', Label: '{i18n>Parties}', Facets: [
      { $Type: 'UI.ReferenceFacet', Label: '{i18n>Buyer}',         Target: '@UI.FieldGroup#Buyer' },
      { $Type: 'UI.ReferenceFacet', Label: '{i18n>Seller}',        Target: '@UI.FieldGroup#Seller' },
      { $Type: 'UI.ReferenceFacet', Label: '{i18n>SellerContact}', Target: '@UI.FieldGroup#SellerContact' }
    ] },
    { $Type: 'UI.ReferenceFacet', ID: 'History', Label: '{i18n>History}', Target: 'history/@UI.PresentationVariant' }
  ],
  UI.FieldGroup #Invoice: { Data: [
    { Value: invoiceNo }, { Value: typeCode }, { Value: precedingInvoiceNo }, { Value: buyerReference },
    { Value: issueDate }, { Value: deliveryDate }, { Value: dueDate }
  ] },
  UI.FieldGroup #Totals: { Data: [ { Value: netTotal }, { Value: vatTotal }, { Value: grossTotal } ] },
  UI.FieldGroup #Export: { Data: [ { Value: xmlFile }, { Value: pdfFile }, { Value: exportedAt } ] },
  UI.FieldGroup #Buyer: { Data: [
    { Value: buyer_name }, { Value: buyer_street }, { Value: buyer_postalCode }, { Value: buyer_city },
    { Value: buyer_country }, { Value: buyer_endpointId }, { Value: buyer_vatId }
  ] },
  UI.FieldGroup #Seller: { Data: [
    { Value: seller_name }, { Value: seller_street }, { Value: seller_postalCode }, { Value: seller_city },
    { Value: seller_country }, { Value: seller_endpointId }, { Value: seller_vatId }, { Value: seller_taxNumber }
  ] },
  UI.FieldGroup #SellerContact: { Data: [
    { Value: seller_contactName }, { Value: seller_contactPhone }, { Value: seller_contactEmail }, { Value: seller_iban }
  ] }
);

// Exported invoices are locked, and an auditor may not change anything. So hide the buttons.
annotate CockpitService.Invoices with @(
  UI.UpdateHidden: isLocked,
  UI.DeleteHidden: isLocked,
  UI.CreateHidden: { $edmJson: { $Path: '/CockpitService.EntityContainer/Me/readOnly' } }
);

annotate CockpitService.InvoiceLines with @(
  UI.HeaderInfo: { TypeName: '{i18n>Line}', TypeNamePlural: '{i18n>Lines}', Title: { Value: description } },
  UI.PresentationVariant: { SortOrder: [{ Property: lineNo }], Visualizations: ['@UI.LineItem'] },
  UI.LineItem: [
    { Value: lineNo }, { Value: description }, { Value: quantity }, { Value: unitCode },
    { Value: unitPrice }, { Value: vatRate }, { Value: netAmount }
  ]
);

annotate CockpitService.VatTotals with @(
  UI.HeaderInfo: { TypeName: '{i18n>VatTotal}', TypeNamePlural: '{i18n>VatTotals}' },
  UI.LineItem: [ { Value: vatRate }, { Value: netAmount }, { Value: vatAmount } ]
);

annotate CockpitService.Messages with @(
  UI.HeaderInfo: { TypeName: '{i18n>Message}', TypeNamePlural: '{i18n>Messages}' },
  UI.PresentationVariant: { SortOrder: [{ Property: position }], Visualizations: ['@UI.LineItem'] },
  UI.LineItem: [
    { Value: ruleId, Criticality: criticality }, { Value: field }, { Value: text, ![@HTML5.CssDefaults]: { width: '45rem' } }
  ]
);

annotate CockpitService.History with @(
  UI.HeaderInfo: { TypeName: '{i18n>HistoryEntry}', TypeNamePlural: '{i18n>History}' },
  UI.PresentationVariant: {
    SortOrder: [{ Property: at, Descending: true }, { Property: position }], Visualizations: ['@UI.LineItem']
  },
  UI.LineItem: [
    { Value: at, ![@UI.Importance]: #High, ![@HTML5.CssDefaults]: { width: '12rem' } },
    { Value: user, ![@UI.Importance]: #Medium, ![@HTML5.CssDefaults]: { width: '13rem' } },
    { Value: event_code, ![@UI.Importance]: #High, ![@HTML5.CssDefaults]: { width: '8rem' } },
    { Value: field, ![@UI.Importance]: #High, ![@HTML5.CssDefaults]: { width: '12rem' } },
    { Value: oldValue, ![@UI.Importance]: #High, ![@HTML5.CssDefaults]: { width: '12rem' } },
    { Value: newValue, ![@UI.Importance]: #High, ![@HTML5.CssDefaults]: { width: '12rem' } }
  ]
);

// ---- Refresh after an action -------------------------------------------------------------------
// Tells the screens which data an action changes, so they reload it.

annotate CockpitService.Invoices with actions {
  validate    @Core.OperationAvailable: in.canCheck  @Common.SideEffects: { TargetEntities: [ in, in.messages, in.status, in.history ] };
  recalculate @Core.OperationAvailable: in.canCheck  @Common.SideEffects: { TargetEntities: [ in, in.messages, in.status, in.lines, in.vatTotals, in.history ] };
  exportXml   @Core.OperationAvailable: in.canExport @Common.SideEffects: { TargetEntities: [ in, in.status, in.history ] };
};
