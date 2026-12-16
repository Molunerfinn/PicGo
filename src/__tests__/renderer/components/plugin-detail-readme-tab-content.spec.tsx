// @vitest-environment jsdom

import { fireEvent, render } from '@testing-library/react'
import DOMPurify from 'dompurify'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key
  })
}))

vi.mock('@/utils/dataSender', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/dataSender')>()),
  openURL: vi.fn()
}))

import { PluginDetailReadmeTabContent } from '@/components/main/plugins/plugin-detail-readme-tab-content'
import {
  pluginReadmeStatus,
  type PluginDetailSelectedItem,
  type PluginReadmeState
} from '@/components/main/plugins/types'
import { openURL } from '@/utils/dataSender'

const README = [
  '<p align="center"><img src="./logo.webp" width="128" alt="picgo-plugin-tinify"></p>',
  '',
  '<picture><source srcset="./dark.png" media="(prefers-color-scheme: dark)"><img src="docs/light.png" alt="light"></picture>',
  '',
  '[中文说明](./README_CN.md) [Usage](#usage) [Outside](../outside.md) [Site](https://example.com/)',
  '',
  '![remote](https://example.com/remote.png) <img src="file:///etc/secret.png" alt="authored-file"> <a href="file:///C:/run.bat">run</a>'
].join('\n')

const localBaseUrl = 'file:///C:/Users/Foo%20Bar/.picgo/node_modules/picgo-plugin-tinify/'
const cdnBaseUrl = 'https://cdn.jsdelivr.net/npm/picgo-plugin-tinify@1.2.0/'

function createSelectedItem (overrides: Partial<PluginDetailSelectedItem> = {}): PluginDetailSelectedItem {
  return {
    name: 'tinify',
    fullName: 'picgo-plugin-tinify',
    description: 'Compress images with TinyPNG',
    author: 'someone',
    version: '1.2.0',
    logo: '',
    homepage: '',
    hasInstall: false,
    ...overrides
  }
}

function createReadmeState (overrides: Partial<PluginReadmeState> = {}): PluginReadmeState {
  return {
    status: pluginReadmeStatus.Ready,
    content: README,
    errorMessage: null,
    localBaseUrl: null,
    ...overrides
  }
}

function renderReadme (selectedItem: PluginDetailSelectedItem, readmeState: PluginReadmeState) {
  const { container } = render(
    <PluginDetailReadmeTabContent selectedItem={selectedItem} readmeState={readmeState} />
  )
  const article = container.querySelector('article')

  if (!article) {
    throw new Error('README article was not rendered')
  }

  const findImage = (alt: string) => article.querySelector(`img[alt="${alt}"]`)
  const findLink = (text: string) => Array.from(article.querySelectorAll('a')).find((link) => link.textContent === text)

  return { article, findImage, findLink }
}

