"! Checks an IBAN with the ISO 7064 "mod 97" method.
CLASS zcl_einv_iban DEFINITION PUBLIC FINAL CREATE PUBLIC.

  PUBLIC SECTION.
    CLASS-METHODS is_valid
      IMPORTING iv_iban         TYPE string
      RETURNING VALUE(rv_valid) TYPE abap_bool.

ENDCLASS.


CLASS zcl_einv_iban IMPLEMENTATION.

  METHOD is_valid.
    CONSTANTS lc_digits  TYPE string VALUE `0123456789`.
    CONSTANTS lc_letters TYPE string VALUE `ABCDEFGHIJKLMNOPQRSTUVWXYZ`.

    DATA(lv_iban) = to_upper( condense( val = iv_iban to = `` ) ).
    DATA(lv_length) = strlen( lv_iban ).

    IF lv_length < 15 OR lv_length > 34.
      RETURN.
    ENDIF.
    IF substring( val = lv_iban len = 2 ) = `DE` AND lv_length <> 22.
      RETURN.
    ENDIF.
    IF substring( val = lv_iban len = 2 ) CN lc_letters
        OR substring( val = lv_iban off = 2 len = 2 ) CN lc_digits.
      RETURN.
    ENDIF.

    " Move the first four characters to the end, then read the text as one long number.
    " Letters count as two digits: A = 10, B = 11 and so on.
    DATA(lv_moved) = substring( val = lv_iban off = 4 ) && substring( val = lv_iban len = 4 ).
    DATA(lv_remainder) = 0.
    DATA(lv_offset) = 0.
    WHILE lv_offset < lv_length.
      DATA(lv_char) = substring( val = lv_moved off = lv_offset len = 1 ).
      DATA(lv_value) = find( val = lc_digits sub = lv_char ).
      IF lv_value >= 0.
        lv_remainder = ( lv_remainder * 10 + lv_value ) MOD 97.
      ELSE.
        lv_value = find( val = lc_letters sub = lv_char ).
        IF lv_value < 0.
          RETURN.
        ENDIF.
        lv_remainder = ( lv_remainder * 100 + lv_value + 10 ) MOD 97.
      ENDIF.
      lv_offset = lv_offset + 1.
    ENDWHILE.

    rv_valid = xsdbool( lv_remainder = 1 ).
  ENDMETHOD.

ENDCLASS.
