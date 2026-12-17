import {
  app,
  shell,
  IpcMainEvent,
  BrowserWindow
} from 'electron'
import { trustedIpcMain } from '~/main/utils/ipcSecurity'
import windowManager from 'apis/app/window/windowManager'
import { IRPCActionType, IWindowList } from '#/types/enum'
import uploader from 'apis/app/uploader'
import { uploadNotifier } from 'apis/app/uploader/uploadNotifier'
import picgo from '@core/picgo'
import logger from '@core/picgo/logger'
import { AlbumDB } from '~/main/apis/core/datastore'
import server from '~/main/server'
import getPicBeds from '~/main/utils/getPicBeds'
import shortKeyHandler from 'apis/app/shortKey/shortKeyHandler'
import bus from '@core/bus'
import {
  TOGGLE_SHORTKEY_MODIFIED_MODE,
  OPEN_DEVTOOLS,
  SHOW_MINI_PAGE_MENU,
  MINIMIZE_WINDOW,
  MAXIMIZE_WINDOW,
  CLOSE_WINDOW,
  WINDOW_STATE_CHANGED,
  SHOW_MAIN_PAGE_MENU,
  SHOW_UPLOAD_PAGE_MENU,
  SHOW_PRIVACY_MESSAGE,
  OPEN_URL,
  SHOW_PLUGIN_PAGE_MENU,
  SET_MINI_WINDOW_POS,
  GET_PICBEDS,
  LOG_INVALID_URL_LINES
} from '#/events/constants'
import {
  uploadClipboardFiles,
  uploadSelectedFiles
} from '~/main/apis/app/uploader/apis'
import picgoCoreIPC from './picgoCoreIPC'
import { showNotification } from '~/main/utils/common'
import { buildMainPageMenu, buildMiniPageMenu, buildPluginPageMenu, buildPicBedListMenu } from './remotes/menu'
import { T } from '~/main/i18n'
import { isSafeExternalUrl } from '#/utils/urlSecurity'
import { privacyManager } from '~/main/utils/privacyManager'

