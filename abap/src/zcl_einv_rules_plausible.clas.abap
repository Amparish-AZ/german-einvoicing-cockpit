"! VAT ID and IBAN format, one official warning, and our own ZDE rules.
"! ZDE rules are not official: they cover German law and the scope of this app.
CLASS zcl_einv_rules_plausible DEFINITION PUBLIC FINAL CREATE PUBLIC.

  PUBLIC SECTION.
    INTERFACES zif_einv_rule.

  PRIVATE SECTION.
    DATA mt_messages TYPE zif_einv_types=>ty_messages.

    METHODS check_vat_ids
      IMPORTING is_invoice TYPE zif_einv_types=>ty_invoice.

    METHODS check_iban
      IMPORTING is_invoice TYPE zif_einv_types=>ty_invoice.

    METHODS check_correction
      IMPORTING is_invoice TYPE zif_einv_types=>ty_invoice.

    METHODS check_delivery_date
      IMPORTING is_invoice TYPE zif_einv_types=>ty_invoice.

    METHODS check_vat_rates
      IMPORTING is_invoice TYPE zif_einv_types=>ty_invoice.

    METHODS check_invoice_number
      IMPORTING is_invoice TYPE zif_einv_types=>ty_invoice
                is_context TYPE zif_einv_types=>ty_context.

    METHODS check_addresses
      IMPORTING is_invoice TYPE zif_einv_types=>ty_invoice.

    METHODS add_message
      IMPORTING iv_rule_id  TYPE string
                iv_severity TYPE string DEFAULT zif_einv_types=>c_severity-error
                iv_field    TYPE string
                iv_text_en  TYPE string
                iv_text_de  TYPE string.

    CLASS-METHODS is_german_vat_id
      IMPORTING iv_vat_id    TYPE string
      RETURNING VALUE(rv_ok) TYPE abap_bool.

ENDCLASS.


