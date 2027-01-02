import os from 'os'
import path from 'path'
import fs from 'fs-extra'
import type { IpcMainEvent } from 'electron'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { IToolboxItemCheckStatus, IToolboxItemType } from '~/universal/types/enum'

const testState = vi.hoisted(() => ({ storePath: '' }))

vi.mock('~/main/utils/env', () => ({
  get STORE_PATH () {
    return testState.storePath
  }
}))
vi.mock('~/main/i18n', () => ({ T: (key: string) => key }))
vi.mock('~/main/apis/core/datastore', () => ({ AlbumDB: {} }))

const commented = '{\n  // my uploader\n  "picBed": { "current": "smms" }\n}\n'

describe('config file checks (data.json)', () => {
  let configPath: string
  let backupPath: string

  beforeEach(async () => {
    testState.storePath = await fs.mkdtemp(path.join(os.tmpdir(), 'picgo-config-check-'))
    configPath = path.join(testState.storePath, 'data.json')
    backupPath = path.join(testState.storePath, 'data.bak.json')
    global.notificationList = []
    vi.resetModules()
  })

  afterEach(async () => {
    await fs.remove(testState.storePath)
  })

  const runDbChecker = async () => {
    const { dbChecker } = await import('~/main/apis/core/datastore/dbChecker')
    dbChecker()
  }

  it.each([
    ['a comment', commented],
    ['a trailing comma', '{ "picBed": { "current": "smms" }, }\n'],
    ['a BOM', '\uFEFF{ "picBed": { "current": "smms" } }\n']
  ])('keeps data.json with %s and backs it up', async (_, content) => {
    await fs.writeFile(configPath, content)

    await runDbChecker()

    expect(await fs.pathExists(configPath)).toBe(true)
    expect(await fs.readFile(configPath, 'utf-8')).toBe(content)
    expect(await fs.readFile(backupPath, 'utf-8')).toBe(content)
    expect(global.notificationList).toEqual([])
  })

  it('follows configPath from data.json with a comment', async () => {
    const customPath = path.join(testState.storePath, 'custom.json')
    await fs.writeFile(customPath, '{}')
    await fs.writeFile(configPath, `{\n  // synced config\n  "configPath": ${JSON.stringify(customPath)}\n}\n`)

    const { dbPathChecker } = await import('~/main/apis/core/datastore/dbChecker')

    expect(dbPathChecker()).toBe(customPath)
    expect(global.notificationList).toEqual([])
  })

  it('replaces a really broken data.json with a backup that has a comment', async () => {
    await fs.writeFile(configPath, '{"picBed":')
    await fs.writeFile(backupPath, commented)

    await runDbChecker()

    expect(await fs.readFile(configPath, 'utf-8')).toBe(commented)
    expect(global.notificationList).toContainEqual(expect.objectContaining({
      body: expect.stringContaining('TIPS_PICGO_CONFIG_FILE_BROKEN_WITH_BACKUP')
    }))
  })

  it('keeps valid JSON with a raw U+2028 inside a string', async () => {
    const content = '{ "note": "a\u2028b" }'
    await fs.writeFile(configPath, content)

    await runDbChecker()

    expect(await fs.readFile(configPath, 'utf-8')).toBe(content)
    expect(global.notificationList).toEqual([])
  })

  it('toolbox reports SUCCESS for data.json with a comment', async () => {
    await fs.writeFile(configPath, commented)
    const send = vi.fn()
    const event = { sender: { send } } as unknown as IpcMainEvent
    const { checkFileMap } = await import('~/main/events/rpc/routes/toolbox/checkFile')

    await checkFileMap[IToolboxItemType.IS_CONFIG_FILE_BROKEN](event)

    expect(send).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ status: IToolboxItemCheckStatus.SUCCESS })
    )
  })

  it('toolbox reads the proxy from data.json with a comment', async () => {
    await fs.writeFile(configPath, '{\n  // office proxy\n  "picBed": { "proxy": "not a url" }\n}\n')
    const send = vi.fn()
    const event = { sender: { send } } as unknown as IpcMainEvent
    const { checkProxyMap } = await import('~/main/events/rpc/routes/toolbox/checkProxy')

    await checkProxyMap[IToolboxItemType.HAS_PROBLEM_WITH_PROXY](event)

    expect(send).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ msg: 'TOOLBOX_CHECK_PROXY_PROXY_IS_NOT_CORRECT' })
    )
  })
})
