import './errorHandler'
import {
  app,
  globalShortcut,
  protocol
} from 'electron'
import installExtension, { REACT_DEVELOPER_TOOLS } from 'electron-devtools-installer'
import beforeOpen from '~/main/utils/beforeOpen'
import ipcList from '~/main/events/ipcList'
import busEventList from '~/main/events/busEventList'
import { IRemoteNoticeTriggerHook, IWindowList } from '#/types/enum'
import windowManager from 'apis/app/window/windowManager'
import {
  updateShortKeyFromVersion212,
  migrateAlbumFromVersion230
} from '~/main/migrate'
import {
  uploadSelectedFiles,
  uploadClipboardFiles
} from 'apis/app/uploader/apis'
import {
  handleDockIcon, handleMenubarIcon
} from 'apis/app/system'
import server from '~/main/server/index'
import updateChecker from '~/main/utils/updateChecker'
import shortKeyHandler from 'apis/app/shortKey/shortKeyHandler'
import { getUploadFiles } from '~/main/utils/handleArgv'
import { AlbumDB } from '~/main/apis/core/datastore'
import bus from '@core/bus'
import logger from 'apis/core/picgo/logger'
import picgo from 'apis/core/picgo'
import fixPath from './fixPath'
import { initI18n } from '~/main/utils/handleI18n'
import { remoteNoticeHandler } from 'apis/app/remoteNotice'
import { isMacOS } from '../utils/getMacOSVersion'
import { isWindowShouldShowOnStartup } from '../apis/app/window/windowList'
import { showNotification } from '../utils/common'
import { initStaticPath, isDev } from '../utils/env'

const isDevelopment = isDev

const handleStartUpFiles = (argv: string[], cwd: string) => {
  const files = getUploadFiles(argv, cwd, logger)
  if (files === null || files.length > 0) { // 如果有文件列表作为参数，说明是命令行启动
    if (files === null) {
      logger.info('cli -> uploading file from clipboard')
      uploadClipboardFiles()
    } else {
      logger.info('cli -> uploading files from cli', ...files.map(item => item.path))
      const win = windowManager.getAvailableWindow()
      uploadSelectedFiles(win.webContents, files)
    }
    return true
  } else {
    return false
  }
}

class LifeCycle {
  private async beforeReady () {
    protocol.registerSchemesAsPrivileged([{ scheme: 'picgo', privileges: { secure: true, standard: true } }])
    // fix the $PATH in macOS & linux
    fixPath()
    beforeOpen()
    initI18n()
    ipcList.listen()
    busEventList.listen()
    updateShortKeyFromVersion212(picgo)
    await migrateAlbumFromVersion230(AlbumDB.getInstance(), picgo)
  }

  private onReady () {
    const readyFunction = async () => {
      console.log('on ready')
      if (isDevelopment && !process.env.IS_TEST) {
        // Install React Developer Tools
        try {
          await installExtension(REACT_DEVELOPER_TOOLS)
        } catch (e: any) {
          console.error('React Developer Tools failed to install:', e?.toString())
        }
      }
      windowManager.create(IWindowList.TRAY_WINDOW)
      const settingWindow = windowManager.create(IWindowList.SETTING_WINDOW)
      settingWindow?.once('show', () => {
        remoteNoticeHandler.triggerHook(IRemoteNoticeTriggerHook.SETTING_WINDOW_OPEN)
      })
      if (isWindowShouldShowOnStartup(IWindowList.SETTING_WINDOW)) {
        settingWindow?.show()
        settingWindow?.focus()
      }
      if (!isMacOS) {
        if (isWindowShouldShowOnStartup(IWindowList.MINI_WINDOW)) {
          const miniWindow = windowManager.create(IWindowList.MINI_WINDOW)
          miniWindow?.show()
          miniWindow?.focus()
        }
      }
      handleMenubarIcon()
      handleDockIcon()
      picgo.saveConfig({ needReload: false })
      updateChecker()
      // 不需要阻塞
      process.nextTick(() => {
        shortKeyHandler.init()
      })
      server.startup()
      if (process.env.NODE_ENV !== 'development') {
        handleStartUpFiles(process.argv, process.cwd())
      }

      if (global.notificationList && global.notificationList?.length > 0) {
        while (global.notificationList?.length) {
          const option = global.notificationList.pop()
          if (option) {
            showNotification(option)
          }
        }
      }
      await remoteNoticeHandler.init()
      remoteNoticeHandler.triggerHook(IRemoteNoticeTriggerHook.APP_START)
    }
    app.whenReady().then(readyFunction)
  }

  private onRunning () {
    app.on('second-instance', (event, commandLine, workingDirectory) => {
      logger.info('detect second instance')
      const result = handleStartUpFiles(commandLine, workingDirectory)
      if (!result) {
        if (windowManager.has(IWindowList.SETTING_WINDOW)) {
          const settingWindow = windowManager.get(IWindowList.SETTING_WINDOW)!
          if (settingWindow.isMinimized()) {
            settingWindow.restore()
          }
          settingWindow.focus()
        }
      }
    })
    app.on('activate', () => {
      if (!windowManager.has(IWindowList.TRAY_WINDOW)) {
        windowManager.create(IWindowList.TRAY_WINDOW)
      }
      if (!windowManager.has(IWindowList.SETTING_WINDOW)) {
        windowManager.create(IWindowList.SETTING_WINDOW)
      }
      // click dock to open setting window
      if (isMacOS) {
        handleDockIcon()
        if (picgo.getConfig<boolean>('settings.showDockIcon') !== false) {
          windowManager.get(IWindowList.SETTING_WINDOW)?.show()
        }
      }
    })
    if (process.platform === 'win32') {
      // Electron names the Windows login item after the AppUserModelId, so set it first.
      app.setAppUserModelId('com.molunerfinn.picgo')
      // Remove the entry older builds registered before the id was set; together with
      // the settings toggle it made PicGo launch twice at login and show its window.
      app.setLoginItemSettings({
        openAtLogin: false,
        name: 'electron.app.PicGo'
      })
    }
    app.setLoginItemSettings({
      openAtLogin: picgo.getConfig<boolean>('settings.autoStart') || false
    })

    if (process.env.XDG_CURRENT_DESKTOP && process.env.XDG_CURRENT_DESKTOP.includes('Unity')) {
      process.env.XDG_CURRENT_DESKTOP = 'Unity'
    }
  }

  private onQuit () {
    app.on('window-all-closed', () => {
      if (process.platform !== 'darwin') {
        app.quit()
      }
    })

    app.on('will-quit', () => {
      globalShortcut.unregisterAll()
      bus.removeAllListeners()
      server.shutdown()
    })
    // Exit cleanly on request from parent process in development mode.
    if (isDevelopment) {
      if (process.platform === 'win32') {
        process.on('message', data => {
          if (data === 'graceful-exit') {
            app.quit()
          }
        })
      } else {
        process.on('SIGTERM', () => {
          app.quit()
        })
      }
    }
  }

  async launchApp () {
    const gotTheLock = app.requestSingleInstanceLock()
    if (!gotTheLock) {
      app.quit()
    } else {
      initStaticPath()
      await this.beforeReady()
      this.onReady()
      this.onRunning()
      this.onQuit()
    }
  }
}

const bootstrap = new LifeCycle()

export {
  bootstrap
}
