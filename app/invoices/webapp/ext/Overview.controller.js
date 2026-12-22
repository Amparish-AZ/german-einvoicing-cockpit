// The overview page: figures, charts, and the invoices that need work.
// The service calculates the figures (see StatusFigures and AreaFigures). This file only arranges them for the screen.
sap.ui.define([
  'sap/fe/core/PageController', 'sap/ui/model/json/JSONModel', 'sap/ui/model/Filter', 'sap/ui/model/Sorter', 'sap/m/MessageToast',
  'sap/m/MessageBox', 'erechnung/cockpit/ext/ListFilter'
], (PageController, JSONModel, Filter, Sorter, MessageToast, MessageBox, ListFilter) => {
  const STATUSES = [['NEW', 'Neutral'], ['ERROR', 'Error'], ['READY', 'Good'], ['EXPORTED', 'Neutral']]
  const MAX_INVOICES = 500 // the limit of a workspace

  return PageController.extend('erechnung.cockpit.ext.Overview', {
    onInit(...args) {
      PageController.prototype.onInit.apply(this, args)
      this.getView().setModel(new JSONModel({ busy: true, canCheck: false, status: {}, statuses: [], areas: [], mistakes: [] }), 'overview')
      this.refresh()
      // Invoices may have changed since the last visit.
      this.getAppComponent().getRouter().getRoute('Overview').attachPatternMatched(() => this.refresh())
    },

    async text(key, args) {
      const texts = await this.getAppComponent().getModel('i18n').getResourceBundle()
      return texts.getText(key, args)
    },

    /** Reads a list from the service. */
    async readList(path, parameters, filters, sorters) {
      const list = this.getAppComponent().getModel().bindList(path, undefined, sorters, filters, { $$groupId: '$auto.overview', ...parameters })
      return (await list.requestContexts(0, MAX_INVOICES)).map(context => context.getObject())
    },

    async refresh() {
      const overview = this.getView().getModel('overview')
      const me = this.getAppComponent().getModel().bindContext('/Me')
      try {
        const [{ readOnly }, statuses, names, areas, areaNames, wrong] = await Promise.all([
          me.requestObject(),
          this.readList('/StatusFigures'),
          this.readList('/Statuses'),
          this.readList('/AreaFigures', {}, [], [new Sorter('invoices', true)]),
          this.readList('/Areas'),
          this.readList('/Invoices', {
            $select: 'ID,invoiceNo,buyer_name,grossTotal',
            $expand: { messages: { $select: 'text,severity', $orderby: 'position', $expand: { fieldInfo: { $select: 'area_code' } } } }
          }, [new Filter('status_code', 'EQ', 'ERROR'), new Filter('IsActiveEntity', 'EQ', true)], [new Sorter('invoiceNo')])
        ])
        const total = statuses.reduce((sum, row) => sum + Number(row.grossTotal), 0)
        const hints = await Promise.all(STATUSES.map(([code]) => this.text(`overviewHint${code}`)))
        const rows = STATUSES.map(([code, color], index) => {
          const { invoices = 0, grossTotal = 0 } = statuses.find(row => row.status === code) ?? {}
          return {
            code, color, invoices, grossTotal, hint: hints[index],
            name: names.find(row => row.code === code).name,
            share: total ? Math.round(Number(grossTotal) / total * 100) : 0
          }
        })
        this.wrongInvoices = wrong
        overview.setData({
          canCheck: !readOnly,
          statuses: rows,
          status: Object.fromEntries(rows.map(row => [row.code, row])),
          areas: areas.map(row => ({ ...row, name: areaNames.find(({ code }) => code === row.area)?.name }))
        }, true)
        await this.listMistakes()
      } catch (error) {
        MessageBox.error(error.message)
      } finally {
        overview.setProperty('/busy', false)
      }
    },

    /** Fills the table at the bottom, for one area or for all of them. */
    async listMistakes(area) {
      const isWanted = ({ severity, fieldInfo }) => severity === 'E' && (!area || fieldInfo?.area_code === area.area)
      const overview = this.getView().getModel('overview')
      overview.setProperty('/mistakes', this.wrongInvoices.flatMap(({ messages, ...invoice }) => {
        const message = messages.find(isWanted)
        return message ? [{ ...invoice, text: message.text }] : []
      }))
      overview.setProperty('/filterText', area ? await this.text('overviewFixArea', [area.name]) : await this.text('overviewFixAll'))
    },

    /** A click on a bar shows only the invoices with a mistake in this area. A second click shows all again. */
    showArea(event) {
      const selected = event.getParameter('selected')
      const bar = event.getParameter('bar')
      for (const other of event.getSource().getBars()) if (other !== bar) other.setSelected(false)
      this.listMistakes(selected ? bar.getBindingContext('overview').getObject() : undefined)
    },

    async checkAll() {
      const overview = this.getView().getModel('overview')
      overview.setProperty('/busy', true)
      try {
        const action = this.getAppComponent().getModel().bindContext('/checkAllNew(...)')
        await action.invoke()
        MessageToast.show(await this.text('overviewChecked', [action.getBoundContext().getObject().value]))
        await this.refresh()
      } catch (error) {
        MessageBox.error(error.message)
        overview.setProperty('/busy', false)
      }
    },

    openStatus(event) {
      ListFilter.showStatus(event.getSource().getBindingContext('overview').getProperty('code'))
      this.getExtensionAPI().routing.navigateToRoute('InvoicesList')
    },

    openAll() {
      ListFilter.showAll()
      this.getExtensionAPI().routing.navigateToRoute('InvoicesList')
    },

    openInvoice(event) {
      const ID = event.getSource().getBindingContext('overview').getProperty('ID')
      this.getExtensionAPI().routing.navigateToRoute('InvoicesDetails', { key: `ID=${ID},IsActiveEntity=true` })
    }
  })
})
