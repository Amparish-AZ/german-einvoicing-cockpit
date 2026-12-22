"! Rules about lines, VAT groups and totals.
CLASS zcl_einv_rules_amounts DEFINITION PUBLIC FINAL CREATE PUBLIC.

  PUBLIC SECTION.
    INTERFACES zif_einv_rule.

  PRIVATE SECTION.
    CONSTANTS c_fix_en TYPE string VALUE `Choose Recalculate, or correct the lines.`.
    CONSTANTS c_fix_de TYPE string VALUE `Wählen Sie "Neu berechnen" oder korrigieren Sie die Positionen.`.

    METHODS check_line_fields
      IMPORTING it_lines           TYPE zif_einv_types=>ty_lines
      RETURNING VALUE(rt_messages) TYPE zif_einv_types=>ty_messages.

    METHODS check_line_amounts
      IMPORTING it_lines           TYPE zif_einv_types=>ty_lines
      RETURNING VALUE(rt_messages) TYPE zif_einv_types=>ty_messages.

    METHODS check_net_total
      IMPORTING is_invoice         TYPE zif_einv_types=>ty_invoice
      RETURNING VALUE(rt_messages) TYPE zif_einv_types=>ty_messages.

    METHODS check_vat_groups
      IMPORTING is_invoice         TYPE zif_einv_types=>ty_invoice
      RETURNING VALUE(rt_messages) TYPE zif_einv_types=>ty_messages.

    METHODS check_vat_and_gross_total
      IMPORTING is_invoice         TYPE zif_einv_types=>ty_invoice
      RETURNING VALUE(rt_messages) TYPE zif_einv_types=>ty_messages.

    METHODS error
      IMPORTING iv_rule_id        TYPE string
                iv_field          TYPE string
                iv_text_en        TYPE string
                iv_text_de        TYPE string
      RETURNING VALUE(rs_message) TYPE zif_einv_types=>ty_message.

    "! Shows an amount in a message, or a dash if it is not filled
    METHODS show
      IMPORTING iv_amount      TYPE zif_einv_types=>ty_amount
                iv_is_filled   TYPE abap_bool DEFAULT abap_true
      RETURNING VALUE(rv_text) TYPE string.

ENDCLASS.