describe('PluginDetailReadmeTabContent relative URLs', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads images from the local package folder and links to jsDelivr for an installed plugin', () => {
    const { article, findImage, findLink } = renderReadme(
      createSelectedItem({ hasInstall: true }),
      createReadmeState({ localBaseUrl })
    )

    expect(findImage('picgo-plugin-tinify')?.getAttribute('src')).toBe(`${localBaseUrl}logo.webp`)
    expect(findImage('light')?.getAttribute('src')).toBe(`${localBaseUrl}docs/light.png`)
    expect(article.querySelector('source')?.getAttribute('srcset')).toBe(`${localBaseUrl}dark.png`)
    expect(findLink('中文说明')?.getAttribute('href')).toBe(`${cdnBaseUrl}README_CN.md`)
  })

  it('resolves images and links against jsDelivr for a search result', () => {
    const { article, findImage, findLink } = renderReadme(createSelectedItem(), createReadmeState())

    expect(findImage('picgo-plugin-tinify')?.getAttribute('src')).toBe(`${cdnBaseUrl}logo.webp`)
    expect(findImage('light')?.getAttribute('src')).toBe(`${cdnBaseUrl}docs/light.png`)
    expect(article.querySelector('source')?.getAttribute('srcset')).toBe(`${cdnBaseUrl}dark.png`)
    expect(findLink('中文说明')?.getAttribute('href')).toBe(`${cdnBaseUrl}README_CN.md`)
  })

  it('uses the unversioned jsDelivr folder when the version is unknown', () => {
    const { findImage } = renderReadme(createSelectedItem({ version: '' }), createReadmeState())

    expect(findImage('picgo-plugin-tinify')?.getAttribute('src')).toBe(
      'https://cdn.jsdelivr.net/npm/picgo-plugin-tinify/logo.webp'
    )
  })

  it('leaves absolute, fragment and out-of-package URLs alone and still strips authored file: URLs', () => {
    const { findImage, findLink } = renderReadme(
      createSelectedItem({ hasInstall: true }),
      createReadmeState({ localBaseUrl })
    )

    expect(findImage('remote')?.getAttribute('src')).toBe('https://example.com/remote.png')
    expect(findLink('Site')?.getAttribute('href')).toBe('https://example.com/')
    expect(findLink('Usage')?.getAttribute('href')).toBe('#usage')
    expect(findLink('Outside')?.getAttribute('href')).toBe('../outside.md')
    expect(findImage('authored-file')?.hasAttribute('src')).toBe(false)
    expect(findLink('run')?.hasAttribute('href')).toBe(false)
  })

  it('opens only resolved web links when they are clicked', () => {
    const openURLMock = vi.mocked(openURL)
    const { findLink } = renderReadme(
      createSelectedItem({ hasInstall: true }),
      createReadmeState({ localBaseUrl })
    )

    fireEvent.click(findLink('中文说明')!)
    expect(openURLMock).toHaveBeenCalledWith(`${cdnBaseUrl}README_CN.md`)

    openURLMock.mockClear()
    fireEvent.click(findLink('Usage')!)
    fireEvent.click(findLink('Outside')!)
    fireEvent.click(findLink('run')!)
    expect(openURLMock).not.toHaveBeenCalled()
  })

  it('opens a middle-clicked web link in the browser instead of a new window', () => {
    const openURLMock = vi.mocked(openURL)
    openURLMock.mockClear()
    const { findLink } = renderReadme(createSelectedItem(), createReadmeState())
    const link = findLink('Site')!

    const middleClick = new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 })
    link.dispatchEvent(middleClick)
    expect(middleClick.defaultPrevented).toBe(true)
    expect(openURLMock).toHaveBeenCalledWith('https://example.com/')

    openURLMock.mockClear()
    const rightClick = new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 2 })
    link.dispatchEvent(rightClick)
    expect(rightClick.defaultPrevented).toBe(false)
    expect(openURLMock).not.toHaveBeenCalled()
  })

  it('strips forms, form controls, styles and link targets from the README', () => {
    const { article } = renderReadme(createSelectedItem(), createReadmeState({
      content: [
        '<form action="https://evil.example/"><input type="text" name="q"><button type="submit">Go</button><textarea></textarea><select><option>1</option></select></form>',
        '<button formaction="https://evil.example/">Click</button>',
        '<style>body { display: none }</style><meta http-equiv="refresh" content="0;url=https://evil.example/"><base href="https://evil.example/"><link rel="stylesheet" href="https://evil.example/x.css">',
        '<a href="https://example.com/" target="_blank">Popup</a>',
        '',
        '- [x] done'
      ].join('\n')
    }))

    for (const selector of ['form', 'button', 'textarea', 'select', 'style', 'meta', 'base', 'link', '[action]', '[formaction]', '[target]']) {
      expect(article.querySelector(selector)).toBeNull()
    }
    expect(article.querySelector('a[href="https://example.com/"]')?.textContent).toBe('Popup')
    // GFM task list checkboxes stay; without a form they cannot submit anything.
    expect(article.querySelector('input[type="checkbox"]')).not.toBeNull()
  })

  it('removes its DOMPurify hook after rendering', () => {
    renderReadme(createSelectedItem({ hasInstall: true }), createReadmeState({ localBaseUrl }))

    expect(DOMPurify.sanitize('<img src="./logo.webp">')).toBe('<img src="./logo.webp">')
  })
})
