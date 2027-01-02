import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getConfig: vi.fn(),
  removeConfig: vi.fn(),
  globalShortcutUnregister: vi.fn(),
  unregisterCommand: vi.fn()
}))

vi.mock('electron', () => ({
  globalShortcut: {
    register: vi.fn(),
    unregister: mocks.globalShortcutUnregister,
    isRegistered: vi.fn()
  }
}))

vi.mock('@core/bus', () => ({
  default: {
    on: vi.fn()
  }
}))

vi.mock('@core/picgo', () => ({
  default: {
    getConfig: mocks.getConfig,
    saveConfig: vi.fn(),
    removeConfig: mocks.removeConfig,
    pluginLoader: {
      getList: vi.fn(() => []),
      getPlugin: vi.fn()
    }
  }
}))

vi.mock('@core/picgo/logger', () => ({
  default: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn()
  }
}))

vi.mock('apis/gui', () => ({
  default: {
    getInstance: vi.fn()
  }
}))

vi.mock('apis/app/uploader/uploadNotifier', () => ({
  uploadNotifier: {
    runBatch: vi.fn()
  }
}))

vi.mock('apis/app/shortKey/builtin', () => ({
  BuiltinShortKeyMap: {}
}))

vi.mock('apis/app/shortKey/shortKeyService', () => ({
  default: {
    registerCommand: vi.fn(),
    unregisterCommand: mocks.unregisterCommand,
    getShortKeyHandler: vi.fn()
  }
}))

import shortKeyHandler from '~/main/apis/app/shortKey/shortKeyHandler'

const createShortcut = (key: string, name: string): IShortKeyConfig => ({
  enable: true,
  key,
  name,
  label: name
})

describe('ShortKeyHandler.unregisterPluginShortKey', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('only unregisters shortcuts belonging to the exact uninstalled plugin', () => {
    mocks.getConfig.mockReturnValue({
      'picgo:upload': createShortcut('CommandOrControl+Shift+U', 'upload'),
      'picgo-plugin-foo:upload': createShortcut('CommandOrControl+Shift+1', 'upload'),
      'picgo-plugin-foo:sync': createShortcut('CommandOrControl+Shift+2', 'sync'),
      'picgo-plugin-foo-bar:upload': createShortcut('CommandOrControl+Shift+3', 'upload'),
      '@scope/picgo-plugin-foo:upload': createShortcut('CommandOrControl+Shift+4', 'upload'),
      'picgo-plugin-my-picgo-plugin-foo:upload': createShortcut('CommandOrControl+Shift+5', 'upload')
    })

    shortKeyHandler.unregisterPluginShortKey('picgo-plugin-foo')

    expect(mocks.globalShortcutUnregister.mock.calls).toEqual([
      ['CommandOrControl+Shift+1'],
      ['CommandOrControl+Shift+2']
    ])
    expect(mocks.unregisterCommand.mock.calls).toEqual([
      ['picgo-plugin-foo:upload'],
      ['picgo-plugin-foo:sync']
    ])
    expect(mocks.removeConfig.mock.calls).toEqual([
      ['settings.shortKey', 'picgo-plugin-foo:upload'],
      ['settings.shortKey', 'picgo-plugin-foo:sync']
    ])
  })

  it('handles scoped plugin names without touching plugins that share the same prefix', () => {
    mocks.getConfig.mockReturnValue({
      '@scope/picgo-plugin-foo:action': createShortcut('CommandOrControl+Shift+1', 'action'),
      '@scope/picgo-plugin-foo-extra:action': createShortcut('CommandOrControl+Shift+2', 'action'),
      'picgo-plugin-foo:action': createShortcut('CommandOrControl+Shift+3', 'action')
    })

    shortKeyHandler.unregisterPluginShortKey('@scope/picgo-plugin-foo')

    expect(mocks.globalShortcutUnregister.mock.calls).toEqual([
      ['CommandOrControl+Shift+1']
    ])
    expect(mocks.unregisterCommand.mock.calls).toEqual([
      ['@scope/picgo-plugin-foo:action']
    ])
    expect(mocks.removeConfig.mock.calls).toEqual([
      ['settings.shortKey', '@scope/picgo-plugin-foo:action']
    ])
  })

  it('does not unregister any shortcuts when pluginName is empty', () => {
    mocks.getConfig.mockReturnValue({
      'picgo:upload': createShortcut('CommandOrControl+Shift+U', 'upload'),
      'picgo-plugin-foo:upload': createShortcut('CommandOrControl+Shift+1', 'upload')
    })

    shortKeyHandler.unregisterPluginShortKey('')

    expect(mocks.globalShortcutUnregister).not.toHaveBeenCalled()
    expect(mocks.unregisterCommand).not.toHaveBeenCalled()
    expect(mocks.removeConfig).not.toHaveBeenCalled()
  })
})