CLASS zcl_einv_rules_amounts IMPLEMENTATION.

  METHOD zif_einv_rule~check.
    IF is_invoice-lines IS INITIAL.
      APPEND error( iv_rule_id = `BR-16`
                    iv_field   = `BG-25`
                    iv_text_en = `The invoice has no lines. Add at least one line.`
                    iv_text_de = `Die Rechnung hat keine Positionen. Fügen Sie mindestens eine Position hinzu.`
                  ) TO rt_messages.
    ENDIF.

    APPEND LINES OF check_line_fields( is_invoice-lines ) TO rt_messages.
    APPEND LINES OF check_line_amounts( is_invoice-lines ) TO rt_messages.
    APPEND LINES OF check_net_total( is_invoice ) TO rt_messages.
    APPEND LINES OF check_vat_groups( is_invoice ) TO rt_messages.
    APPEND LINES OF check_vat_and_gross_total( is_invoice ) TO rt_messages.
  ENDMETHOD.

  METHOD check_line_fields.
    LOOP AT it_lines INTO DATA(ls_line).
      DATA(lv_no) = |{ ls_line-line_no }|.

      IF ls_line-has_quantity = abap_false.
        APPEND error( iv_rule_id = `BR-22`
                      iv_field   = `BT-129`
                      iv_text_en = |Line { lv_no } has no quantity. Enter the quantity.|
                      iv_text_de = |Position { lv_no } hat keine Menge. Tragen Sie die Menge ein.|
                    ) TO rt_messages.
      ENDIF.

      IF condense( ls_line-description ) = ``.
        APPEND error( iv_rule_id = `BR-25`
                      iv_field   = `BT-153`
                      iv_text_en = |Line { lv_no } has no description. Enter the usual trade name of the goods or service.|
                      iv_text_de = |Position { lv_no } hat keine Bezeichnung. Tragen Sie die handelsübliche Bezeichnung ein.|
                    ) TO rt_messages.
      ENDIF.

      IF ls_line-has_unit_price = abap_false.
        APPEND error( iv_rule_id = `BR-26`
                      iv_field   = `BT-146`
                      iv_text_en = |Line { lv_no } has no unit price. Enter the net price per unit.|
                      iv_text_de = |Position { lv_no } hat keinen Einzelpreis. Tragen Sie den Nettopreis pro Einheit ein.|
                    ) TO rt_messages.
      ELSEIF ls_line-unit_price < 0.
        APPEND error( iv_rule_id = `BR-27`
                      iv_field   = `BT-146`
                      iv_text_en = |The unit price in line { lv_no } is negative. Use a negative quantity instead.|
                      iv_text_de = |Der Einzelpreis in Position { lv_no } ist negativ. Verwenden Sie stattdessen eine negative Menge.|
                    ) TO rt_messages.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD check_line_amounts.
    LOOP AT it_lines INTO DATA(ls_line).
      DATA(lv_expected) = zcl_einv_amounts=>line_amount( ls_line ).
      IF ls_line-has_net_amount = abap_true AND ls_line-net_amount = lv_expected.
        CONTINUE.
      ENDIF.

      DATA(lv_stated) = show( iv_amount    = ls_line-net_amount
                              iv_is_filled = ls_line-has_net_amount ).
      APPEND error(
        iv_rule_id = `PEPPOL-EN16931-R120`
        iv_field   = `BT-131`
        iv_text_en = |The net amount of line { ls_line-line_no } is { lv_stated }, but quantity x price is { show( lv_expected ) }. { c_fix_en }|
        iv_text_de = |Der Nettobetrag von Position { ls_line-line_no } ist { lv_stated }, Menge x Preis ergibt aber { show( lv_expected ) }. { c_fix_de }|
      ) TO rt_messages.
    ENDLOOP.
  ENDMETHOD.

  METHOD check_net_total.
    DATA lv_expected TYPE zif_einv_types=>ty_amount.

    LOOP AT is_invoice-lines INTO DATA(ls_line).
      lv_expected = lv_expected + ls_line-net_amount.
    ENDLOOP.
    IF is_invoice-has_net_total = abap_true AND is_invoice-net_total = lv_expected.
      RETURN.
    ENDIF.

    DATA(lv_stated) = show( iv_amount    = is_invoice-net_total
                            iv_is_filled = is_invoice-has_net_total ).
    APPEND error(
      iv_rule_id = `BR-CO-10`
      iv_field   = `BT-106`
      iv_text_en = |The net total is { lv_stated }, but the lines add up to { show( lv_expected ) }. { c_fix_en }|
      iv_text_de = |Die Nettosumme ist { lv_stated }, die Positionen ergeben aber { show( lv_expected ) }. { c_fix_de }|
    ) TO rt_messages.
  ENDMETHOD.

  METHOD check_vat_groups.
    DATA lt_stated TYPE zcl_einv_amounts=>ty_nets_by_rate.
    DATA lv_rate_is_missing TYPE abap_bool.

    LOOP AT is_invoice-vat_totals INTO DATA(ls_vat).
      APPEND VALUE #( vat_rate   = ls_vat-vat_rate
                      net_amount = ls_vat-net_amount ) TO lt_stated.
      IF ls_vat-has_vat_rate = abap_false.
        lv_rate_is_missing = abap_true.
      ENDIF.
    ENDLOOP.

    IF lv_rate_is_missing = abap_true.
      APPEND error( iv_rule_id = `BR-DE-14`
                    iv_field   = `BT-119`
                    iv_text_en = |A VAT group has no VAT rate. { c_fix_en }|
                    iv_text_de = |Eine Steuergruppe hat keinen Steuersatz. { c_fix_de }|
                  ) TO rt_messages.
    ENDIF.

    DATA(lt_expected) = zcl_einv_amounts=>net_by_rate( is_invoice-lines ).
    SORT lt_stated BY vat_rate net_amount.
    SORT lt_expected BY vat_rate net_amount.
    IF lt_stated <> lt_expected.
      APPEND error( iv_rule_id = `BR-S-08`
                    iv_field   = `BT-116`
                    iv_text_en = |The net amounts per VAT rate do not match the lines. { c_fix_en }|
                    iv_text_de = |Die Nettobeträge je Steuersatz passen nicht zu den Positionen. { c_fix_de }|
                  ) TO rt_messages.
    ENDIF.

    LOOP AT is_invoice-vat_totals INTO ls_vat
         WHERE has_vat_rate = abap_true AND has_net_amount = abap_true.
      DATA(lv_expected) = zcl_einv_amounts=>vat_amount( iv_net_amount = ls_vat-net_amount
                                                        iv_vat_rate   = ls_vat-vat_rate ).
      IF ls_vat-has_vat_amount = abap_true AND ls_vat-vat_amount = lv_expected.
        CONTINUE.
      ENDIF.

      DATA(lv_rate) = zcl_einv_amounts=>rate_as_text( ls_vat-vat_rate ).
      DATA(lv_stated) = show( iv_amount    = ls_vat-vat_amount
                              iv_is_filled = ls_vat-has_vat_amount ).
      APPEND error(
        iv_rule_id = `BR-CO-17`
        iv_field   = `BT-117`
        iv_text_en = |The VAT at { lv_rate }% is { lv_stated }, but it should be { show( lv_expected ) }. { c_fix_en }|
        iv_text_de = |Die Umsatzsteuer zu { lv_rate } % ist { lv_stated }, richtig ist { show( lv_expected ) }. { c_fix_de }|
      ) TO rt_messages.
    ENDLOOP.
  ENDMETHOD.

  METHOD check_vat_and_gross_total.
    DATA lv_vat_sum TYPE zif_einv_types=>ty_amount.
    DATA lv_gross TYPE zif_einv_types=>ty_amount.

    LOOP AT is_invoice-vat_totals INTO DATA(ls_vat).
      lv_vat_sum = lv_vat_sum + ls_vat-vat_amount.
    ENDLOOP.

    IF is_invoice-has_vat_total = abap_false OR is_invoice-vat_total <> lv_vat_sum.
      DATA(lv_vat_stated) = show( iv_amount    = is_invoice-vat_total
                                  iv_is_filled = is_invoice-has_vat_total ).
      APPEND error(
        iv_rule_id = `BR-CO-14`
        iv_field   = `BT-110`
        iv_text_en = |The VAT total is { lv_vat_stated }, but the VAT groups add up to { show( lv_vat_sum ) }. { c_fix_en }|
        iv_text_de = |Die Umsatzsteuer gesamt ist { lv_vat_stated }, die Steuergruppen ergeben aber { show( lv_vat_sum ) }. { c_fix_de }|
      ) TO rt_messages.
    ENDIF.

    lv_gross = is_invoice-net_total + is_invoice-vat_total.
    IF is_invoice-has_gross_total = abap_false OR is_invoice-gross_total <> lv_gross.
      DATA(lv_gross_stated) = show( iv_amount    = is_invoice-gross_total
                                    iv_is_filled = is_invoice-has_gross_total ).
      APPEND error(
        iv_rule_id = `BR-CO-15`
        iv_field   = `BT-112`
        iv_text_en = |The gross total is { lv_gross_stated }, but net plus VAT is { show( lv_gross ) }. { c_fix_en }|
        iv_text_de = |Die Bruttosumme ist { lv_gross_stated }, netto plus Umsatzsteuer ergibt aber { show( lv_gross ) }. { c_fix_de }|
      ) TO rt_messages.
    ENDIF.
  ENDMETHOD.

  METHOD error.
    rs_message = VALUE #( rule_id  = iv_rule_id
                          severity = zif_einv_types=>c_severity-error
                          field    = iv_field
                          text_en  = iv_text_en
                          text_de  = iv_text_de ).
  ENDMETHOD.

  METHOD show.
    rv_text = COND #( WHEN iv_is_filled = abap_true THEN |{ iv_amount }| ELSE `–` ).
  ENDMETHOD.

ENDCLASS.
