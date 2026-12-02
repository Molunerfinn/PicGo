import { describe, expect, it } from 'vitest'
import { getPluginPackageBaseUrl } from '~/main/utils/pluginPackageBaseUrl'

describe('getPluginPackageBaseUrl', () => {
  it('turns a POSIX package folder into a file URL ending with a slash', () => {
    expect(getPluginPackageBaseUrl('/home/me/.picgo/node_modules/picgo-plugin-demo', { windows: false })).toBe(
      'file:///home/me/.picgo/node_modules/picgo-plugin-demo/'
    )
  })

  it('does not add a second trailing slash', () => {
    expect(getPluginPackageBaseUrl('/home/me/.picgo/node_modules/picgo-plugin-demo/', { windows: false })).toBe(
      'file:///home/me/.picgo/node_modules/picgo-plugin-demo/'
    )
  })

  it('uses forward slashes and a drive letter for Windows paths', () => {
    expect(getPluginPackageBaseUrl('C:\\Users\\me\\.picgo\\node_modules\\@demo\\picgo-plugin-x', { windows: true })).toBe(
      'file:///C:/Users/me/.picgo/node_modules/@demo/picgo-plugin-x/'
    )
  })

  it('percent-encodes spaces, # and % in the path', () => {
    expect(getPluginPackageBaseUrl('C:\\Users\\Foo Bar\\.picgo\\node_modules\\picgo-plugin-x', { windows: true })).toBe(
      'file:///C:/Users/Foo%20Bar/.picgo/node_modules/picgo-plugin-x/'
    )
    expect(getPluginPackageBaseUrl('/home/a b/#1/100%/picgo-plugin-x', { windows: false })).toBe(
      'file:///home/a%20b/%231/100%25/picgo-plugin-x/'
    )
  })

  it('gives a base that relative README paths resolve against', () => {
    const baseUrl = getPluginPackageBaseUrl('C:\\Users\\Foo Bar\\.picgo\\node_modules\\picgo-plugin-x', { windows: true })

    expect(new URL('./logo.webp', baseUrl).href).toBe('file:///C:/Users/Foo%20Bar/.picgo/node_modules/picgo-plugin-x/logo.webp')
  })
})
