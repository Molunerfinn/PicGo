import {
  dialog,
  BrowserWindow
} from 'electron'
import { trustedIpcMain } from '~/main/utils/ipcSecurity'
import { AlbumDB } from 'apis/core/datastore'
import { dbPathChecker, defaultConfigPath, getAlbumDBPath } from 'apis/core/datastore/dbChecker'
import uploader from 'apis/app/uploader'
import { uploadNotifier } from 'apis/app/uploader/uploadNotifier'
import { showNotification as showMainNotification } from '~/main/utils/common'
import {
  getWindowId,
  getSettingWindowId
} from '@core/bus/apis'
import {
  SHOW_INPUT_BOX
} from '~/universal/events/constants'
import { DBStore } from '@picgo/store'
import { T } from '~/main/i18n'
import { IRPCActionType } from '~/universal/types/enum'

class GuiApi implements IGuiApi {
  private static instance: GuiApi
  private windowId: number = -1
  private settingWindowId: number = -1
  private constructor () {
    console.log('init gui api')
  }

  public static getInstance (): GuiApi {
    if (!GuiApi.instance) {
      GuiApi.instance = new GuiApi()
    }
    return GuiApi.instance
  }

  private async showSettingWindow () {
    this.settingWindowId = await getSettingWindowId()
    const settingWindow = BrowserWindow.fromId(this.settingWindowId)
    if (settingWindow?.isVisible()) {
      return true
    }
    settingWindow?.show()
    return new Promise<void>((resolve) => {
      setTimeout(() => {
        resolve()
      }, 1000) // TODO: a better way to wait page loaded.
    })
  }

  private getWebContentsByWindowId (id: number) {
    return BrowserWindow.fromId(id)?.webContents
  }

  async showInputBox (options: IShowInputBoxOption = {
    title: '',
    placeholder: ''
  }) {
    await this.showSettingWindow()
    this.getWebContentsByWindowId(this.settingWindowId)?.send(SHOW_INPUT_BOX, options)
    return new Promise<string>((resolve) => {
      trustedIpcMain.once(SHOW_INPUT_BOX, (event, value: string) => {
        resolve(value)
      })
    })
  }

  async showFileExplorer (options: IShowFileExplorerOption = {}) {
    this.windowId = await getWindowId()
    const res = await dialog.showOpenDialog(BrowserWindow.fromId(this.windowId)!, options)
    return res.filePaths || []
  }

  /**
   * Uploads like the app does. Several calls inside one `uploadNotifier.runBatch` (a plugin handler, a page save) share
   * one notification and one clipboard write.
   */
  async upload (input: IUploadOption) {
    return await uploadNotifier.runBatch(async () => {
      this.windowId = await getWindowId()
      const webContents = this.getWebContentsByWindowId(this.windowId)
      const imgs = await uploader.upload({ input, webContents })
      if (imgs !== false) {
        uploadNotifier.reportSuccess(imgs)
        for (const img of imgs) {
          await AlbumDB.getInstance().insert(img)
        }
        if (webContents && !webContents.isDestroyed()) {
          webContents.send(IRPCActionType.UPLOAD_COMPLETED, imgs)
          webContents.send(IRPCActionType.UPDATE_ALBUM)
        }
        return imgs
      }
      return []
    })
  }

  showNotification (options: IShowNotificationOption = {
    title: '',
    body: ''
  }) {
    showMainNotification(options)
  }

  showMessageBox (options: IShowMessageBoxOption = {
    title: '',
    message: '',
    type: 'info',
    buttons: ['Yes', 'No']
  }) {
    return new Promise<IShowMessageBoxResult>(async (resolve) => {
      this.windowId = await getWindowId()
      dialog.showMessageBox(
        BrowserWindow.fromId(this.windowId)!,
        options
      ).then((res) => {
        resolve({
          result: res.response,
          checkboxChecked: res.checkboxChecked
        })
      })
    })
  }

  /**
   * v2.4.0+
   * @param options
   */
  async showConfigDialog<T extends IStringKeyMap> (options: IPicGoPluginShowConfigDialogOption) {
    await this.showSettingWindow()
    this.getWebContentsByWindowId(this.settingWindowId)?.send(IRPCActionType.OPEN_CONFIG_DIALOG, options)
    return new Promise<T | false>((resolve) => {
      trustedIpcMain.once(IRPCActionType.OPEN_CONFIG_DIALOG, (event, value: T | false) => {
        resolve(value)
      })
    })
  }

  /**
   * get picgo config/data path
   */
  async getConfigPath () {
    const currentConfigPath = dbPathChecker()
    const albumDBPath = getAlbumDBPath().dbPath
    return {
      defaultConfigPath,
      currentConfigPath,
      albumDBPath,
      /** @deprecated Use `albumDBPath` instead. */
      galleryDBPath: albumDBPath
    }
  }

  get albumDB (): DBStore {
    return new Proxy<DBStore>(AlbumDB.getInstance(), {
      get (target, prop: keyof DBStore) {
        if (prop === 'overwrite') {
          return new Proxy(AlbumDB.getInstance().overwrite, {
            apply (target, ctx, args) {
              return new Promise((resolve) => {
                const guiApi = GuiApi.getInstance()
                guiApi.showMessageBox({
                  title: T('TIPS_WARNING'),
                  message: T('TIPS_PLUGIN_REMOVE_ALBUM_ITEM'),
                  type: 'info',
                  buttons: ['Yes', 'No']
                }).then(res => {
                  if (res.result === 0) {
                    resolve(Reflect.apply(target, ctx, args))
                  } else {
                    resolve(undefined)
                  }
                })
              })
            }
          })
        }
        if (prop === 'removeById') {
          return new Proxy(AlbumDB.getInstance().removeById, {
            apply (target, ctx, args) {
              return new Promise((resolve) => {
                const guiApi = GuiApi.getInstance()
                guiApi.showMessageBox({
                  title: T('TIPS_WARNING'),
                  message: T('TIPS_PLUGIN_REMOVE_ALBUM_ITEM'),
                  type: 'info',
                  buttons: ['Yes', 'No']
                }).then(res => {
                  if (res.result === 0) {
                    resolve(Reflect.apply(target, ctx, args))
                  } else {
                    resolve(undefined)
                  }
                })
              })
            }
          })
        }
        return Reflect.get(target, prop)
      }
    })
  }

  /** @deprecated Use `albumDB` instead. */
  get galleryDB (): DBStore {
    return this.albumDB
  }
}

export default GuiApi
