import { describe, expect, it } from 'vitest'

import { getNextPluginLogoUrl, getRemotePluginLogoUrl, PluginLogoFileNames } from '../../../universal/utils/pluginLogo'

describe('universal/utils/pluginLogo', () => {
  it('prefers WebP and keeps PNG as the next choice', () => {
    expect(PluginLogoFileNames[0]).toBe('logo.webp')
    expect(PluginLogoFileNames[1]).toBe('logo.png')
  })

  it('builds the first jsDelivr logo URL for a package', () => {
    expect(getRemotePluginLogoUrl('picgo-plugin-tinify')).toBe('https://cdn.jsdelivr.net/npm/picgo-plugin-tinify/logo.webp')
    expect(getRemotePluginLogoUrl('@scope/picgo-plugin-x')).toBe('https://cdn.jsdelivr.net/npm/@scope/picgo-plugin-x/logo.webp')
  })

  it('walks through every candidate in order, then stops', () => {
    const seen: string[] = []
    let url: string | undefined = getRemotePluginLogoUrl('picgo-plugin-tinify')
    while (url) {
      seen.push(url.slice(url.lastIndexOf('/') + 1))
      url = getNextPluginLogoUrl(url)
    }
    expect(seen).toEqual([...PluginLogoFileNames])
  })

  it('works for local file URLs', () => {
    expect(getNextPluginLogoUrl('file:///Users/me/picgo/node_modules/picgo-plugin-x/logo.webp')).toBe('file:///Users/me/picgo/node_modules/picgo-plugin-x/logo.png')
  })

  it('returns undefined for URLs that are not plugin logos', () => {
    expect(getNextPluginLogoUrl('https://pics.molunerfinn.com/doc/picgo-logo.png')).toBeUndefined()
    expect(getNextPluginLogoUrl('')).toBeUndefined()
  })
})
