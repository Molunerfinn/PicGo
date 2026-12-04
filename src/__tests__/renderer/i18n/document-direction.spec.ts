// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest'

import { syncDocumentLanguage } from '@/i18n'

describe('syncDocumentLanguage', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('dir')
    document.documentElement.lang = 'en'
  })

  it('sets rtl direction and the language for Arabic', () => {
    syncDocumentLanguage('ar')

    expect(document.documentElement.lang).toBe('ar')
    expect(document.documentElement.dir).toBe('rtl')
  })

  it('keeps rtl for region-tagged right-to-left languages', () => {
    syncDocumentLanguage('ar-EG')

    expect(document.documentElement.dir).toBe('rtl')
  })

  it('sets ltr direction for left-to-right languages', () => {
    syncDocumentLanguage('zh-CN')

    expect(document.documentElement.lang).toBe('zh-CN')
    expect(document.documentElement.dir).toBe('ltr')
  })

  it('switches back to ltr when leaving Arabic', () => {
    syncDocumentLanguage('ar')
    syncDocumentLanguage('en')

    expect(document.documentElement.dir).toBe('ltr')
  })
})