export default {
  listen () {
    picgoCoreIPC.listen()
    // from macOS tray
    trustedIpcMain.on('uploadClipboardFiles', async () => await uploadNotifier.runBatch(async () => {
      const trayWindow = windowManager.get(IWindowList.TRAY_WINDOW)!
      const webContents = trayWindow.webContents
      // macOS use builtin clipboard is OK
      const img = await uploader.uploadWithBuildInClipboard({ webContents })
      if (img !== false) {
        if (img.length > 0) {
          // The built-in clipboard can hold several files: report and store every uploaded item, not just the first.
          uploadNotifier.reportSuccess(img)
          for (const item of img) {
            await AlbumDB.getInstance().insert(item)
          }
        }
        if (!webContents.isDestroyed()) webContents.send('clipboardFiles', [])
        const settingsContents = windowManager.get(IWindowList.SETTING_WINDOW)?.webContents
        if (settingsContents && !settingsContents.isDestroyed()) {
          settingsContents.send(IRPCActionType.UPDATE_ALBUM)
        }
      }
      if (!webContents.isDestroyed()) webContents.send(IRPCActionType.UPLOAD_COMPLETED)
    }))

    trustedIpcMain.on('uploadClipboardFilesFromUploadPage', async (evt: IpcMainEvent) => {
      await uploadClipboardFiles(undefined, evt.sender)
    })

    trustedIpcMain.on('uploadChoosedFiles', async (evt: IpcMainEvent, files: IFileWithPath[]) => {
      return uploadSelectedFiles(evt.sender, files)
    })

    trustedIpcMain.on('updateShortKey', (evt: IpcMainEvent, item: IShortKeyConfig, oldKey: string, from: string) => {
      const result = shortKeyHandler.updateShortKey(item, oldKey, from)
      evt.sender.send('updateShortKeyResponse', result)
      if (result) {
        showNotification({
          title: T('OPERATION_SUCCEED'),
          body: T('TIPS_SHORTCUT_MODIFIED_SUCCEED')
        })
      } else {
        showNotification({
          title: T('OPERATION_FAILED'),
          body: T('TIPS_SHORTCUT_MODIFIED_CONFLICT')
        })
      }
    })

    trustedIpcMain.on('bindOrUnbindShortKey', (evt: IpcMainEvent, item: IShortKeyConfig, from: string) => {
      const result = shortKeyHandler.bindOrUnbindShortKey(item, from)
      if (result) {
        showNotification({
          title: T('OPERATION_SUCCEED'),
          body: T('TIPS_SHORTCUT_MODIFIED_SUCCEED')
        })
      } else {
        showNotification({
          title: T('OPERATION_FAILED'),
          body: T('TIPS_SHORTCUT_MODIFIED_CONFLICT')
        })
      }
    })

    trustedIpcMain.on('updateCustomLink', () => {
      showNotification({
        title: T('OPERATION_SUCCEED'),
        body: T('TIPS_CUSTOM_LINK_STYLE_MODIFIED_SUCCEED')
      })
    })

    trustedIpcMain.on('autoStart', (evt: IpcMainEvent, val: boolean) => {
      app.setLoginItemSettings({
        openAtLogin: val
      })
    })

    trustedIpcMain.on('openSettingWindow', () => {
      windowManager.get(IWindowList.SETTING_WINDOW)!.show()
      if (windowManager.has(IWindowList.MINI_WINDOW)) {
        windowManager.get(IWindowList.MINI_WINDOW)!.hide()
      }
    })

    trustedIpcMain.on('openMiniWindow', () => {
      const miniWindow = windowManager.get(IWindowList.MINI_WINDOW)!
      const settingWindow = windowManager.get(IWindowList.SETTING_WINDOW)!

      if (picgo.getConfig<boolean>('settings.miniWindowOnTop')) {
        miniWindow.setAlwaysOnTop(true)
      }

      miniWindow.show()
      miniWindow.focus()
      settingWindow.hide()
    })

    //  from mini window
    trustedIpcMain.on('syncPicBed', () => {
      if (windowManager.has(IWindowList.SETTING_WINDOW)) {
        windowManager.get(IWindowList.SETTING_WINDOW)!.webContents.send('syncPicBed')
      }
    })

    trustedIpcMain.on(GET_PICBEDS, (evt: IpcMainEvent) => {
      const picBeds = getPicBeds()
      evt.sender.send(GET_PICBEDS, picBeds)
      evt.returnValue = picBeds
    })

    trustedIpcMain.on(TOGGLE_SHORTKEY_MODIFIED_MODE, (evt: IpcMainEvent, val: boolean) => {
      bus.emit(TOGGLE_SHORTKEY_MODIFIED_MODE, val)
    })

    trustedIpcMain.on('updateServer', () => {
      server.restart()
    })
    trustedIpcMain.on(OPEN_DEVTOOLS, (event: IpcMainEvent) => {
      event.sender.openDevTools({
        mode: 'detach'
      })
    })
    // menu & window methods
    trustedIpcMain.on(SHOW_MINI_PAGE_MENU, () => {
      const window = windowManager.get(IWindowList.MINI_WINDOW)!
      const menu = buildMiniPageMenu()
      menu.popup({
        window
      })
    })
    trustedIpcMain.on(SHOW_MAIN_PAGE_MENU, () => {
      const window = windowManager.get(IWindowList.SETTING_WINDOW)!
      const menu = buildMainPageMenu(window)
      menu.popup({
        window
      })
    })
    trustedIpcMain.on(SHOW_PRIVACY_MESSAGE, () => {
      privacyManager.show(false)
    })
    trustedIpcMain.on(SHOW_UPLOAD_PAGE_MENU, () => {
      const window = windowManager.get(IWindowList.SETTING_WINDOW)!
      const menu = buildPicBedListMenu()
      menu.popup({
        window
      })
    })
    trustedIpcMain.on(SHOW_PLUGIN_PAGE_MENU, (evt: IpcMainEvent, plugin: IPicGoPlugin) => {
      const window = windowManager.get(IWindowList.SETTING_WINDOW)!
      const menu = buildPluginPageMenu(plugin)
      menu.popup({
        window
      })
    })
    trustedIpcMain.on(MINIMIZE_WINDOW, () => {
      const window = BrowserWindow.getFocusedWindow()
      window?.minimize()
    })
    trustedIpcMain.on(MAXIMIZE_WINDOW, () => {
      const window = BrowserWindow.getFocusedWindow()
      if (!window) return
      if (window.isMaximized()) {
        window.unmaximize()
      } else {
        window.maximize()
      }
      window.webContents.send(WINDOW_STATE_CHANGED, {
        isMaximized: window.isMaximized()
      })
    })
    trustedIpcMain.on(CLOSE_WINDOW, () => {
      const window = BrowserWindow.getFocusedWindow()
      if (process.platform === 'linux') {
        window?.hide()
      } else {
        window?.close()
      }
    })
    trustedIpcMain.on(OPEN_URL, async (evt: IpcMainEvent, url: unknown) => {
      if (!isSafeExternalUrl(url)) {
        logger.warn(`[OPEN_URL] refused to open a non-web URL: ${String(url)}`)
        return
      }
      try {
        await shell.openExternal(url)
      } catch (e) {
        logger.error(e as Error)
      }
    })
    trustedIpcMain.on(SET_MINI_WINDOW_POS, (evt: IpcMainEvent, pos: IMiniWindowPos) => {
      const window = BrowserWindow.getFocusedWindow()
      window?.setBounds(pos)
    })

    trustedIpcMain.on(LOG_INVALID_URL_LINES, (_evt: IpcMainEvent, lines: string[]) => {
      if (!Array.isArray(lines) || !lines.length) return
      lines.forEach((line, index) => {
        logger.warn(`[Batch URL Upload] invalid url line #${index + 1}: ${line}`)
      })
    })
  },
  dispose () {}
}
