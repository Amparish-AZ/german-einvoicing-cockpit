"! One group of rules. A new group only has to implement this interface.
INTERFACE zif_einv_rule PUBLIC.

  "! @parameter is_invoice  | The invoice to check
  "! @parameter is_context  | Facts from outside the invoice
  "! @parameter rt_messages | Empty if everything is fine
  METHODS check
    IMPORTING is_invoice         TYPE zif_einv_types=>ty_invoice
              is_context         TYPE zif_einv_types=>ty_context OPTIONAL
    RETURNING VALUE(rt_messages) TYPE zif_einv_types=>ty_messages.

ENDINTERFACE.
