/**
 * Logo file names PicGo looks for at a plugin package's root, in order of preference.
 * `logo.png` was the only supported name before; WebP comes first because it is the smallest.
 */
export const PluginLogoFileNames = ['logo.webp', 'logo.png', 'logo.jpg', 'logo.jpeg', 'logo.svg', 'logo.gif'] as const

const JSDELIVR_NPM_BASE = 'https://cdn.jsdelivr.net/npm'

/** The first logo URL to try for a plugin published on npm. */
export const getRemotePluginLogoUrl = (packageName: string): string => `${JSDELIVR_NPM_BASE}/${packageName}/${PluginLogoFileNames[0]}`

/**
 * When a logo URL fails to load, the URL of the next candidate file in the same folder, or
 * `undefined` when there is none left (or the URL is not a plugin logo URL).
 */
export const getNextPluginLogoUrl = (url: string): string | undefined => {
  const slash = url.lastIndexOf('/')
  if (slash < 0) {
    return undefined
  }
  const index = PluginLogoFileNames.findIndex(name => name === url.slice(slash + 1))
  if (index < 0 || index === PluginLogoFileNames.length - 1) {
    return undefined
  }
  return `${url.slice(0, slash + 1)}${PluginLogoFileNames[index + 1]}`
}
