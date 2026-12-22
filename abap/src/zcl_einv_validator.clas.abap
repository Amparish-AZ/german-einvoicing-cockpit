"! Runs all rules on one invoice and decides whether it is ready for export.
CLASS zcl_einv_validator DEFINITION PUBLIC FINAL CREATE PUBLIC.

  PUBLIC SECTION.
    METHODS constructor.

    METHODS validate
      IMPORTING is_invoice       TYPE zif_einv_types=>ty_invoice
                is_context       TYPE zif_einv_types=>ty_context OPTIONAL
      RETURNING VALUE(rs_result) TYPE zif_einv_types=>ty_result.

  PRIVATE SECTION.
    DATA mt_rules TYPE STANDARD TABLE OF REF TO zif_einv_rule WITH EMPTY KEY.

ENDCLASS.


CLASS zcl_einv_validator IMPLEMENTATION.

  METHOD constructor.
    APPEND NEW zcl_einv_rules_required( ) TO mt_rules.
    APPEND NEW zcl_einv_rules_amounts( ) TO mt_rules.
    APPEND NEW zcl_einv_rules_plausible( ) TO mt_rules.
  ENDMETHOD.

  METHOD validate.
    LOOP AT mt_rules INTO DATA(lo_rule).
      APPEND LINES OF lo_rule->check( is_invoice = is_invoice
                                      is_context = is_context ) TO rs_result-messages.
    ENDLOOP.

    " Warnings do not block the export, errors do.
    rs_result-status = zif_einv_types=>c_status-ready.
    LOOP AT rs_result-messages TRANSPORTING NO FIELDS
         WHERE severity = zif_einv_types=>c_severity-error.
      rs_result-status = zif_einv_types=>c_status-error.
      EXIT.
    ENDLOOP.
  ENDMETHOD.

ENDCLASS.
