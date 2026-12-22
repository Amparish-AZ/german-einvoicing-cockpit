"! All money maths. Type P calculates with exact decimals, so there are no floating point errors.
CLASS zcl_einv_amounts DEFINITION PUBLIC FINAL CREATE PUBLIC.

  PUBLIC SECTION.
    TYPES:
      BEGIN OF ty_net_by_rate,
        vat_rate   TYPE zif_einv_types=>ty_vat_rate,
        net_amount TYPE zif_einv_types=>ty_amount,
      END OF ty_net_by_rate,
      ty_nets_by_rate TYPE STANDARD TABLE OF ty_net_by_rate WITH EMPTY KEY.

    "! Quantity x unit price, rounded to cents
    CLASS-METHODS line_amount
      IMPORTING is_line          TYPE zif_einv_types=>ty_line
      RETURNING VALUE(rv_amount) TYPE zif_einv_types=>ty_amount.

    "! VAT on a net amount, rounded to cents
    CLASS-METHODS vat_amount
      IMPORTING iv_net_amount    TYPE zif_einv_types=>ty_amount
                iv_vat_rate      TYPE zif_einv_types=>ty_vat_rate
      RETURNING VALUE(rv_amount) TYPE zif_einv_types=>ty_amount.

    "! Adds up the lines for each VAT rate
    CLASS-METHODS net_by_rate
      IMPORTING it_lines       TYPE zif_einv_types=>ty_lines
      RETURNING VALUE(rt_nets) TYPE ty_nets_by_rate.

    "! Shows a VAT rate without unneeded zeros: 19.00 becomes 19
    CLASS-METHODS rate_as_text
      IMPORTING iv_vat_rate    TYPE zif_einv_types=>ty_vat_rate
      RETURNING VALUE(rv_text) TYPE string.

ENDCLASS.


CLASS zcl_einv_amounts IMPLEMENTATION.

  METHOD line_amount.
    " Assigning to a type with two decimals rounds half up.
    rv_amount = is_line-quantity * is_line-unit_price.
  ENDMETHOD.

  METHOD vat_amount.
    rv_amount = iv_net_amount * iv_vat_rate / 100.
  ENDMETHOD.

  METHOD net_by_rate.
    LOOP AT it_lines INTO DATA(ls_line).
      READ TABLE rt_nets ASSIGNING FIELD-SYMBOL(<ls_net>) WITH KEY vat_rate = ls_line-vat_rate.
      IF sy-subrc <> 0.
        APPEND VALUE #( vat_rate = ls_line-vat_rate ) TO rt_nets ASSIGNING <ls_net>.
      ENDIF.
      <ls_net>-net_amount = <ls_net>-net_amount + ls_line-net_amount.
    ENDLOOP.
  ENDMETHOD.

  METHOD rate_as_text.
    rv_text = |{ iv_vat_rate }|.
    WHILE substring( val = rv_text off = strlen( rv_text ) - 1 ) = `0`.
      rv_text = substring( val = rv_text len = strlen( rv_text ) - 1 ).
    ENDWHILE.
    IF substring( val = rv_text off = strlen( rv_text ) - 1 ) = `.`.
      rv_text = substring( val = rv_text len = strlen( rv_text ) - 1 ).
    ENDIF.
  ENDMETHOD.

ENDCLASS.
