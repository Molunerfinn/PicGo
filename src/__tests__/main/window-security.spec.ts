import { EventEmitter } from 'events'
import type { WebContents } from 'electron'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  shell: { openExternal: vi.fn() }
}))

vi.mock('~/main/utils/env', () => ({
  getRendererBaseUrl: () => 'file:///app/dist_electron/renderer/index.html'
}))

const { applyWindowSecurity } = await import('~/main/apis/app/window/windowSecurity')

type WindowOpenHandler = (details: { url: string }) => { action: 'allow' | 'deny' }

class FakeWebContents extends EventEmitter {
  windowOpenHandler: WindowOpenHandler | null = null

  setWindowOpenHandler (handler: WindowOpenHandler) {
    this.windowOpenHandler = handler
  }
}

interface FakeNavigationEvent {
  url: string
  defaultPrevented: boolean
  preventDefault: () => void
}

const createEvent = (url = ''): FakeNavigationEvent => {
  const event: FakeNavigationEvent = {
    url,
    defaultPrevented: false,
    preventDefault: () => {
      event.defaultPrevented = true
    }
  }
  return event
}

const RENDERER_BASE_URL = 'file:///app/dist_electron/renderer/index.html'

describe('applyWindowSecurity', () => {
  let contents: FakeWebContents
  let openExternal: ReturnType<typeof vi.fn<(url: string) => Promise<void>>>

  beforeEach(() => {
    contents = new FakeWebContents()
    openExternal = vi.fn<(url: string) => Promise<void>>().mockResolvedValue(undefined)
    applyWindowSecurity(contents as unknown as WebContents, {
      rendererBaseUrl: RENDERER_BASE_URL,
      platform: 'darwin',
      openExternal
    })
  })

  const navigate = (eventName: 'will-navigate' | 'will-redirect', url: string) => {
    const event = createEvent(url)
    contents.emit(eventName, event)
    return event
  }

  it('lets the window move between its own pages', () => {
    expect(navigate('will-navigate', `${RENDERER_BASE_URL}#/main/plugins`).defaultPrevented).toBe(false)
    expect(navigate('will-redirect', `${RENDERER_BASE_URL}#/tray`).defaultPrevented).toBe(false)
    expect(openExternal).not.toHaveBeenCalled()
  })

  it('cancels navigation to a website and opens it in the browser instead', async () => {
    const event = navigate('will-navigate', 'https://evil.example/?q=1')

    expect(event.defaultPrevented).toBe(true)
    await vi.waitFor(() => expect(openExternal).toHaveBeenCalledWith('https://evil.example/?q=1'))
  })

  it.each([
    'file:///tmp/evil.html',
    'javascript:alert(1)',
    'smb://attacker/share',
    'data:text/html,<p>x</p>'
  ])('cancels navigation to %s without opening it anywhere', async (url) => {
    expect(navigate('will-navigate', url).defaultPrevented).toBe(true)
    await Promise.resolve()
    expect(openExternal).not.toHaveBeenCalled()
  })

  it('cancels redirects away from PicGo', () => {
    expect(navigate('will-redirect', 'https://evil.example/').defaultPrevented).toBe(true)
    expect(openExternal).not.toHaveBeenCalled()
  })

  it('never opens an Electron window; web links go to the browser', () => {
    expect(contents.windowOpenHandler?.({ url: 'https://example.com/' })).toEqual({ action: 'deny' })
    expect(openExternal).toHaveBeenCalledWith('https://example.com/')

    openExternal.mockClear()
    expect(contents.windowOpenHandler?.({ url: 'file:///etc/passwd' })).toEqual({ action: 'deny' })
    expect(contents.windowOpenHandler?.({ url: RENDERER_BASE_URL })).toEqual({ action: 'deny' })
    expect(openExternal).not.toHaveBeenCalled()
  })

  it('never attaches a webview', () => {
    const event = createEvent()
    contents.emit('will-attach-webview', event)
    expect(event.defaultPrevented).toBe(true)
  })
})
