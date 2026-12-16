import { describe, expect, it } from 'vitest'
import { isValidPluginPackageName } from '#/utils/pluginPackageName'

describe('isValidPluginPackageName', () => {
  it.each([
    'picgo-plugin-tinify',
    '@scope/picgo-plugin-x',
    'picgo-plugin-s3_uploader.v2-beta'
  ])('accepts %s', (name) => {
    expect(isValidPluginPackageName(name)).toBe(true)
  })

  it.each([
    ['CLI flag', '--registry=https://evil.example/'],
    ['flag after prefix', 'picgo-plugin---registry=https://evil.example/'],
    ['short name', 'tinify'],
    ['version spec', 'picgo-plugin-x@1.2.3'],
    ['git spec in version', 'picgo-plugin-x@git+https://evil.example/repo.git'],
    ['file spec in version', 'picgo-plugin-x@file:../../evil'],
    ['git shorthand', 'github:user/picgo-plugin-x'],
    ['URL', 'https://evil.example/picgo-plugin-x.tgz'],
    ['tarball', 'picgo-plugin-x.tgz'],
    ['absolute path', '/tmp/picgo-plugin-x'],
    ['windows path', 'C:\\picgo-plugin-x'],
    ['relative path', '../picgo-plugin-x'],
    ['nested path', 'picgo-plugin-x/../../y'],
    ['scope without plugin prefix', '@scope/x'],
    ['uppercase', 'picgo-plugin-X'],
    ['whitespace', 'picgo-plugin-x y'],
    ['too long', `picgo-plugin-${'a'.repeat(214)}`],
    ['non-string', ['picgo-plugin-x']],
    ['empty', '']
  ])('rejects %s', (_label, name) => {
    expect(isValidPluginPackageName(name)).toBe(false)
  })
})
