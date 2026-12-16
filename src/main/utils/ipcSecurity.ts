import { ipcMain, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'
import { getRendererBaseUrl } from '~/main/utils/env'
import { isTrustedRendererUrl } from '#/utils/urlSecurity'

/** The part of an IPC event used to tell who sent it; `IpcMainEvent` and `IpcMainInvokeEvent` both fit. */
interface IpcSenderEvent {
  senderFrame: { url: string } | null
}

type IpcListener = (event: IpcMainEvent, ...args: any[]) => void
type IpcInvokeHandler = (event: IpcMainInvokeEvent, ...args: any[]) => unknown

/**
 * Whether an IPC message comes from one of PicGo's own renderer pages. A frame that navigated somewhere else (or is gone, `senderFrame === null`) is not trusted, so a page that is not PicGo cannot reach main-process actions even if it got hold of the preload bridge.
 */
export function isTrustedIpcSender (event: IpcSenderEvent, rendererBaseUrl = getRendererBaseUrl()): boolean {
  return isTrustedRendererUrl(event.senderFrame?.url, rendererBaseUrl, process.platform)
}

const warnUntrustedSender = (channel: string, event: IpcSenderEvent) => {
  console.warn(`[ipc] blocked "${channel}" from untrusted sender: ${event.senderFrame?.url ?? 'unknown frame'}`)
}

// Original listener -> wrapped listeners registered for it, per channel, so `removeListener` keeps working with the original function.
const wrappedListeners = new Map<string, Map<IpcListener, IpcListener[]>>()

const rememberWrapped = (channel: string, listener: IpcListener, wrapped: IpcListener) => {
  const channelListeners = wrappedListeners.get(channel) ?? new Map<IpcListener, IpcListener[]>()
  channelListeners.set(listener, [...(channelListeners.get(listener) ?? []), wrapped])
  wrappedListeners.set(channel, channelListeners)
}

const takeWrapped = (channel: string, listener: IpcListener) => {
  const channelListeners = wrappedListeners.get(channel)
  const wrappedList = channelListeners?.get(listener)
  if (!channelListeners || !wrappedList?.length) {
    return undefined
  }
  const [wrapped, ...rest] = wrappedList
  if (rest.length > 0) {
    channelListeners.set(listener, rest)
  } else {
    channelListeners.delete(listener)
  }
  if (channelListeners.size === 0) {
    wrappedListeners.delete(channel)
  }
  return wrapped
}

/**
 * `ipcMain` with a sender check in front of every listener and handler: messages from frames that are not PicGo's own renderer pages are dropped (`on`/`once`) or rejected (`handle`). Register main-process IPC through this instead of `ipcMain`.
 */
export const trustedIpcMain = {
  on (channel: string, listener: IpcListener) {
    const wrapped: IpcListener = (event, ...args) => {
      if (!isTrustedIpcSender(event)) {
        warnUntrustedSender(channel, event)
        return
      }
      listener(event, ...args)
    }
    rememberWrapped(channel, listener, wrapped)
    ipcMain.on(channel, wrapped)
    return trustedIpcMain
  },
  /** Like `ipcMain.once`, but a blocked message does not use up the listener. */
  once (channel: string, listener: IpcListener) {
    const wrapped: IpcListener = (event, ...args) => {
      if (!isTrustedIpcSender(event)) {
        warnUntrustedSender(channel, event)
        return
      }
      trustedIpcMain.removeListener(channel, listener)
      listener(event, ...args)
    }
    rememberWrapped(channel, listener, wrapped)
    ipcMain.on(channel, wrapped)
    return trustedIpcMain
  },
  removeListener (channel: string, listener: IpcListener) {
    const wrapped = takeWrapped(channel, listener)
    if (wrapped) {
      ipcMain.removeListener(channel, wrapped)
    }
    return trustedIpcMain
  },
  handle (channel: string, handler: IpcInvokeHandler) {
    ipcMain.handle(channel, async (event, ...args) => {
      if (!isTrustedIpcSender(event)) {
        warnUntrustedSender(channel, event)
        throw new Error(`Blocked IPC "${channel}" from an untrusted sender`)
      }
      return await handler(event, ...args)
    })
  },
  removeHandler (channel: string) {
    ipcMain.removeHandler(channel)
  }
}
