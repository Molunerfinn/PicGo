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
  function configWithPicGoCloud (picgoCloud: Record<string, unknown>): IConfig {
    return { settings: { picgoCloud } } as unknown as IConfig
  }

  it('keeps pageLocalCopy through normalization', () => {
    expect(normalizeSettingsConfig(configWithPicGoCloud({ pageLocalCopy: false })).picgoCloud).toEqual({ pageLocalCopy: false })
    expect(normalizeSettingsConfig(configWithPicGoCloud({ pageLocalCopy: true })).picgoCloud).toEqual({ pageLocalCopy: true })
  })

  it('copies only pageLocalCopy, so main-process-only Cloud fields are never re-saved from the renderer and no page list is kept locally', () => {
    const settings = normalizeSettingsConfig(configWithPicGoCloud({
      token: 'secret-token',
      encryptionMethod: 'sse',
      pageLocalCopy: false,
      recentPages: [{ path: '/notes/post.md' }]
    }))

    expect(settings.picgoCloud).toEqual({ pageLocalCopy: false })
  })

  it('defaults to writing a local copy', () => {
    expect(normalizeSettingsConfig({} as IConfig).picgoCloud).toEqual({ pageLocalCopy: true })
    expect(normalizeSettingsConfig(configWithPicGoCloud({ pageLocalCopy: 'yes' })).picgoCloud).toEqual({ pageLocalCopy: false })
  })
})
