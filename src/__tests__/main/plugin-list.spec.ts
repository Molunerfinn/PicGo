import os from 'os'
import path from 'path'
import fs from 'fs-extra'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

type Listener = (event: { sender: { send: (...args: unknown[]) => void } }) => void

const pluginFullName = 'picgo-plugin-test'

const mocks = vi.hoisted(() => {
  const listeners = new Map<string, Listener>()
  const transformers = new Map<string, { config: () => { name: string, type: string }[] }>()
  const uploaders = new Map<string, { config: () => { name: string, type: string }[] }>()
  return {
    listeners,
    transformers,
    uploaders,
    dbPath: '',
    plugin: {} as { uploader?: string, transformer?: string }
  }
})

vi.mock('~/main/utils/ipcSecurity', () => ({
  trustedIpcMain: {
    on: vi.fn((channel: string, listener: Listener) => {
      mocks.listeners.set(channel, listener)
    }),
    handle: vi.fn()
  }
}))

vi.mock('@core/picgo', () => ({
  default: {
    getConfig: vi.fn(() => true),
    on: vi.fn(),
    pluginLoader: {
      getFullList: () => [pluginFullName],
      getPlugin: () => mocks.plugin
    },
    helper: {
      transformer: mocks.transformers,
      uploader: mocks.uploaders
    },
    log: {
      warn: vi.fn(),
      error: vi.fn()
    }
  }
}))

vi.mock('apis/core/datastore/dbChecker', () => ({ dbPathChecker: () => mocks.dbPath }))
vi.mock('electron', () => ({ shell: {}, clipboard: {} }))
vi.mock('apis/gui', () => ({ default: {} }))
vi.mock('apis/app/window/windowManager', () => ({ default: {} }))
vi.mock('apis/core/picgo/logger', () => ({ default: {} }))
vi.mock('apis/core/datastore', () => ({ AlbumDB: {} }))
vi.mock('~/main/utils/common', () => ({ showNotification: vi.fn() }))
vi.mock('~/main/utils/appConfigNotifier', () => ({ notifyAppConfigUpdated: vi.fn() }))
vi.mock('~/main/utils/pasteTemplate', () => ({ default: vi.fn() }))
vi.mock('~/main/i18n', () => ({ i18nManager: {}, T: (key: string) => key }))
vi.mock('~/main/events/rpc', () => ({ rpcServer: { start: vi.fn() } }))

const schema = (name: string) => ({ config: () => [{ name, type: 'input' }] })

describe('getPluginList IPC', () => {
  let baseDir = ''

  beforeAll(async () => {
    baseDir = await fs.mkdtemp(path.join(os.tmpdir(), 'picgo-plugin-list-'))
    mocks.dbPath = path.join(baseDir, 'data.json')
    await fs.outputJSON(path.join(baseDir, 'node_modules', pluginFullName, 'package.json'), {
      name: pluginFullName,
      version: '1.0.0',
      author: 'tester',
      description: 'test plugin'
    })
    mocks.transformers.set('my-transformer', schema('transformerField'))
    mocks.uploaders.set('my-uploader', schema('uploaderField'))
    const { default: picgoCoreIPC } = await import('~/main/events/picgoCoreIPC')
    picgoCoreIPC.listen()
  })

  afterAll(async () => {
    await fs.remove(baseDir)
  })

  const getPluginList = () => {
    const send = vi.fn()
    mocks.listeners.get('getPluginList')!({ sender: { send } })
    expect(send).toHaveBeenCalledWith('pluginList', expect.any(Array))
    return send.mock.calls[0][1] as IPicGoPlugin[]
  }

  it.each([
    { title: 'a transformer-only plugin', plugin: { transformer: 'my-transformer' }, uploaderFields: [] },
    { title: 'a plugin with differently named uploader and transformer', plugin: { uploader: 'my-uploader', transformer: 'my-transformer' }, uploaderFields: ['uploaderField'] }
  ])('sends each section its own config schema for $title', ({ plugin, uploaderFields }) => {
    mocks.plugin = plugin

    const [item] = getPluginList()

    expect(item.config.uploader.config.map((field: IPicGoPluginConfig) => field.name)).toEqual(uploaderFields)
    expect(item.config.transformer.config.map((field: IPicGoPluginConfig) => field.name)).toEqual(['transformerField'])
  })
})
