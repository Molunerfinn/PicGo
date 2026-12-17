import { dbChecker, dbPathChecker } from 'apis/core/datastore/dbChecker'
import { shell } from 'electron'
import pkg from 'root/package.json'
import { PicGo } from 'picgo'
import { isSafeExternalUrl, WebUrlProtocols } from '#/utils/urlSecurity'

const CONFIG_PATH = dbPathChecker()

dbChecker()

const picgo = new PicGo(CONFIG_PATH)
picgo.saveConfig({
  debug: true,
  PICGO_ENV: 'GUI'
})

global.PICGO_GUI_VERSION = pkg.version
picgo.GUI_VERSION = global.PICGO_GUI_VERSION

picgo.openUrl = async (url: string) => {
  // Plugins and PicGo Cloud flows only open web pages; other schemes could open or run local files.
  if (!isSafeExternalUrl(url, WebUrlProtocols)) {
    throw new Error(`Refused to open a non-web URL: ${url}`)
  }
  await shell.openExternal(url)
}

// const originPicGoSaveConfig = picgo.saveConfig.bind(picgo)

// function flushDB () {
//   db.flush()
// }

// const debounced = debounce(flushDB, 1000)

// picgo.saveConfig = (config: IStringKeyMap) => {
//   originPicGoSaveConfig(config)
//   // flush electron's db
//   debounced()
// }

export default picgo
