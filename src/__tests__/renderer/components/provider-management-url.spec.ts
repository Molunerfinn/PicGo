import { describe, expect, it } from 'vitest'

import { buildVisibleProviderOptions, resolveCurrentSwitcherValue } from '@/components/main/dashboard/utils'
import {
  resolveManagementConfigValues,
  resolveProviderManagementUrl,
} from '@/components/main/providers/management-url'
import { defaultSettingsConfig } from '@/components/main/settings/utils'
import type { AppConfig } from '@/components/main/providers/types'

describe('resolveProviderManagementUrl', () => {
  it('returns the known management page for built-in uploaders', () => {
    expect(resolveProviderManagementUrl('smms')).toBe('https://s.ee/user/dashboard/')
    expect(resolveProviderManagementUrl('tcyun')).toBe('https://console.cloud.tencent.com/cos5/bucket')
    expect(resolveProviderManagementUrl('aliyun')).toBe('https://oss.console.aliyun.com/')
    expect(resolveProviderManagementUrl('qiniu')).toBe('https://portal.qiniu.com/kodo/bucket')
    expect(resolveProviderManagementUrl('upyun')).toBe('https://console.upyun.com/services/')
    expect(resolveProviderManagementUrl('imgur')).toBe('https://imgur.com/upload')
    expect(resolveProviderManagementUrl('picgo-cloud')).toBe('https://cloud.picgo.app')
  })

  it('derives the GitHub management page from the configured repo', () => {
    expect(resolveProviderManagementUrl('github', { repo: 'Molunerfinn/PicGo' }))
      .toBe('https://github.com/Molunerfinn/PicGo')
    expect(resolveProviderManagementUrl('github', { repo: '  owner/repo-name  ' }))
      .toBe('https://github.com/owner/repo-name')
  })

  it('offers no GitHub link without a plain owner/repo value', () => {
    expect(resolveProviderManagementUrl('github')).toBeUndefined()
    expect(resolveProviderManagementUrl('github', { repo: '' })).toBeUndefined()
    expect(resolveProviderManagementUrl('github', { repo: 'only-owner' })).toBeUndefined()
    expect(resolveProviderManagementUrl('github', { repo: 'https://github.com/owner/repo' })).toBeUndefined()
    expect(resolveProviderManagementUrl('github', { repo: '../etc/passwd' })).toBeUndefined()
    expect(resolveProviderManagementUrl('github', { repo: 42 })).toBeUndefined()
  })

  it('returns undefined for plugin uploaders without a known management page', () => {
    expect(resolveProviderManagementUrl('picgo-plugin-lsky')).toBeUndefined()
    expect(resolveProviderManagementUrl('weibo')).toBeUndefined()
  })
})

describe('resolveManagementConfigValues', () => {
  it('prefers the default config and falls back to the first config', () => {
    const configs = [
      { _id: 'a', repo: 'owner/first' },
      { _id: 'b', repo: 'owner/default' },
    ]

    expect(resolveManagementConfigValues(configs, 'b')?.repo).toBe('owner/default')
    expect(resolveManagementConfigValues(configs, 'missing')?.repo).toBe('owner/first')
    expect(resolveManagementConfigValues([], 'b')).toBeUndefined()
    expect(resolveManagementConfigValues(undefined, 'b')).toBeUndefined()
  })
})

describe('dashboard uploader options', () => {
  function createAppConfig(): AppConfig {
    return {
      picBed: {
        uploader: 'github',
        current: 'github',
        transformer: 'path',
        list: [
          { type: 'github', name: 'GitHub', visible: true },
          { type: 'smms', name: 'SM.MS', visible: true },
          { type: 'some-plugin', name: 'Plugin', visible: true },
        ],
      },
      uploader: {
        github: {
          defaultId: 'gh-1',
          configList: [
            { _id: 'gh-1', _configName: 'Default', _createdAt: 1, _updatedAt: 1, repo: 'owner/repo' },
          ],
        },
        smms: { defaultId: 'sm-1', configList: [{ _id: 'sm-1', _configName: 'Default', _createdAt: 1, _updatedAt: 1, token: 'x' }] },
        'some-plugin': { defaultId: '', configList: [] },
      },
      settings: defaultSettingsConfig,
      picgoPlugins: {},
      plugins: {},
      transformer: {},
      needReload: false,
    }
  }

  it('attaches management urls to visible provider options', () => {
    const options = buildVisibleProviderOptions([], createAppConfig())
    const byId = new Map(options.map((option) => [option.id, option]))

    expect(byId.get('github')?.managementUrl).toBe('https://github.com/owner/repo')
    expect(byId.get('smms')?.managementUrl).toBe('https://s.ee/user/dashboard/')
    expect(byId.get('some-plugin')?.managementUrl).toBeUndefined()
  })

  it('carries the active provider management url into the switcher value', () => {
    const appConfig = createAppConfig()
    const options = buildVisibleProviderOptions([], appConfig)
    const current = resolveCurrentSwitcherValue(options, appConfig)

    expect(current?.providerId).toBe('github')
    expect(current?.managementUrl).toBe('https://github.com/owner/repo')
  })
})
