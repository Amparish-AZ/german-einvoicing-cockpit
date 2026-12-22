"! Starts with a correct invoice, breaks one thing at a time, and looks at the messages.
CLASS ltcl_validator DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.

  PRIVATE SECTION.
    DATA mo_cut TYPE REF TO zcl_einv_validator.   " cut = class under test
    DATA ms_invoice TYPE zif_einv_types=>ty_invoice.

    METHODS setup.

    METHODS valid_invoice_is_ready FOR TESTING.
    METHODS tax_number_is_enough FOR TESTING.
    METHODS missing_buyer_reference FOR TESTING.
    METHODS only_spaces_count_as_empty FOR TESTING.
    METHODS missing_contact_is_one_message FOR TESTING.
    METHODS missing_phone FOR TESTING.
    METHODS invoice_without_lines FOR TESTING.
    METHODS free_item_is_allowed FOR TESTING.
    METHODS price_not_filled FOR TESTING.
    METHODS wrong_line_amount FOR TESTING.
    METHODS wrong_vat_amount FOR TESTING.
    METHODS wrong_gross_total FOR TESTING.
    METHODS wrong_iban_is_a_warning FOR TESTING.
    METHODS correction_without_original FOR TESTING.
    METHODS missing_delivery_date FOR TESTING.
    METHODS vat_rate_16 FOR TESTING.
    METHODS invoice_number_is_taken FOR TESTING.
    METHODS second_check_starts_clean FOR TESTING.

    "! Checks ms_invoice and compares status and rule IDs (separated by spaces)
    METHODS assert_result
      IMPORTING iv_status     TYPE string
                iv_rule_ids   TYPE string
                is_context    TYPE zif_einv_types=>ty_context OPTIONAL.

ENDCLASS.


