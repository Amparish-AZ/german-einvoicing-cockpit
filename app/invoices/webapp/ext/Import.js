// The "Import invoice" button. Fiori elements has no file upload for actions, so this is own screen code.
sap.ui.define(['sap/m/MessageBox', 'sap/base/i18n/Localization'], (MessageBox, Localization) => {
  const MAX_SIZE = 2 * 1024 * 1024

  async function send(action, data) {
    const response = await fetch(`/odata/v4/cockpit/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept-Language': Localization.getLanguage() },
      body: JSON.stringify(data)
    })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error?.message)
    return result
  }

  /** Reads a file as base64, the format for binary data in JSON. */
  const toBase64 = file => new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.split(',')[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })

  /** A PDF must be a ZUGFeRD file. Everything else is read as XRechnung. */
  const importInvoice = async file => (/\.pdf$/i.test(file.name)
    ? send('importZugferd', { pdf: await toBase64(file) })
    : send('importXRechnung', { xml: await file.text() }))

  return {
    /** Fiori elements calls this function. "this" gives access to the page. */
    chooseFile() {
      const picker = document.createElement('input')
      picker.type = 'file'
      picker.accept = '.xml,.pdf'
      picker.addEventListener('change', async () => {
        const [file] = picker.files
        const texts = await this.getModel('i18n').getResourceBundle()
        if (file.size > MAX_SIZE) return MessageBox.error(texts.getText('importTooLarge'))
        try {
          const { ID } = await importInvoice(file)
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
