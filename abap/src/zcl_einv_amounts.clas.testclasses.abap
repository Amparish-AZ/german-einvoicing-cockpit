CLASS ltcl_amounts DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS line_is_rounded_half_up FOR TESTING.
    METHODS vat_is_exact FOR TESTING.
    METHODS lines_are_grouped_by_rate FOR TESTING.
    METHODS rate_has_no_extra_zeros FOR TESTING.
ENDCLASS.


CLASS ltcl_amounts IMPLEMENTATION.

  METHOD line_is_rounded_half_up.
    cl_abap_unit_assert=>assert_equals(
      act = zcl_einv_amounts=>line_amount( VALUE #( quantity = 1 unit_price = '1.0050' ) )
      exp = CONV zif_einv_types=>ty_amount( '1.01' ) ).
    cl_abap_unit_assert=>assert_equals(
      act = zcl_einv_amounts=>line_amount( VALUE #( quantity = '-1.000' unit_price = '1.0050' ) )
      exp = CONV zif_einv_types=>ty_amount( '-1.01' ) ).
  ENDMETHOD.

  METHOD vat_is_exact.
    " Three lines of 0.33 give 0.99, and 19% of that is 0.1881.
    cl_abap_unit_assert=>assert_equals(
      act = zcl_einv_amounts=>vat_amount( iv_net_amount = CONV #( '0.99' ) iv_vat_rate = CONV #( '19.00' ) )
      exp = CONV zif_einv_types=>ty_amount( '0.19' ) ).
    " 7% of 1.50 is exactly 0.105
    cl_abap_unit_assert=>assert_equals(
      act = zcl_einv_amounts=>vat_amount( iv_net_amount = CONV #( '1.50' ) iv_vat_rate = CONV #( '7.00' ) )
      exp = CONV zif_einv_types=>ty_amount( '0.11' ) ).
  ENDMETHOD.

  METHOD lines_are_grouped_by_rate.
    DATA(lt_nets) = zcl_einv_amounts=>net_by_rate( VALUE #(
      ( vat_rate = '19.00' net_amount = '0.10' )
      ( vat_rate = '7.00' net_amount = '5.00' )
      ( vat_rate = '19.00' net_amount = '0.20' ) ) ).

    cl_abap_unit_assert=>assert_equals( act = lines( lt_nets ) exp = 2 ).
    cl_abap_unit_assert=>assert_equals( act = lt_nets[ 1 ]-net_amount
                                        exp = CONV zif_einv_types=>ty_amount( '0.30' ) ).
  ENDMETHOD.

  METHOD rate_has_no_extra_zeros.
    cl_abap_unit_assert=>assert_equals( act = zcl_einv_amounts=>rate_as_text( CONV #( '19.00' ) ) exp = `19` ).
    cl_abap_unit_assert=>assert_equals( act = zcl_einv_amounts=>rate_as_text( CONV #( '10.00' ) ) exp = `10` ).
    cl_abap_unit_assert=>assert_equals( act = zcl_einv_amounts=>rate_as_text( CONV #( '5.50' ) ) exp = `5.5` ).
    cl_abap_unit_assert=>assert_equals( act = zcl_einv_amounts=>rate_as_text( CONV #( '0.00' ) ) exp = `0` ).
  ENDMETHOD.

ENDCLASS.
