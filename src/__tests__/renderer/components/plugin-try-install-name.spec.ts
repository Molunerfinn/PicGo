import { describe, expect, it } from 'vitest'

import { resolveTryInstallPluginName } from '@/components/main/plugins/utils'

describe('resolveTryInstallPluginName', () => {
  it('adds the picgo-plugin- prefix to a short name', () => {
    expect(resolveTryInstallPluginName('tinify')).toBe('picgo-plugin-tinify')
  })

  it('trims the query before deriving the name', () => {
    expect(resolveTryInstallPluginName('  tinify  ')).toBe('picgo-plugin-tinify')
  })

  it('keeps a full plugin name unchanged', () => {
    expect(resolveTryInstallPluginName('picgo-plugin-tinify')).toBe('picgo-plugin-tinify')
  })

  it('keeps a scoped plugin name unchanged', () => {
    expect(resolveTryInstallPluginName('@scope/picgo-plugin-x')).toBe('@scope/picgo-plugin-x')
  })

  it('accepts dots, dashes and underscores inside the name', () => {
    expect(resolveTryInstallPluginName('s3_uploader.v2-beta')).toBe('picgo-plugin-s3_uploader.v2-beta')
  })

  it.each([
    ['empty query', ''],
    ['whitespace only', '   '],
    ['bare prefix', 'picgo-plugin-'],
    ['inner space', 'tin ify'],
    ['uppercase', 'Tinify'],
    ['uppercase full name', 'picgo-plugin-Tinify'],
    ['CLI flag', '--global'],
    ['CLI flag after prefix', 'picgo-plugin---registry=http://evil'],
    ['relative path', './picgo-plugin-x'],
    ['parent path', '../picgo-plugin-x'],
    ['absolute path', '/tmp/picgo-plugin-x'],
    ['home path', '~/picgo-plugin-x'],
    ['windows path', 'C:\\picgo-plugin-x'],
    ['nested path', 'picgo-plugin-x/y'],
    ['tarball', 'picgo-plugin-x.tgz'],
    ['tar.gz tarball', 'picgo-plugin-x.tar.gz'],
    ['url', 'https://example.com/picgo-plugin-x'],
    ['git spec', 'github:user/picgo-plugin-x'],
    ['version spec', 'picgo-plugin-x@1.0.0'],
    ['scoped version spec', '@scope/picgo-plugin-x@latest'],
    ['scope without plugin prefix', '@scope/x'],
    ['empty scope', '@/picgo-plugin-x'],
    ['scope starting with dot', '@.scope/picgo-plugin-x'],
    ['leading dot in name', 'picgo-plugin-.x'],
    ['leading underscore in name', 'picgo-plugin-_x'],
    ['npm-rejected characters', "picgo-plugin-x!(*)'~"],
    ['non-ascii', 'tinify图床'],
    ['shell metacharacters', 'x;rm -rf'],
    ['too long', 'a'.repeat(214)]
  ])('rejects %s', (_label, query) => {
    expect(resolveTryInstallPluginName(query)).toBeNull()
  })
})
