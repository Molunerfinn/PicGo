import { pathToFileURL } from 'url'

/**
 * Turns an installed plugin's package folder into a `file://` URL that ends with `/`, so the renderer can resolve README-relative paths against it with `new URL(relative, base)`.
 *
 * Same idea as `getLocalPluginLogo` in `picgoCoreIPC.ts` (local plugin files are loaded through `file://` in the renderer), but built with `pathToFileURL` instead of `'file://' + path`: Windows paths become `file:///C:/...` with forward slashes, and spaces, `#`, `%` and non-ASCII characters are percent-encoded instead of breaking the URL.
 *
 * `options.windows` only exists for tests; production uses the current platform.
 */
export function getPluginPackageBaseUrl (pluginDir: string, options?: { windows?: boolean }) {
  const href = pathToFileURL(pluginDir, options).href
  return href.endsWith('/') ? href : `${href}/`
}
