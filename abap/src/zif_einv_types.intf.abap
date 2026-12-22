"! Data types for an invoice and the result of a check.
INTERFACE zif_einv_types PUBLIC.

  TYPES ty_amount   TYPE p LENGTH 15 DECIMALS 2.
  TYPES ty_quantity TYPE p LENGTH 13 DECIMALS 3.
  TYPES ty_price    TYPE p LENGTH 15 DECIMALS 4.
  TYPES ty_vat_rate TYPE p LENGTH 5 DECIMALS 2.

  "! ABAP has no null: an empty number is 0. The has_ fields tell "0" and "not filled" apart.
  TYPES:
    BEGIN OF ty_line,
      line_no        TYPE i,
      description    TYPE string,
      quantity       TYPE ty_quantity,
      has_quantity   TYPE abap_bool,
      unit_price     TYPE ty_price,
      has_unit_price TYPE abap_bool,
      net_amount     TYPE ty_amount,
      has_net_amount TYPE abap_bool,
      vat_rate       TYPE ty_vat_rate,
      has_vat_rate   TYPE abap_bool,
    END OF ty_line,
    ty_lines TYPE STANDARD TABLE OF ty_line WITH EMPTY KEY.

  TYPES:
    BEGIN OF ty_vat_total,
      vat_rate       TYPE ty_vat_rate,
      has_vat_rate   TYPE abap_bool,
      net_amount     TYPE ty_amount,
      has_net_amount TYPE abap_bool,
      vat_amount     TYPE ty_amount,
      has_vat_amount TYPE abap_bool,
    END OF ty_vat_total,
    ty_vat_totals TYPE STANDARD TABLE OF ty_vat_total WITH EMPTY KEY.

  TYPES:
    BEGIN OF ty_buyer,
      name        TYPE string,
      street      TYPE string,
      postal_code TYPE string,
      city        TYPE string,
      country     TYPE string,
      vat_id      TYPE string,
      endpoint_id TYPE string,
    END OF ty_buyer.

  TYPES:
    BEGIN OF ty_seller,
      name          TYPE string,
      street        TYPE string,
      postal_code   TYPE string,
      city          TYPE string,
      country       TYPE string,
      vat_id        TYPE string,
      endpoint_id   TYPE string,
      tax_number    TYPE string,
      contact_name  TYPE string,
      contact_phone TYPE string,
      contact_email TYPE string,
      iban          TYPE string,
    END OF ty_seller.

  "! Dates are texts in the form YYYY-MM-DD. The rules only ask whether they are filled.
  TYPES:
    BEGIN OF ty_invoice,
      invoice_no           TYPE string,
      type_code            TYPE string,
      issue_date           TYPE string,
      due_date             TYPE string,
      delivery_date        TYPE string,
      buyer_reference      TYPE string,
      preceding_invoice_no TYPE string,
      seller               TYPE ty_seller,
      buyer                TYPE ty_buyer,
      net_total            TYPE ty_amount,
      has_net_total        TYPE abap_bool,
      vat_total            TYPE ty_amount,
      has_vat_total        TYPE abap_bool,
      gross_total          TYPE ty_amount,
      has_gross_total      TYPE abap_bool,
      lines                TYPE ty_lines,
      vat_totals           TYPE ty_vat_totals,
    END OF ty_invoice.

  "! Facts from outside the invoice. The caller looks them up, so the rules need no database.
  TYPES:
    BEGIN OF ty_context,
      invoice_no_is_taken TYPE abap_bool,
    END OF ty_context.

  CONSTANTS:
    BEGIN OF c_severity,
      error   TYPE string VALUE `E`,
      warning TYPE string VALUE `W`,
    END OF c_severity.

  CONSTANTS:
    BEGIN OF c_status,
      ready TYPE string VALUE `READY`,
      error TYPE string VALUE `ERROR`,
    END OF c_status.

  TYPES:
    BEGIN OF ty_message,
      rule_id  TYPE string,
      severity TYPE string,
      field    TYPE string,
      text_en  TYPE string,
      text_de  TYPE string,
    END OF ty_message,
    ty_messages TYPE STANDARD TABLE OF ty_message WITH EMPTY KEY.

  TYPES:
    BEGIN OF ty_result,
      status   TYPE string,
      messages TYPE ty_messages,
    END OF ty_result.

ENDINTERFACE.
