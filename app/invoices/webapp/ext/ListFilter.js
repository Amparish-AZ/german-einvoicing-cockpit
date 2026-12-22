// Remembers which status the invoice list should show when it opens next. An empty list means every status.
sap.ui.define([], () => {
  let wanted
  return {
    showStatus(status) { wanted = [status] },
    showAll() { wanted = [] },
    takeStatuses() {
      const statuses = wanted
      wanted = undefined
      return statuses
    }
  }
})
