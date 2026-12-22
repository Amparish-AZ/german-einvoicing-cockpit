// Extends the invoice list, so that the overview can open it with a filter on the status.
sap.ui.define(['sap/ui/core/mvc/ControllerExtension', 'erechnung/cockpit/ext/ListFilter'], (ControllerExtension, ListFilter) =>
  ControllerExtension.extend('erechnung.cockpit.ext.ListFilter', {
    override: {
      routing: {
        async onAfterBinding() {
          const statuses = ListFilter.takeStatuses()
          if (!statuses) return
          const list = this.base.getExtensionAPI()
          await list.setFilterValues('status_code', 'EQ', statuses)
          list.refresh()
        }
      }
    }
  })
)
