import { shell, type WebContents } from 'electron'
import { getRendererBaseUrl } from '~/main/utils/env'
import { isSafeExternalUrl, isTrustedRendererUrl, WebUrlProtocols } from '#/utils/urlSecurity'

interface WindowSecurityOptions {
  rendererBaseUrl?: string
  platform?: string
  openExternal?: (url: string) => Promise<void>
}

/**
 * Keeps a PicGo window on PicGo's own pages, so the preload bridge is never handed to another site:
 * - navigating or redirecting the window anywhere else is cancelled; a web link the user followed (for example from plugin README or tips HTML) opens in the browser instead;
 * - `window.open`, middle-click and shift-click never create an Electron window; web links open in the browser;
 * - `<webview>` is never attached.
 */
export function applyWindowSecurity (webContents: WebContents, options: WindowSecurityOptions = {}) {
  const rendererBaseUrl = options.rendererBaseUrl ?? getRendererBaseUrl()
  const platform = options.platform ?? process.platform
  const openExternal = options.openExternal ?? ((url: string) => shell.openExternal(url))
  const isTrusted = (url: string) => isTrustedRendererUrl(url, rendererBaseUrl, platform)

  const openInBrowser = async (url: string) => {
    if (!isSafeExternalUrl(url, WebUrlProtocols)) {
      return
    }
    try {
      await openExternal(url)
    } catch (e) {
      console.error(`[window] failed to open ${url} in the browser`, e)
    }
  }

  webContents.on('will-navigate', async (event) => {
    if (isTrusted(event.url)) {
      return
    }
    event.preventDefault()
    await openInBrowser(event.url)
  })

  webContents.on('will-redirect', (event) => {
    if (!isTrusted(event.url)) {
      event.preventDefault()
    }
  })

  webContents.setWindowOpenHandler(({ url }) => {
    // Errors are already logged inside.
    openInBrowser(url)
    return { action: 'deny' }
  })

  webContents.on('will-attach-webview', (event) => {
    event.preventDefault()
  })
}
