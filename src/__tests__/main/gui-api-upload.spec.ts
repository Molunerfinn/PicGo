import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  uploadMock: vi.fn(),
  insertMock: vi.fn(),
  sendMock: vi.fn(),
  reportSuccessMock: vi.fn()
}))

// The sender check has its own tests (ipc-security.spec.ts); here IPC goes straight to the mocked ipcMain.
vi.mock('~/main/utils/ipcSecurity', async () => {
  const { ipcMain } = await import('electron')
  return { trustedIpcMain: ipcMain }
})

vi.mock('electron', () => ({
  dialog: {},
  ipcMain: { on: vi.fn(), once: vi.fn(), removeListener: vi.fn() },
  BrowserWindow: {
    fromId: () => ({ webContents: { isDestroyed: () => false, send: mocks.sendMock } })
  }
}))
vi.mock('apis/core/datastore', () => ({ AlbumDB: { getInstance: () => ({ insert: mocks.insertMock }) } }))
vi.mock('apis/core/datastore/dbChecker', () => ({ dbPathChecker: vi.fn(), defaultConfigPath: '', getAlbumDBPath: vi.fn() }))
vi.mock('apis/app/uploader', () => ({ default: { upload: mocks.uploadMock } }))
vi.mock('apis/app/uploader/uploadNotifier', () => ({
  uploadNotifier: {
    runBatch: async <T>(run: () => Promise<T>) => await run(),
    reportSuccess: mocks.reportSuccessMock
  }
}))
vi.mock('~/main/utils/common', () => ({ showNotification: vi.fn() }))
vi.mock('@core/bus/apis', () => ({ getWindowId: vi.fn().mockResolvedValue(1), getSettingWindowId: vi.fn().mockResolvedValue(1) }))
vi.mock('@picgo/store', () => ({ DBStore: vi.fn() }))
vi.mock('~/main/i18n', () => ({ T: (key: string) => key }))

const { default: GuiApi } = await import('../../main/apis/gui')

describe('GuiApi.upload return value', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns the uploaded images, records them and tells the window', async () => {
    const imgs = [{ imgUrl: 'https://img.example/a.png', fileName: 'a.png' }]
    mocks.uploadMock.mockResolvedValue(imgs)

    await expect(GuiApi.getInstance().upload(['/a.png'])).resolves.toBe(imgs)
    expect(mocks.reportSuccessMock).toHaveBeenCalledWith(imgs)
    expect(mocks.insertMock).toHaveBeenCalledWith(imgs[0])
    expect(mocks.sendMock).toHaveBeenCalledTimes(2)
  })

  it('returns an empty list when the upload fails, as before', async () => {
    mocks.uploadMock.mockResolvedValue(false)

    await expect(GuiApi.getInstance().upload(['/a.png'])).resolves.toEqual([])
    expect(mocks.reportSuccessMock).not.toHaveBeenCalled()
    expect(mocks.insertMock).not.toHaveBeenCalled()
  })
})
