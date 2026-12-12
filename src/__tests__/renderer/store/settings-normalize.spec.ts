import { describe, expect, it } from 'vitest'
import type { IConfig } from 'picgo'
import { normalizeSettingsConfig } from '@/store/utils'

function configWithServer (server: Record<string, unknown>): IConfig {
  return { settings: { server } } as unknown as IConfig
}

describe('normalizeSettingsConfig — server', () => {
  it('keeps the saved server secret so the settings dialog can show it again', () => {
    const settings = normalizeSettingsConfig(configWithServer({
      host: '127.0.0.1',
      port: 36677,
      enable: true,
      secret: 'my-secret'
    }))

    expect(settings.server).toEqual({
      host: '127.0.0.1',
      port: 36677,
      enable: true,
      secret: 'my-secret'
    })
  })

  it('falls back to an empty secret when none is saved or the value is not a string', () => {
    expect(normalizeSettingsConfig(configWithServer({ host: '127.0.0.1', port: 36677, enable: true })).server.secret).toBe('')
    expect(normalizeSettingsConfig(configWithServer({ host: '127.0.0.1', port: 36677, enable: true, secret: 123 })).server.secret).toBe('')
  })
})

describe('normalizeSettingsConfig — picgoCloud', () => {
  const recentPage = {
    path: '/notes/post.md',
    userId: 'user-1',
    pageId: 'page-1',
    title: 'Hello',
    sourceType: 'markdown',
    savedAt: '2026-12-12T00:00:00.000Z',
    customTitle: 'My title',
    cover: './cover.png'
  }

  function configWithPicGoCloud (picgoCloud: Record<string, unknown>): IConfig {
    return { settings: { picgoCloud } } as unknown as IConfig
  }

  it('keeps pageLocalCopy and the recent pages list through normalization', () => {
    const settings = normalizeSettingsConfig(configWithPicGoCloud({
      token: 'secret-token',
      encryptionMethod: 'sse',
      pageLocalCopy: false,
      recentPages: [recentPage]
    }))

    expect(settings.picgoCloud).toEqual({
      pageLocalCopy: false,
      recentPages: [recentPage]
    })
  })

  it('never copies main-process-only Cloud fields into renderer state, so they are never re-saved from the renderer', () => {
    const settings = normalizeSettingsConfig(configWithPicGoCloud({ token: 'secret-token', encryptionMethod: 'sse' }))

    expect(Object.keys(settings.picgoCloud).sort()).toEqual(['pageLocalCopy', 'recentPages'])
  })

  it('defaults to writing a local copy and an empty list', () => {
    expect(normalizeSettingsConfig({} as IConfig).picgoCloud).toEqual({ pageLocalCopy: true, recentPages: [] })
    expect(normalizeSettingsConfig(configWithPicGoCloud({ pageLocalCopy: 'yes', recentPages: 'nope' })).picgoCloud).toEqual({
      pageLocalCopy: false,
      recentPages: []
    })
  })

  it('drops invalid and duplicate recent pages and fills missing optional fields', () => {
    const settings = normalizeSettingsConfig(configWithPicGoCloud({
      recentPages: [
        { path: '/site/index.html', userId: 'user-1', pageId: 'page-2' },
        recentPage,
        { ...recentPage, title: 'Duplicate' },
        { path: '/notes/no-user.md', pageId: 'page-3' },
        'not an entry'
      ]
    }))

    expect(settings.picgoCloud.recentPages).toEqual([
      {
        path: '/site/index.html',
        userId: 'user-1',
        pageId: 'page-2',
        title: '',
        sourceType: 'html',
        savedAt: '',
        customTitle: '',
        cover: ''
      },
      recentPage
    ])
  })
})
