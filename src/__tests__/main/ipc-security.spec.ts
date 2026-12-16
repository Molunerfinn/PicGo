import { EventEmitter } from 'events'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const RENDERER_BASE_URL = 'file:///app/dist_electron/renderer/index.html'

const mocks = vi.hoisted(() => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  return { handlers, emitter: null as EventEmitter | null }
})

vi.mock('electron', async () => {
  const { EventEmitter } = await import('events')
  const emitter = new EventEmitter()
  mocks.emitter = emitter
  return {
    ipcMain: {
      on: (channel: string, listener: (...args: unknown[]) => void) => emitter.on(channel, listener),
      removeListener: (channel: string, listener: (...args: unknown[]) => void) => emitter.removeListener(channel, listener),
      handle: (channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) => {
        mocks.handlers.set(channel, handler)
      },
      removeHandler: (channel: string) => {
        mocks.handlers.delete(channel)
      }
    }
  }
})

vi.mock('~/main/utils/env', () => ({
  getRendererBaseUrl: () => RENDERER_BASE_URL
}))

const { isTrustedIpcSender, trustedIpcMain } = await import('~/main/utils/ipcSecurity')

interface TestSenderEvent {
  senderFrame: { url: string } | null
}

const trustedEvent: TestSenderEvent = { senderFrame: { url: `${RENDERER_BASE_URL}#/main/dashboard` } }
const externalEvent: TestSenderEvent = { senderFrame: { url: 'https://evil.example/' } }
const localFileEvent: TestSenderEvent = { senderFrame: { url: 'file:///tmp/evil.html' } }
const goneFrameEvent: TestSenderEvent = { senderFrame: null }

const emit = (channel: string, event: TestSenderEvent, ...args: unknown[]) => {
  mocks.emitter?.emit(channel, event, ...args)
}

describe('isTrustedIpcSender', () => {
  it('trusts only PicGo renderer frames', () => {
    expect(isTrustedIpcSender(trustedEvent)).toBe(true)
    expect(isTrustedIpcSender(externalEvent)).toBe(false)
    expect(isTrustedIpcSender(localFileEvent)).toBe(false)
    expect(isTrustedIpcSender(goneFrameEvent)).toBe(false)
  })

  it('trusts the dev server origin in development', () => {
    expect(isTrustedIpcSender({ senderFrame: { url: 'http://localhost:5173/#/tray' } }, 'http://localhost:5173/')).toBe(true)
    expect(isTrustedIpcSender({ senderFrame: { url: 'http://localhost:5173.evil.example/' } }, 'http://localhost:5173/')).toBe(false)
  })
})

describe('trustedIpcMain', () => {
  beforeEach(() => {
    mocks.emitter?.removeAllListeners()
    mocks.handlers.clear()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('passes trusted messages to `on` listeners and drops untrusted ones', () => {
    const listener = vi.fn()
    trustedIpcMain.on('OPEN_URL', listener)

    emit('OPEN_URL', externalEvent, 'smb://attacker/share')
    emit('OPEN_URL', localFileEvent, 'smb://attacker/share')
    emit('OPEN_URL', goneFrameEvent, 'smb://attacker/share')
    expect(listener).not.toHaveBeenCalled()

    emit('OPEN_URL', trustedEvent, 'https://picgo.app/')
    expect(listener).toHaveBeenCalledWith(trustedEvent, 'https://picgo.app/')
  })

  it('keeps a `once` listener until a trusted message arrives', () => {
    const listener = vi.fn()
    trustedIpcMain.once('SHOW_INPUT_BOX', listener)

    emit('SHOW_INPUT_BOX', externalEvent, 'spoofed')
    expect(listener).not.toHaveBeenCalled()

    emit('SHOW_INPUT_BOX', trustedEvent, 'value')
    emit('SHOW_INPUT_BOX', trustedEvent, 'again')
    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener).toHaveBeenCalledWith(trustedEvent, 'value')
    expect(mocks.emitter?.listenerCount('SHOW_INPUT_BOX')).toBe(0)
  })

  it('removes listeners by the original function', () => {
    const listener = vi.fn()
    const onceListener = vi.fn()
    trustedIpcMain.on('RENAME_FILE_NAME1', listener)
    trustedIpcMain.once('RENAME_FILE_NAME1', onceListener)

    trustedIpcMain.removeListener('RENAME_FILE_NAME1', listener)
    trustedIpcMain.removeListener('RENAME_FILE_NAME1', onceListener)
    emit('RENAME_FILE_NAME1', trustedEvent, 'name')

    expect(listener).not.toHaveBeenCalled()
    expect(onceListener).not.toHaveBeenCalled()
    expect(mocks.emitter?.listenerCount('RENAME_FILE_NAME1')).toBe(0)
  })

  it('rejects `handle` calls from untrusted senders', async () => {
    const handler = vi.fn(async (_event: unknown, action: string) => `done:${action}`)
    trustedIpcMain.handle('RPC_ACTIONS', handler)
    const registered = mocks.handlers.get('RPC_ACTIONS')!

    await expect(registered(externalEvent, 'INSTALL_PLUGIN')).rejects.toThrow('untrusted sender')
    await expect(registered(goneFrameEvent, 'INSTALL_PLUGIN')).rejects.toThrow('untrusted sender')
    expect(handler).not.toHaveBeenCalled()

    await expect(registered(trustedEvent, 'GET_CONFIG')).resolves.toBe('done:GET_CONFIG')
    expect(handler).toHaveBeenCalledWith(trustedEvent, 'GET_CONFIG')

    trustedIpcMain.removeHandler('RPC_ACTIONS')
    expect(mocks.handlers.has('RPC_ACTIONS')).toBe(false)
  })
})