CLASS ltcl_validator IMPLEMENTATION.

  METHOD setup.
    mo_cut = NEW #( ).
    ms_invoice = VALUE #(
      invoice_no      = `RE-2027-0001`
      type_code       = `380`
      issue_date      = `2027-01-15`
      due_date        = `2027-02-14`
      delivery_date   = `2027-01-12`
      buyer_reference = `PO-4711`
      seller = VALUE #( name = `Muster Maschinen GmbH` street = `Musterstrasse 1` postal_code = `70173`
                        city = `Stuttgart` country = `DE` vat_id = `DE123456789`
                        endpoint_id = `rechnung@muster-maschinen.example` contact_name = `Erika Mustermann`
                        contact_phone = `+49 711 000000` contact_email = `rechnung@muster-maschinen.example`
                        iban = `DE02120300000000202051` )
      buyer = VALUE #( name = `Beispiel Handel AG` street = `Beispielweg 2` postal_code = `20095`
                       city = `Hamburg` country = `DE` endpoint_id = `eingang@beispiel-handel.example` )
      lines = VALUE #( ( line_no = 1 description = `Kugellager 6204`
                         quantity = 10 has_quantity = abap_true
                         unit_price = 100 has_unit_price = abap_true
                         net_amount = 1000 has_net_amount = abap_true
                         vat_rate = 19 has_vat_rate = abap_true ) )
      vat_totals = VALUE #( ( vat_rate = 19 has_vat_rate = abap_true
                              net_amount = 1000 has_net_amount = abap_true
                              vat_amount = 190 has_vat_amount = abap_true ) )
      net_total   = 1000 has_net_total   = abap_true
      vat_total   = 190  has_vat_total   = abap_true
      gross_total = 1190 has_gross_total = abap_true ).
  ENDMETHOD.

  METHOD assert_result.
    DATA lv_rule_ids TYPE string.

    DATA(ls_result) = mo_cut->validate( is_invoice = ms_invoice
                                        is_context = is_context ).
    LOOP AT ls_result-messages INTO DATA(ls_message).
      lv_rule_ids = condense( |{ lv_rule_ids } { ls_message-rule_id }| ).
    ENDLOOP.
    cl_abap_unit_assert=>assert_equals( act = lv_rule_ids exp = iv_rule_ids ).
    cl_abap_unit_assert=>assert_equals( act = ls_result-status exp = iv_status ).
  ENDMETHOD.

  METHOD valid_invoice_is_ready.
    assert_result( iv_status = `READY` iv_rule_ids = `` ).
  ENDMETHOD.

  METHOD tax_number_is_enough.
    CLEAR ms_invoice-seller-vat_id.
    assert_result( iv_status = `ERROR` iv_rule_ids = `BR-DE-16` ).

    ms_invoice-seller-tax_number = `99/123/45678`.
    assert_result( iv_status = `READY` iv_rule_ids = `` ).
  ENDMETHOD.

  METHOD missing_buyer_reference.
    CLEAR ms_invoice-buyer_reference.
    assert_result( iv_status = `ERROR` iv_rule_ids = `BR-DE-15` ).
  ENDMETHOD.

  METHOD only_spaces_count_as_empty.
    ms_invoice-buyer-city = `   `.
    assert_result( iv_status = `ERROR` iv_rule_ids = `BR-DE-8` ).
  ENDMETHOD.

  METHOD missing_contact_is_one_message.
    CLEAR: ms_invoice-seller-contact_name, ms_invoice-seller-contact_phone, ms_invoice-seller-contact_email.
    assert_result( iv_status = `ERROR` iv_rule_ids = `BR-DE-2` ).
  ENDMETHOD.

  METHOD missing_phone.
    CLEAR ms_invoice-seller-contact_phone.
    assert_result( iv_status = `ERROR` iv_rule_ids = `BR-DE-6` ).
  ENDMETHOD.

  METHOD invoice_without_lines.
    CLEAR: ms_invoice-lines, ms_invoice-vat_totals.
    CLEAR: ms_invoice-net_total, ms_invoice-vat_total, ms_invoice-gross_total.
    assert_result( iv_status = `ERROR` iv_rule_ids = `BR-16` ).
  ENDMETHOD.

  METHOD free_item_is_allowed.
    " Price 0 is filled, so this line is fine.
    APPEND VALUE #( line_no = 2 description = `Muster` quantity = 1 has_quantity = abap_true
                    has_unit_price = abap_true has_net_amount = abap_true
                    vat_rate = 19 has_vat_rate = abap_true ) TO ms_invoice-lines.
    assert_result( iv_status = `READY` iv_rule_ids = `` ).
  ENDMETHOD.

  METHOD price_not_filled.
    APPEND VALUE #( line_no = 2 description = `Muster` quantity = 1 has_quantity = abap_true
                    has_net_amount = abap_true
                    vat_rate = 19 has_vat_rate = abap_true ) TO ms_invoice-lines.
    assert_result( iv_status = `ERROR` iv_rule_ids = `BR-26` ).
  ENDMETHOD.

  METHOD wrong_line_amount.
    ms_invoice-lines[ 1 ]-quantity = 9.
    assert_result( iv_status = `ERROR` iv_rule_ids = `PEPPOL-EN16931-R120` ).
  ENDMETHOD.

  METHOD wrong_vat_amount.
    ms_invoice-vat_totals[ 1 ]-vat_amount = 160.
    assert_result( iv_status = `ERROR` iv_rule_ids = `BR-CO-17 BR-CO-14` ).
  ENDMETHOD.

  METHOD wrong_gross_total.
    ms_invoice-gross_total = '1190.01'.
    assert_result( iv_status = `ERROR` iv_rule_ids = `BR-CO-15` ).
  ENDMETHOD.

  METHOD wrong_iban_is_a_warning.
    ms_invoice-seller-iban = `DE02120300000000202052`.
    assert_result( iv_status = `READY` iv_rule_ids = `BR-DE-19` ).
  ENDMETHOD.

  METHOD correction_without_original.
    ms_invoice-type_code = `384`.
    assert_result( iv_status = `READY` iv_rule_ids = `BR-DE-26` ).
  ENDMETHOD.

  METHOD missing_delivery_date.
    CLEAR ms_invoice-delivery_date.
    assert_result( iv_status = `ERROR` iv_rule_ids = `ZDE-01` ).
  ENDMETHOD.

  METHOD vat_rate_16.
    ms_invoice-lines[ 1 ]-vat_rate = 16.
    ms_invoice-vat_totals[ 1 ]-vat_rate = 16.
    ms_invoice-vat_totals[ 1 ]-vat_amount = 160.
    ms_invoice-vat_total = 160.
    ms_invoice-gross_total = 1160.
    assert_result( iv_status = `ERROR` iv_rule_ids = `ZDE-02` ).
  ENDMETHOD.

  METHOD invoice_number_is_taken.
    assert_result( iv_status   = `ERROR`
                   iv_rule_ids = `ZDE-03`
                   is_context  = VALUE #( invoice_no_is_taken = abap_true ) ).
  ENDMETHOD.

  METHOD second_check_starts_clean.
    CLEAR ms_invoice-delivery_date.
    assert_result( iv_status = `ERROR` iv_rule_ids = `ZDE-01` ).
    assert_result( iv_status = `ERROR` iv_rule_ids = `ZDE-01` ).
  ENDMETHOD.

ENDCLASS.
