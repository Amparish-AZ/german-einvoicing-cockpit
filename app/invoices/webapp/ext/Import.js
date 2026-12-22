// The "Import XRechnung" button. Fiori elements has no file upload for actions, so this is own screen code.
sap.ui.define(['sap/m/MessageBox', 'sap/base/i18n/Localization'], (MessageBox, Localization) => {
  const MAX_SIZE = 1.5 * 1024 * 1024

  async function importXRechnung(xml) {
    const response = await fetch('/odata/v4/cockpit/importXRechnung', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept-Language': Localization.getLanguage() },
      body: JSON.stringify({ xml })
    })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error?.message)
    return result
  }

  return {
    /** Fiori elements calls this function. "this" gives access to the page. */
    chooseFile() {
      const picker = document.createElement('input')
      picker.type = 'file'
      picker.accept = '.xml'
      picker.addEventListener('change', async () => {
        const [file] = picker.files
        const texts = await this.getModel('i18n').getResourceBundle()
        if (file.size > MAX_SIZE) return MessageBox.error(texts.getText('importTooLarge'))
        try {
          const { ID } = await importXRechnung(await file.text())
          await this.refresh()
          this.routing.navigateToRoute('InvoicesDetails', { key: `ID=${ID},IsActiveEntity=true` })
        } catch (error) {
          MessageBox.error(error.message || texts.getText('importFailed'))
        }
      })
      picker.click()
    }
  }
})
