"! Test helper only: lets the JavaScript test call the ABAP rules with JSON.
CLASS zcl_einv_json_adapter DEFINITION PUBLIC FINAL CREATE PUBLIC.

  PUBLIC SECTION.
    CLASS-METHODS validate
      IMPORTING iv_invoice       TYPE string
                iv_no_is_taken   TYPE abap_bool DEFAULT abap_false
      RETURNING VALUE(rv_result) TYPE string.

ENDCLASS.


CLASS zcl_einv_json_adapter IMPLEMENTATION.

  METHOD validate.
    DATA ls_invoice TYPE zif_einv_types=>ty_invoice.

    /ui2/cl_json=>deserialize( EXPORTING json        = iv_invoice
                                         pretty_name = /ui2/cl_json=>pretty_mode-camel_case
                               CHANGING  data        = ls_invoice ).

    DATA(ls_result) = NEW zcl_einv_validator( )->validate(
      is_invoice = ls_invoice
      is_context = VALUE #( invoice_no_is_taken = iv_no_is_taken ) ).

    rv_result = /ui2/cl_json=>serialize( data        = ls_result
                                         pretty_name = /ui2/cl_json=>pretty_mode-camel_case ).
  ENDMETHOD.

ENDCLASS.
