import { describe, expect, it } from 'vitest'
import {
  buildPluginCdnBaseUrl,
  resolveOpenableReadmeLink,
  resolvePluginReadmeSrcset,
  resolvePluginReadmeUrl
} from '@/components/main/plugins/readme-urls'

const cdnBase = 'https://cdn.jsdelivr.net/npm/picgo-plugin-tinify@1.2.0/'
const localBase = 'file:///C:/Users/Foo%20Bar/.picgo/node_modules/picgo-plugin-tinify/'

describe('buildPluginCdnBaseUrl', () => {
  it('pins the version when it is known', () => {
    expect(buildPluginCdnBaseUrl('picgo-plugin-tinify', '1.2.0')).toBe(cdnBase)
  })

  it('falls back to the latest version when the version is missing', () => {
    expect(buildPluginCdnBaseUrl('picgo-plugin-tinify')).toBe('https://cdn.jsdelivr.net/npm/picgo-plugin-tinify/')
    expect(buildPluginCdnBaseUrl('picgo-plugin-tinify', '  ')).toBe('https://cdn.jsdelivr.net/npm/picgo-plugin-tinify/')
  })

  it('keeps the scope of scoped packages', () => {
    expect(buildPluginCdnBaseUrl('@demo/picgo-plugin-x', '0.1.0')).toBe('https://cdn.jsdelivr.net/npm/@demo/picgo-plugin-x@0.1.0/')
  })
})

describe('resolvePluginReadmeUrl', () => {
  it.each([
    ['./logo.webp', `${cdnBase}logo.webp`],
    ['logo.webp', `${cdnBase}logo.webp`],
    ['docs/a.png', `${cdnBase}docs/a.png`],
    ['/docs/a.png', `${cdnBase}docs/a.png`],
    ['docs/../logo.png', `${cdnBase}logo.png`],
    ['./README_CN.md#usage', `${cdnBase}README_CN.md#usage`],
    ['./a.png?raw=true', `${cdnBase}a.png?raw=true`],
    ['  ./logo.webp  ', `${cdnBase}logo.webp`]
  ])('resolves %s against a jsDelivr base', (input, expected) => {
    expect(resolvePluginReadmeUrl(input, cdnBase)).toBe(expected)
  })

  it('resolves against a local Windows package folder with spaces', () => {
    expect(resolvePluginReadmeUrl('./logo.webp', localBase)).toBe(`${localBase}logo.webp`)
    expect(resolvePluginReadmeUrl('docs/a.png', localBase)).toBe(`${localBase}docs/a.png`)
  })

  it('encodes spaces in the relative path', () => {
    expect(resolvePluginReadmeUrl('./my logo.png', cdnBase)).toBe(`${cdnBase}my%20logo.png`)
    expect(resolvePluginReadmeUrl('./my%20logo.png', cdnBase)).toBe(`${cdnBase}my%20logo.png`)
    expect(resolvePluginReadmeUrl('./my logo.png', localBase)).toBe(`${localBase}my%20logo.png`)
  })

  it('accepts a base without a trailing slash', () => {
    expect(resolvePluginReadmeUrl('./logo.webp', cdnBase.slice(0, -1))).toBe(`${cdnBase}logo.webp`)
  })

  it.each([
    '../x.png',
    'docs/../../x.png',
    '%2e%2e/x.png',
    '/../x.png'
  ])('does not let %s climb out of the package root', (input) => {
    expect(resolvePluginReadmeUrl(input, cdnBase)).toBeNull()
    expect(resolvePluginReadmeUrl(input, localBase)).toBeNull()
  })

  it.each([
    'https://example.com/a.png',
    'http://example.com/a.png',
    'HTTPS://example.com/a.png',
    'data:image/png;base64,AAAA',
    'mailto:someone@example.com',
    'file:///etc/passwd',
    'javascript:alert(1)',
    '//cdn.example.com/a.png',
    '#anchor',
    '#',
    '',
    '   '
  ])('leaves %s unchanged', (input) => {
    expect(resolvePluginReadmeUrl(input, cdnBase)).toBeNull()
    expect(resolvePluginReadmeUrl(input, localBase)).toBeNull()
  })

  it('rejects inputs the URL parser would turn into another origin', () => {
    expect(resolvePluginReadmeUrl('\\\\evil.example.com\\a.png', cdnBase)).toBeNull()
    expect(resolvePluginReadmeUrl('java\nscript:alert(1)', cdnBase)).toBeNull()
  })

  it('returns null for an invalid base', () => {
    expect(resolvePluginReadmeUrl('./logo.webp', 'not a url')).toBeNull()
  })
})

describe('resolvePluginReadmeSrcset', () => {
  it('resolves every candidate and keeps descriptors', () => {
    expect(resolvePluginReadmeSrcset('./logo.png 1x, ./logo@2x.png 2x', localBase)).toBe(
      `${localBase}logo.png 1x, ${localBase}logo@2x.png 2x`
    )
  })

  it('handles candidates without spaces or descriptors', () => {
    expect(resolvePluginReadmeSrcset('a.png 1x,b.png 2x', cdnBase)).toBe(`${cdnBase}a.png 1x, ${cdnBase}b.png 2x`)
    expect(resolvePluginReadmeSrcset('a.png, b.png 480w', cdnBase)).toBe(`${cdnBase}a.png, ${cdnBase}b.png 480w`)
    expect(resolvePluginReadmeSrcset('./dark.png', cdnBase)).toBe(`${cdnBase}dark.png`)
  })

  it('leaves the value alone when any candidate is not relative', () => {
    expect(resolvePluginReadmeSrcset('./a.png 1x, https://example.com/b.png 2x', localBase)).toBeNull()
    expect(resolvePluginReadmeSrcset('./a.png 1x, file:///etc/b.png 2x', localBase)).toBeNull()
    expect(resolvePluginReadmeSrcset('../a.png', localBase)).toBeNull()
    expect(resolvePluginReadmeSrcset('  ', localBase)).toBeNull()
  })
})

describe('resolveOpenableReadmeLink', () => {
  it.each([
    ['https://cdn.jsdelivr.net/npm/picgo-plugin-tinify@1.2.0/README_CN.md', 'https://cdn.jsdelivr.net/npm/picgo-plugin-tinify@1.2.0/README_CN.md'],
    ['http://example.com', 'http://example.com/'],
    ['mailto:someone@example.com', 'mailto:someone@example.com']
  ])('opens %s', (input, expected) => {
    expect(resolveOpenableReadmeLink(input)).toBe(expected)
  })

  it.each([
    'file:///C:/Users/me/.picgo/node_modules/picgo-plugin-x/install.bat',
    'javascript:alert(1)',
    '../outside.md',
    './README_CN.md',
    '//example.com',
    '#usage',
    ''
  ])('does not open %s', (input) => {
    expect(resolveOpenableReadmeLink(input)).toBeNull()
  })
})
