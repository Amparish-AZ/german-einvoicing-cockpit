CLASS ltcl_iban DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS valid_iban FOR TESTING.
    METHODS invalid_iban FOR TESTING.
ENDCLASS.


CLASS ltcl_iban IMPLEMENTATION.

  METHOD valid_iban.
    cl_abap_unit_assert=>assert_true( zcl_einv_iban=>is_valid( `DE02120300000000202051` ) ).
    cl_abap_unit_assert=>assert_true( zcl_einv_iban=>is_valid( `de02 1203 0000 0000 2020 51` ) ).
    " An IBAN from the UK contains letters after the country code.
    cl_abap_unit_assert=>assert_true( zcl_einv_iban=>is_valid( `GB82WEST12345698765432` ) ).
  ENDMETHOD.

  METHOD invalid_iban.
    cl_abap_unit_assert=>assert_false( zcl_einv_iban=>is_valid( `DE02120300000000202052` ) ).
    cl_abap_unit_assert=>assert_false( zcl_einv_iban=>is_valid( `DE0212030000000020205` ) ).
    cl_abap_unit_assert=>assert_false( zcl_einv_iban=>is_valid( `DE0212030000000020205!` ) ).
    cl_abap_unit_assert=>assert_false( zcl_einv_iban=>is_valid( `` ) ).
  ENDMETHOD.

ENDCLASS.
