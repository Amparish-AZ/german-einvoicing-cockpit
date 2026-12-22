"! Rules of the form "this field must be filled".
CLASS zcl_einv_rules_required DEFINITION PUBLIC FINAL CREATE PUBLIC.

  PUBLIC SECTION.
    INTERFACES zif_einv_rule.

  PRIVATE SECTION.
    TYPES:
      BEGIN OF ty_required,
        rule_id TYPE string,
        field   TYPE string,
        value   TYPE string,
        text_en TYPE string,
        text_de TYPE string,
      END OF ty_required,
      ty_required_fields TYPE STANDARD TABLE OF ty_required WITH EMPTY KEY.

    METHODS required_header_and_seller
      IMPORTING is_invoice       TYPE zif_einv_types=>ty_invoice
      RETURNING VALUE(rt_fields) TYPE ty_required_fields.

    METHODS required_contact
      IMPORTING is_invoice       TYPE zif_einv_types=>ty_invoice
      RETURNING VALUE(rt_fields) TYPE ty_required_fields.

    METHODS required_buyer
      IMPORTING is_invoice       TYPE zif_einv_types=>ty_invoice
      RETURNING VALUE(rt_fields) TYPE ty_required_fields.

ENDCLASS.


CLASS zcl_einv_rules_required IMPLEMENTATION.

  METHOD zif_einv_rule~check.
    DATA lt_fields TYPE ty_required_fields.

    APPEND LINES OF required_header_and_seller( is_invoice ) TO lt_fields.
    APPEND LINES OF required_contact( is_invoice ) TO lt_fields.
    APPEND LINES OF required_buyer( is_invoice ) TO lt_fields.

    LOOP AT lt_fields INTO DATA(ls_field).
      " A field that holds only spaces counts as empty.
      IF condense( ls_field-value ) = ``.
        APPEND VALUE #( rule_id  = ls_field-rule_id
                        severity = zif_einv_types=>c_severity-error
                        field    = ls_field-field
                        text_en  = ls_field-text_en
                        text_de  = ls_field-text_de ) TO rt_messages.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD required_header_and_seller.
    DATA(ls_seller) = is_invoice-seller.

    rt_fields = VALUE #(
      ( rule_id = `BR-03` field = `BT-2` value = is_invoice-issue_date
        text_en = `The issue date is missing. Enter the date of the invoice.`
        text_de = `Das Rechnungsdatum fehlt. Tragen Sie das Ausstellungsdatum ein.` )
      ( rule_id = `BR-CO-25` field = `BT-9` value = is_invoice-due_date
        text_en = `The due date is missing. Enter the date the payment is due.`
        text_de = `Das Fälligkeitsdatum fehlt. Tragen Sie ein, bis wann zu zahlen ist.` )
      ( rule_id = `BR-DE-15` field = `BT-10` value = is_invoice-buyer_reference
        text_en = `The buyer reference is missing. Enter the order number or the reference the buyer gave you.`
        text_de = `Die Käuferreferenz fehlt. Tragen Sie die Bestellnummer oder die Referenz des Käufers ein.` )
      ( rule_id = `BR-DE-1` field = `BG-16` value = ls_seller-iban
        text_en = `The payment details are missing. Enter the IBAN of the seller.`
        text_de = `Die Zahlungsangaben fehlen. Tragen Sie die IBAN des Verkäufers ein.` )
      ( rule_id = `BR-06` field = `BT-27` value = ls_seller-name
        text_en = `The seller name is missing. Enter the full company name.`
        text_de = `Der Name des Verkäufers fehlt. Tragen Sie den vollständigen Firmennamen ein.` )
      ( rule_id = `BR-DE-3` field = `BT-37` value = ls_seller-city
        text_en = `The seller city is missing. Enter the city.`
        text_de = `Der Ort des Verkäufers fehlt. Tragen Sie den Ort ein.` )
      ( rule_id = `BR-DE-4` field = `BT-38` value = ls_seller-postal_code
        text_en = `The seller postcode is missing. Enter the postcode.`
        text_de = `Die Postleitzahl des Verkäufers fehlt. Tragen Sie die Postleitzahl ein.` )
      ( rule_id = `PEPPOL-EN16931-R020` field = `BT-34` value = ls_seller-endpoint_id
        text_en = `The electronic address of the seller is missing. Enter the e-mail address used for invoices.`
        text_de = `Die elektronische Adresse des Verkäufers fehlt. Tragen Sie die E-Mail-Adresse für Rechnungen ein.` )
      ( rule_id = `BR-DE-16` field = `BT-31` value = ls_seller-vat_id && ls_seller-tax_number
        text_en = `The seller has no VAT ID and no tax number. Enter at least one of them.`
        text_de = `USt-IdNr. und Steuernummer des Verkäufers fehlen. Tragen Sie mindestens eine davon ein.` ) ).
  ENDMETHOD.

  METHOD required_contact.
    DATA(ls_seller) = is_invoice-seller.

    " If the whole contact is missing, only BR-DE-2 is reported.
    IF condense( ls_seller-contact_name && ls_seller-contact_phone && ls_seller-contact_email ) = ``.
      rt_fields = VALUE #(
        ( rule_id = `BR-DE-2` field = `BG-6`
          text_en = `The seller contact is missing. Enter name, phone and e-mail of a contact person.`
          text_de = `Der Ansprechpartner des Verkäufers fehlt. Tragen Sie Name, Telefon und E-Mail ein.` ) ).
      RETURN.
    ENDIF.

    rt_fields = VALUE #(
      ( rule_id = `BR-DE-5` field = `BT-41` value = ls_seller-contact_name
        text_en = `The name of the seller contact is missing. Enter a person or department.`
        text_de = `Der Name des Ansprechpartners fehlt. Tragen Sie eine Person oder Abteilung ein.` )
      ( rule_id = `BR-DE-6` field = `BT-42` value = ls_seller-contact_phone
        text_en = `The phone number of the seller contact is missing. Enter a phone number.`
        text_de = `Die Telefonnummer des Ansprechpartners fehlt. Tragen Sie eine Telefonnummer ein.` )
      ( rule_id = `BR-DE-7` field = `BT-43` value = ls_seller-contact_email
        text_en = `The e-mail address of the seller contact is missing. Enter an e-mail address.`
        text_de = `Die E-Mail-Adresse des Ansprechpartners fehlt. Tragen Sie eine E-Mail-Adresse ein.` ) ).
  ENDMETHOD.

  METHOD required_buyer.
    DATA(ls_buyer) = is_invoice-buyer.

    rt_fields = VALUE #(
      ( rule_id = `BR-07` field = `BT-44` value = ls_buyer-name
        text_en = `The buyer name is missing. Enter the full company name.`
        text_de = `Der Name des Käufers fehlt. Tragen Sie den vollständigen Firmennamen ein.` )
      ( rule_id = `BR-DE-8` field = `BT-52` value = ls_buyer-city
        text_en = `The buyer city is missing. Enter the city.`
        text_de = `Der Ort des Käufers fehlt. Tragen Sie den Ort ein.` )
      ( rule_id = `BR-DE-9` field = `BT-53` value = ls_buyer-postal_code
        text_en = `The buyer postcode is missing. Enter the postcode.`
        text_de = `Die Postleitzahl des Käufers fehlt. Tragen Sie die Postleitzahl ein.` )
      ( rule_id = `PEPPOL-EN16931-R010` field = `BT-49` value = ls_buyer-endpoint_id
        text_en = `The electronic address of the buyer is missing. Enter the e-mail address that receives invoices.`
        text_de = `Die elektronische Adresse des Käufers fehlt. Tragen Sie die E-Mail-Adresse für den Rechnungseingang ein.` ) ).
  ENDMETHOD.

ENDCLASS.
