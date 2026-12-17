import { EventEmitter } from 'events'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BrowserWindow } from 'electron'
import { IWindowList } from '#/types/enum'
import windowList from '../../main/apis/app/window/windowList'

const mocks = vi.hoisted(() => ({
  getMainWindowStateMock: vi.fn(),
  saveMainWindowStateMock: vi.fn()
}))

vi.mock('electron', () => ({
  app: {
    quit: vi.fn()
  }
}))

vi.mock('@core/bus', () => ({
  default: {
    emit: vi.fn()
  }
}))

vi.mock('@core/picgo', () => ({
  default: {
    getConfig: vi.fn()
  }
}))

vi.mock('~/main/i18n', () => ({
  T: (key: string) => key
}))

vi.mock('~/main/utils/env', () => ({
  isDev: false,
  buildRendererUrl: (route: string) => `picgo://renderer/#/${route}`,
  getRendererBaseUrl: () => 'picgo://renderer/'
}))

vi.mock('../../main/apis/app/window/windowState', () => ({
  getMainWindowState: mocks.getMainWindowStateMock,
  saveMainWindowState: mocks.saveMainWindowStateMock
}))

class WindowStub extends EventEmitter {
  maximized = false
  visible = false
  webContents = {
    send: vi.fn()
  }

  loadURL = vi.fn()

  // Electron's maximize() also shows a hidden window.
  maximize = vi.fn(() => {
    this.maximized = true
    this.visible = true
  })

  show () {
    this.visible = true
    this.emit('show')
  }

  isMaximized () {
    return this.maximized
  }

  getBounds () {
    return { x: 0, y: 0, width: 1200, height: 800 }
  }

  getNormalBounds () {
    return this.getBounds()
  }
}

const createSettingWindow = () => {
  const window = new WindowStub()
  const windowManager = {
    create: vi.fn(() => null),
    get: vi.fn(() => null),
    has: vi.fn(() => false),
    getAvailableWindow: vi.fn()
  }
  windowList.get(IWindowList.SETTING_WINDOW)?.callback(
    window as unknown as BrowserWindow,
    windowManager as unknown as IWindowManager
  )
  return window
}

describe('setting window maximized state', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getMainWindowStateMock.mockReturnValue({
      width: 1200,
      height: 800,
      isMaximized: true
    })
  })

  it('stays hidden when created with a saved maximized state', () => {
    const window = createSettingWindow()

    expect(window.maximize).not.toHaveBeenCalled()
    expect(window.visible).toBe(false)
  })

  it('restores the maximized state once the window is shown', () => {
    const window = createSettingWindow()

    window.show()

    expect(window.maximize).toHaveBeenCalledTimes(1)
    expect(window.isMaximized()).toBe(true)
  })

  it('keeps the saved maximized state when closed before being shown', () => {
    const window = createSettingWindow()

    window.emit('close')

    expect(mocks.saveMainWindowStateMock).toHaveBeenCalledWith({
      width: 1200,
      height: 800,
      isMaximized: true
    })
  })

  it('saves the current state once the user unmaximizes the shown window', () => {
    const window = createSettingWindow()

    window.show()
    window.maximized = false
    window.emit('close')

    expect(mocks.saveMainWindowStateMock).toHaveBeenCalledWith({
      width: 1200,
      height: 800,
      isMaximized: false
    })
  })
})
