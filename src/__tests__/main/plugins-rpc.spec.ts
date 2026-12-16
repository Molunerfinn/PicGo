import os from 'os'
import path from 'path'
import { pathToFileURL } from 'url'
import fs from 'fs-extra'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { IpcMainInvokeEvent } from 'electron'
import { IRPCActionType } from '~/universal/types/enum'
import { PICGO_CLOUD_UPLOADER_TYPE } from '#/utils/static'

interface TestPlugin {
  uploader?: string
  transformer?: string
}

const pluginFullName = 'picgo-plugin-test'
const configValues: Record<string, string | undefined> = {}
let activePlugin: TestPlugin | undefined
let picgoBaseDir = '/tmp/picgo-test'

const getPluginMock = vi.fn((_fullName: string) => activePlugin)
const installedPluginNames = new Set<string>([pluginFullName])
const hasPluginMock = vi.fn((fullName: string) => installedPluginNames.has(fullName))
const installMock = vi.fn()
const getConfigMock = vi.fn((key: string) => configValues[key])
const saveConfigMock = vi.fn()
const uninstallMock = vi.fn()
const unregisterPluginShortKeyMock = vi.fn()
const notifyAppConfigUpdatedMock = vi.fn()

vi.mock('@core/picgo', () => ({
  default: {
    get baseDir () {
      return picgoBaseDir
    },
    getConfig: getConfigMock,
    saveConfig: saveConfigMock,
    pluginLoader: {
      getPlugin: getPluginMock,
      hasPlugin: hasPluginMock
    },
    pluginHandler: {
      install: installMock,
      uninstall: uninstallMock,
      update: vi.fn()
    },
    helper: {
      transformer: { get: vi.fn() },
      uploader: { get: vi.fn() }
    },
    log: {
      warn: vi.fn()
    }
  }
}))

vi.mock('@core/picgo/logger', () => ({
  default: {
    error: vi.fn()
  }
}))

vi.mock('electron', () => ({
  dialog: {
    showOpenDialog: vi.fn()
  }
}))

vi.mock('apis/app/shortKey/shortKeyHandler', () => ({
  default: {
    registerPluginShortKey: vi.fn(),
    unregisterPluginShortKey: unregisterPluginShortKeyMock
  }
}))

vi.mock('apis/app/window/windowManager', () => ({
  default: {
    get: vi.fn()
  }
}))

vi.mock('~/main/i18n', () => ({
  T: (key: string) => key
}))

vi.mock('~/main/utils/common', () => ({
  showNotification: vi.fn()
}))

vi.mock('~/main/utils/appConfigNotifier', () => ({
  notifyAppConfigUpdated: notifyAppConfigUpdatedMock
}))

function createInvokeEvent (): IpcMainInvokeEvent {
  return {
    sender: {
      send: vi.fn()
    }
  } as unknown as IpcMainInvokeEvent
}

async function invokePluginAction (action: IRPCActionType, args: unknown[] = [pluginFullName]) {
  const { pluginsRouter } = await import('../../main/events/rpc/routes/plugins')
  const handler = pluginsRouter.routes().get(action)

  expect(handler).toBeDefined()
  return handler?.(args, createInvokeEvent())
}

describe('plugins RPC restore state', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.keys(configValues).forEach((key) => delete configValues[key])
    activePlugin = {
      uploader: 'test-uploader',
      transformer: 'test-transformer'
    }
    uninstallMock.mockResolvedValue({
      success: true,
      body: [pluginFullName]
    })
  })

  it('restores PicGo Cloud and the path transformer when disabling the active plugin', async () => {
    configValues['picBed.uploader'] = 'test-uploader'
    configValues['picBed.current'] = 'test-uploader'
    configValues['picBed.transformer'] = 'test-transformer'

    const result = await invokePluginAction(IRPCActionType.DISABLE_PLUGIN)

    expect(saveConfigMock).toHaveBeenNthCalledWith(1, {
      'picBed.current': PICGO_CLOUD_UPLOADER_TYPE,
      'picBed.uploader': PICGO_CLOUD_UPLOADER_TYPE,
      'picBed.transformer': 'path'
    })
    expect(saveConfigMock).toHaveBeenNthCalledWith(2, {
      [`picgoPlugins.${pluginFullName}`]: false,
      needReload: true
    })
    expect(notifyAppConfigUpdatedMock).toHaveBeenCalledTimes(1)
    expect(result).toEqual({ success: true, data: pluginFullName })
  })

  it('restores PicGo Cloud when uninstalling the active uploader plugin', async () => {
    configValues['picBed.uploader'] = 'test-uploader'
    configValues['picBed.current'] = 'test-uploader'
    configValues['picBed.transformer'] = 'path'

    const result = await invokePluginAction(IRPCActionType.UNINSTALL_PLUGIN)

    expect(saveConfigMock).toHaveBeenNthCalledWith(1, {
      'picBed.current': PICGO_CLOUD_UPLOADER_TYPE,
      'picBed.uploader': PICGO_CLOUD_UPLOADER_TYPE
    })
    expect(uninstallMock).toHaveBeenCalledWith([pluginFullName])
    expect(unregisterPluginShortKeyMock).toHaveBeenCalledWith(pluginFullName)
    expect(saveConfigMock).toHaveBeenNthCalledWith(2, {
      needReload: true
    })
    expect(notifyAppConfigUpdatedMock).toHaveBeenCalledTimes(1)
    expect(result).toEqual({ success: true, data: pluginFullName })
  })

  it('preserves an explicitly configured SM.MS uploader while restoring an active transformer', async () => {
    configValues['picBed.uploader'] = 'smms'
    configValues['picBed.current'] = 'smms'
    configValues['picBed.transformer'] = 'test-transformer'

    await invokePluginAction(IRPCActionType.DISABLE_PLUGIN)

    expect(saveConfigMock).toHaveBeenNthCalledWith(1, {
      'picBed.transformer': 'path'
    })
    expect(saveConfigMock).toHaveBeenNthCalledWith(2, {
      [`picgoPlugins.${pluginFullName}`]: false,
      needReload: true
    })
  })
})

