import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RENDERER_BASE_URL_ARG_PREFIX } from '#/utils/urlSecurity'

const exposeInMainWorld = vi.fn()

vi.mock('electron', () => ({
  contextBridge: { exposeInMainWorld },
  ipcRenderer: { send: vi.fn(), invoke: vi.fn(), on: vi.fn(), once: vi.fn(), removeListener: vi.fn(), removeAllListeners: vi.fn() },
  webFrame: { setVisualZoomLevelLimits: vi.fn() },
  webUtils: { getPathForFile: vi.fn() }
}))

const RENDERER_BASE_URL = 'file:///app/dist_electron/renderer/index.html'
const originalArgv = process.argv

const loadPreload = async (href: string, argv: string[]) => {
  vi.stubGlobal('window', { location: { href } })
  process.argv = argv
  vi.resetModules()
  await import('~/preload/index')
}

describe('preload bridge', () => {
  beforeEach(() => {
    exposeInMainWorld.mockClear()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    process.argv = originalArgv
    vi.unstubAllGlobals()
  })

  it('exposes bridgeApi to PicGo renderer pages', async () => {
    await loadPreload(`${RENDERER_BASE_URL}#/main/dashboard`, ['electron', `${RENDERER_BASE_URL_ARG_PREFIX}${RENDERER_BASE_URL}`])

    expect(exposeInMainWorld).toHaveBeenCalledWith('bridgeApi', expect.objectContaining({ ipc: expect.any(Object) }))
  })

  it.each([
    'https://evil.example/',
    'file:///tmp/evil.html',
    'data:text/html,hi'
  ])('does not expose bridgeApi to %s', async (href) => {
    await loadPreload(href, ['electron', `${RENDERER_BASE_URL_ARG_PREFIX}${RENDERER_BASE_URL}`])

    expect(exposeInMainWorld).not.toHaveBeenCalled()
  })

  it('does not expose bridgeApi when main did not say which page is trusted', async () => {
    await loadPreload(`${RENDERER_BASE_URL}#/main/dashboard`, ['electron'])

    expect(exposeInMainWorld).not.toHaveBeenCalled()
  })
})
