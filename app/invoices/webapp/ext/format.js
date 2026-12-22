// Turns numbers into text for the overview.
sap.ui.define(['sap/ui/core/format/NumberFormat', 'sap/base/strings/formatMessage'], (NumberFormat, formatMessage) => ({
  euro: value => NumberFormat.getCurrencyInstance({ currencyCode: true }).format(Number(value ?? 0), 'EUR'),
  percent: value => `${NumberFormat.getIntegerInstance().format(value ?? 0)} %`,
  fill: (text, value) => formatMessage(text ?? '', value ?? 0)
}))