describe('plugins RPC installed README', () => {
  let tempBaseDir = ''

  beforeEach(async () => {
    tempBaseDir = await fs.mkdtemp(path.join(os.tmpdir(), 'picgo readme '))
    picgoBaseDir = tempBaseDir
  })

  afterEach(async () => {
    picgoBaseDir = '/tmp/picgo-test'
    await fs.remove(tempBaseDir)
  })

  it('returns the README with the file URL of the plugin package folder', async () => {
    const pluginDir = path.join(tempBaseDir, 'node_modules', pluginFullName)
    await fs.outputFile(path.join(pluginDir, 'README.md'), '<img src="./logo.webp">')

    const result = await invokePluginAction(IRPCActionType.GET_INSTALLED_PLUGIN_README)
    const expectedBaseUrl = `${pathToFileURL(pluginDir).href}/`

    expect(expectedBaseUrl).toContain('picgo%20readme%20')
    expect(result).toEqual({
      success: true,
      data: {
        content: '<img src="./logo.webp">',
        baseUrl: expectedBaseUrl
      }
    })
  })

  it('returns empty content but still the base URL when the plugin has no README', async () => {
    const result = await invokePluginAction(IRPCActionType.GET_INSTALLED_PLUGIN_README)

    expect(result).toEqual({
      success: true,
      data: {
        content: '',
        baseUrl: `${pathToFileURL(path.join(tempBaseDir, 'node_modules', pluginFullName)).href}/`
      }
    })
  })

  it.each([
    ['a path climbing out of node_modules', '../../../../etc'],
    ['an absolute path', '/etc'],
    ['a plugin that is not installed', 'picgo-plugin-not-installed']
  ])('returns nothing for %s', async (_label, fullName) => {
    installedPluginNames.add('../../../../etc')
    installedPluginNames.add('/etc')
    await fs.outputFile(path.join(tempBaseDir, 'node_modules', 'picgo-plugin-not-installed', 'README.md'), 'secret')

    try {
      const result = await invokePluginAction(IRPCActionType.GET_INSTALLED_PLUGIN_README, [fullName])

      expect(result).toEqual({ success: true, data: { content: '', baseUrl: '' } })
    } finally {
      installedPluginNames.delete('../../../../etc')
      installedPluginNames.delete('/etc')
    }
  })
})

describe('plugins RPC install', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    installMock.mockResolvedValue({ success: true, body: ['picgo-plugin-x'] })
  })

  it.each([
    'picgo-plugin-x',
    '@scope/picgo-plugin-x'
  ])('installs %s', async (fullName) => {
    installMock.mockResolvedValue({ success: true, body: [fullName] })

    const result = await invokePluginAction(IRPCActionType.INSTALL_PLUGIN, [fullName])

    expect(installMock).toHaveBeenCalledWith([fullName])
    expect(result).toEqual({ success: true, data: fullName })
  })

  it.each([
    ['a CLI flag', '--registry=https://evil.example/'],
    ['a git spec', 'picgo-plugin-x@git+https://evil.example/repo.git'],
    ['a file spec', 'picgo-plugin-x@file:../../evil'],
    ['a version spec', 'picgo-plugin-x@1.0.0'],
    ['a URL', 'https://evil.example/picgo-plugin-x.tgz'],
    ['a local folder', '/tmp/picgo-plugin-x'],
    ['a non-string', { name: 'picgo-plugin-x' }]
  ])('refuses %s without running npm', async (_label, fullName) => {
    const result = await invokePluginAction(IRPCActionType.INSTALL_PLUGIN, [fullName])

    expect(installMock).not.toHaveBeenCalled()
    expect(result).toMatchObject({ success: false })
  })
})
