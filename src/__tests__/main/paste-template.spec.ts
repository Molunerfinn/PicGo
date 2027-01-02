import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Lexer } from 'marked'
import { IPasteStyle } from '#/types/enum'
import { uploadNotifier } from '~/main/apis/app/uploader/uploadNotifier'
import pasteTemplate from '~/main/utils/pasteTemplate'

const mocks = vi.hoisted(() => ({
  getConfig: vi.fn(),
  handleCopyUrl: vi.fn()
}))

vi.mock('@core/picgo', () => ({ default: { getConfig: mocks.getConfig } }))
vi.mock('@core/picgo/logger', () => ({ default: {} }))
vi.mock('electron', () => ({}))
vi.mock('clip-filepaths', () => ({}))
vi.mock('~/main/i18n', () => ({ T: (key: string) => key }))
vi.mock('~/main/utils/common', async importOriginal => ({
  ...await importOriginal<typeof import('~/main/utils/common')>(),
  handleCopyUrl: mocks.handleCopyUrl,
  showNotification: vi.fn()
}))

const image = (name: string): ImgInfo => ({
  fileName: name,
  extname: '.png',
  imgUrl: `https://img.example/${name}`
})

const parse = (markdown: string) => Lexer.lexInline(markdown, { gfm: false })

describe('pasteTemplate', () => {
  beforeEach(() => {
    mocks.getConfig.mockReset()
    mocks.handleCopyUrl.mockClear()
  })

  it.each([false, true])('preserves unmatched parentheses in Markdown image destinations with URL encoding set to %s', encode => {
    mocks.getConfig.mockImplementation(key => key === 'settings.encodeOutputURL' ? encode : undefined)
    const items = ['photo(.png', 'photo).png', 'photo)(copy.png', 'photo%20v2).png'].map(image)
    const markdown = items.map(item => pasteTemplate(IPasteStyle.MARKDOWN, item, undefined))

    expect.soft(markdown[0]).toBe('![](<https://img.example/photo(.png>)')
    expect(markdown.map(parse)).toEqual(items.map(item => [
      expect.objectContaining({ type: 'image', href: item.imgUrl, text: '' })
    ]))
  })

  it.each(['photo.png', 'photo((v2)).png', 'photo%28v2%29.png', 'photo%20v2.png'])('keeps the existing Markdown output for %s', name => {
    mocks.getConfig.mockImplementation(key => key === 'settings.encodeOutputURL' ? true : undefined)
    const item = image(name)

    expect(pasteTemplate(IPasteStyle.MARKDOWN, item, undefined)).toBe(`![](${item.imgUrl})`)
  })

  it('still encodes a space in the output URL when configured', () => {
    mocks.getConfig.mockImplementation(key => key === 'settings.encodeOutputURL' ? true : undefined)
    const markdown = pasteTemplate(IPasteStyle.MARKDOWN, image('photo ).png'), undefined)

    expect(parse(markdown)).toEqual([
      expect.objectContaining({ type: 'image', href: 'https://img.example/photo%20).png', text: '' })
    ])
  })

  it.each([
    [IPasteStyle.MARKDOWN, '![](https://img.example/icon%402x.png)'],
    [IPasteStyle.HTML, '<img src="https://img.example/icon%402x.png"/>'],
    [IPasteStyle.URL, 'https://img.example/icon%402x.png'],
    [IPasteStyle.UBB, '[IMG]https://img.example/icon%402x.png[/IMG]'],
    [IPasteStyle.CUSTOM, 'https://img.example/icon%402x.png']
  ])('does not encode an already encoded URL again in %s output', (style, expected) => {
    mocks.getConfig.mockImplementation(key => key === 'settings.encodeOutputURL' ? true : undefined)

    expect(pasteTemplate(style, image('icon%402x.png'), undefined)).toBe(expected)
  })

  it('keeps parentheses in URL, HTML, UBB, and custom output', () => {
    const item = image('photo).png')

    expect(pasteTemplate(IPasteStyle.URL, item, undefined)).toBe('https://img.example/photo).png')
    expect(pasteTemplate(IPasteStyle.HTML, item, undefined)).toBe('<img src="https://img.example/photo).png"/>')
    expect(pasteTemplate(IPasteStyle.UBB, item, undefined)).toBe('[IMG]https://img.example/photo).png[/IMG]')
    expect(pasteTemplate(IPasteStyle.CUSTOM, item, '$fileName $url')).toBe('photo) https://img.example/photo).png')
  })

  it('replaces custom link placeholders in a single pass without expanding $ patterns', () => {
    const item: ImgInfo = {
      fileName: 'a$&b.png',
      extname: '.png',
      imgUrl: 'https://img.example/price$$100/$fileName.png'
    }

    expect(pasteTemplate(IPasteStyle.CUSTOM, item, '[$fileName]($url) $extName')).toBe(
      '[a$&b](https://img.example/price$$100/$fileName.png) .png'
    )
  })

  it('strips extname literally in custom links', () => {
    const emptyExt: ImgInfo = { fileName: 'cost$', extname: '', imgUrl: 'https://img.example/cost$' }
    const regexMetaExt: ImgInfo = { fileName: 'a.a+b', extname: '.a+b', imgUrl: 'https://img.example/a.a+b' }

    expect(pasteTemplate(IPasteStyle.CUSTOM, emptyExt, '$fileName')).toBe('cost$')
    expect(pasteTemplate(IPasteStyle.CUSTOM, regexMetaExt, '$fileName')).toBe('a')
  })

  it('copies one Markdown image per line in upload order', () => {
    const items = ['z.png', 'photo).png', 'photo(.png', 'a.png'].map(image)
    uploadNotifier.reportSuccess(items)

    expect(mocks.handleCopyUrl).toHaveBeenCalledTimes(1)
    const [[markdown]] = mocks.handleCopyUrl.mock.calls
    expect(String(markdown).split('\n').map(line => parse(line))).toEqual(items.map(item => [
      expect.objectContaining({ type: 'image', href: item.imgUrl, text: '' })
    ]))
  })
})
