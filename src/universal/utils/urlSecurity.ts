/** Schemes for links that open in the user's browser. */
export const WebUrlProtocols: readonly string[] = ['http:', 'https:']

/** Schemes PicGo may hand to `shell.openExternal`. Any other scheme (`file:`, `smb:`, `javascript:`, app-registered protocols ...) could open or run local files or other apps. */
export const ExternalUrlProtocols: readonly string[] = ['http:', 'https:', 'mailto:']

/** Whether `url` is an absolute URL whose scheme is in `protocols`. */
export function isSafeExternalUrl (url: unknown, protocols: readonly string[] = ExternalUrlProtocols): url is string {
  if (typeof url !== 'string' || url.length === 0) {
    return false
  }

  try {
    return protocols.includes(new URL(url).protocol)
  } catch {
    return false
  }
}

const decodePathname = (pathname: string) => {
  try {
    return decodeURIComponent(pathname)
  } catch {
    return pathname
  }
}

/**
 * Whether `url` is one of PicGo's own renderer pages, given the URL the windows load (`rendererBaseUrl`):
 * - dev server (`http://localhost:5173`): any URL with the same origin;
 * - packaged app (`file:///.../renderer/index.html`): only that exact file, with any hash or query.
 *
 * Every other URL, including other local files, is untrusted. `platform` decides whether file paths compare case-insensitively (Windows).
 */
export function isTrustedRendererUrl (url: unknown, rendererBaseUrl: string, platform: string): boolean {
  if (typeof url !== 'string' || url.length === 0) {
    return false
  }

  let target: URL
  let base: URL

  try {
    target = new URL(url)
    base = new URL(rendererBaseUrl)
  } catch {
    return false
  }

  if (base.protocol === 'file:') {
    if (target.protocol !== 'file:' || target.host !== base.host) {
      return false
    }

    const targetPath = decodePathname(target.pathname)
    const basePath = decodePathname(base.pathname)

    return platform === 'win32'
      ? targetPath.toLowerCase() === basePath.toLowerCase()
      : targetPath === basePath
  }

  if (base.protocol === 'http:' || base.protocol === 'https:') {
    return target.origin === base.origin
  }

  return false
}

/** Command-line switch main passes to renderer processes (`webPreferences.additionalArguments`) so the preload script knows which URL is PicGo's own renderer. */
export const RENDERER_BASE_URL_ARG_PREFIX = '--picgo-renderer-base-url='

/** Reads the renderer base URL that main passed with `RENDERER_BASE_URL_ARG_PREFIX`; empty when missing. */
export function getRendererBaseUrlFromArgv (argv: readonly string[]): string {
  const arg = argv.find(item => item.startsWith(RENDERER_BASE_URL_ARG_PREFIX))
  return arg ? arg.slice(RENDERER_BASE_URL_ARG_PREFIX.length) : ''
}