CLASS zcl_einv_rules_plausible IMPLEMENTATION.

  METHOD zif_einv_rule~check.
    CLEAR mt_messages.

    check_vat_ids( is_invoice ).
    check_iban( is_invoice ).
    check_correction( is_invoice ).
    check_delivery_date( is_invoice ).
    check_vat_rates( is_invoice ).
    check_invoice_number( is_invoice = is_invoice
                          is_context = is_context ).
    check_addresses( is_invoice ).

    rt_messages = mt_messages.
  ENDMETHOD.

  METHOD check_vat_ids.
    IF is_german_vat_id( is_invoice-seller-vat_id ) = abap_false.
      add_message( iv_rule_id = `BR-CO-09`
                   iv_field   = `BT-31`
                   iv_text_en = `The VAT ID of the seller is not valid. It must be DE followed by nine digits.`
                   iv_text_de = `Die USt-IdNr. des Verkäufers ist nicht gültig. Sie besteht aus DE und neun Ziffern.` ).
    ENDIF.
    IF is_german_vat_id( is_invoice-buyer-vat_id ) = abap_false.
      add_message( iv_rule_id = `BR-CO-09`
                   iv_field   = `BT-48`
                   iv_text_en = `The VAT ID of the buyer is not valid. It must be DE followed by nine digits.`
                   iv_text_de = `Die USt-IdNr. des Käufers ist nicht gültig. Sie besteht aus DE und neun Ziffern.` ).
    ENDIF.
  ENDMETHOD.

  METHOD check_iban.
    " A missing IBAN is reported by rule BR-DE-1.
    IF condense( is_invoice-seller-iban ) = ``
        OR zcl_einv_iban=>is_valid( is_invoice-seller-iban ) = abap_true.
      RETURN.
    ENDIF.
    add_message( iv_rule_id  = `BR-DE-19`
                 iv_severity = zif_einv_types=>c_severity-warning
                 iv_field    = `BT-84`
                 iv_text_en  = `The IBAN is not valid. Compare it with the bank details of the seller.`
                 iv_text_de  = `Die IBAN ist nicht gültig. Vergleichen Sie sie mit den Bankdaten des Verkäufers.` ).
  ENDMETHOD.

  METHOD check_correction.
    CONSTANTS lc_corrected_invoice TYPE string VALUE `384`.

    IF is_invoice-type_code <> lc_corrected_invoice
        OR condense( is_invoice-preceding_invoice_no ) <> ``.
      RETURN.
    ENDIF.
    add_message( iv_rule_id  = `BR-DE-26`
                 iv_severity = zif_einv_types=>c_severity-warning
                 iv_field    = `BG-3`
                 iv_text_en  = `This is a corrected invoice, but the original invoice number is missing. Enter it.`
                 iv_text_de  = `Dies ist eine korrigierte Rechnung, aber die Nummer der ursprünglichen Rechnung fehlt. Tragen Sie sie ein.` ).
  ENDMETHOD.

  METHOD check_delivery_date.
    " Section 14 (4) no. 6 UStG
    IF is_invoice-delivery_date IS INITIAL.
      add_message( iv_rule_id = `ZDE-01`
                   iv_field   = `BT-72`
                   iv_text_en = `The delivery or service date is missing. German VAT law requires it, so enter the date.`
                   iv_text_de = `Das Liefer- oder Leistungsdatum fehlt. Es ist nach § 14 UStG Pflicht. Tragen Sie das Datum ein.` ).
    ENDIF.
  ENDMETHOD.

  METHOD check_vat_rates.
    " Section 12 UStG
    LOOP AT is_invoice-lines INTO DATA(ls_line).
      IF ls_line-has_vat_rate = abap_true
          AND ( ls_line-vat_rate = 19 OR ls_line-vat_rate = 7 OR ls_line-vat_rate = 0 ).
        CONTINUE.
      ENDIF.

      DATA(lv_rate) = COND string( WHEN ls_line-has_vat_rate = abap_true
                                   THEN zcl_einv_amounts=>rate_as_text( ls_line-vat_rate )
                                   ELSE `–` ).
      add_message( iv_rule_id = `ZDE-02`
                   iv_field   = `BT-152`
                   iv_text_en = |Line { ls_line-line_no } has a VAT rate of { lv_rate }%. Use 19, 7 or 0, then choose Recalculate.|
                   iv_text_de = |Position { ls_line-line_no } hat den Steuersatz { lv_rate } %. Verwenden Sie 19, 7 oder 0 und wählen Sie "Neu berechnen".| ).
    ENDLOOP.
  ENDMETHOD.

  METHOD check_invoice_number.
    " Section 14 (4) no. 4 UStG
    IF condense( is_invoice-invoice_no ) = ``.
      add_message( iv_rule_id = `ZDE-03`
                   iv_field   = `BT-1`
                   iv_text_en = `The invoice number is missing. Enter the next number in your sequence.`
                   iv_text_de = `Die Rechnungsnummer fehlt. Tragen Sie die nächste fortlaufende Nummer ein.` ).
    ELSEIF is_context-invoice_no_is_taken = abap_true.
      add_message( iv_rule_id = `ZDE-03`
                   iv_field   = `BT-1`
                   iv_text_en = |Invoice number { is_invoice-invoice_no } is already used by this seller. Enter a new number.|
                   iv_text_de = |Die Rechnungsnummer { is_invoice-invoice_no } ist bei diesem Verkäufer schon vergeben. Tragen Sie eine neue Nummer ein.| ).
    ENDIF.
  ENDMETHOD.

  METHOD check_addresses.
    IF is_invoice-seller-country <> `DE` OR is_invoice-buyer-country <> `DE`.
      add_message( iv_rule_id = `ZDE-04`
                   iv_field   = `BT-40`
                   iv_text_en = `Seller and buyer must both be in Germany (DE). This app does not cover foreign trade.`
                   iv_text_de = `Verkäufer und Käufer müssen beide in Deutschland (DE) sein. Auslandsgeschäfte deckt diese App nicht ab.` ).
    ENDIF.

    " Section 14 (4) no. 1 UStG requires a full address
    IF condense( is_invoice-seller-street ) = ``.
      add_message( iv_rule_id = `ZDE-05`
                   iv_field   = `BT-35`
                   iv_text_en = `The seller street is missing. The law requires a full address.`
                   iv_text_de = `Die Straße des Verkäufers fehlt. Das Gesetz verlangt eine vollständige Anschrift.` ).
    ENDIF.
    IF condense( is_invoice-buyer-street ) = ``.
      add_message( iv_rule_id = `ZDE-05`
                   iv_field   = `BT-50`
                   iv_text_en = `The buyer street is missing. The law requires a full address.`
                   iv_text_de = `Die Straße des Käufers fehlt. Das Gesetz verlangt eine vollständige Anschrift.` ).
    ENDIF.
  ENDMETHOD.

  METHOD add_message.
    APPEND VALUE #( rule_id  = iv_rule_id
                    severity = iv_severity
                    field    = iv_field
                    text_en  = iv_text_en
                    text_de  = iv_text_de ) TO mt_messages.
  ENDMETHOD.

  METHOD is_german_vat_id.
    " An empty VAT ID is fine here: rule BR-DE-16 decides whether one is needed.
    DATA(lv_vat_id) = condense( iv_vat_id ).
    IF lv_vat_id IS INITIAL.
      rv_ok = abap_true.
      RETURN.
    ENDIF.
    rv_ok = xsdbool( strlen( lv_vat_id ) = 11
                     AND substring( val = lv_vat_id len = 2 ) = `DE`
                     AND substring( val = lv_vat_id off = 2 ) CO `0123456789` ).
  ENDMETHOD.

ENDCLASS.
