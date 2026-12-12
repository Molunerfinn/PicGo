import { EventEmitter } from 'node:events'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { IpcMainInvokeEvent } from 'electron'
import {
  IBuildInEvent,
  PageAssetKind,
  PageError,
  PageErrorCode,
  PageFileStatus,
  PageSourceType,
  PageStatus,
  PageUploadStage,
  type IPageInfo,
  type IPageSaveResult,
  type IPageScanResult
} from 'picgo'
import { IRPCActionType } from '~/universal/types/enum'
import {
  IPicGoCloudPageErrorCode,
  IPicGoCloudPageFileStatus,
  IPicGoCloudPageSourceType,
  IPicGoCloudPageStatus,
  IPicGoCloudPageUploadStage,
  PICGO_CLOUD_PAGE_LIST_LIMIT
} from '#/types/cloudPage'

const emitter = new EventEmitter()
const configValues: Record<string, unknown> = {}
const getConfigMock = vi.fn((key: string) => configValues[key])
const saveConfigMock = vi.fn((patch: Record<string, unknown>) => {
  Object.assign(configValues, patch)
})

const pageMock: {
  getAccess: ReturnType<typeof vi.fn>
  scan: ReturnType<typeof vi.fn>
  save: ReturnType<typeof vi.fn>
  getStatus: ReturnType<typeof vi.fn>
  publish: ReturnType<typeof vi.fn>
  withdraw: ReturnType<typeof vi.fn>
  list: ReturnType<typeof vi.fn>
  bind: ReturnType<typeof vi.fn>
  publishPage: ReturnType<typeof vi.fn>
  withdrawPage: ReturnType<typeof vi.fn>
} = {
  getAccess: vi.fn(),
  scan: vi.fn(),
  save: vi.fn(),
  getStatus: vi.fn(),
  publish: vi.fn(),
  withdraw: vi.fn(),
  list: vi.fn(),
  bind: vi.fn(),
  publishPage: vi.fn(),
  withdrawPage: vi.fn()
}

// The app's GUI upload API, the same object plugins receive as `guiApi`.
const guiUploadMock = vi.fn()
const guiApiMock = { upload: guiUploadMock }

// The uploads of one page save form one notifier batch: one notification and one clipboard write per save.
const batchState = { depth: 0 }
const runBatchMock = vi.fn(async <T>(run: () => Promise<T>): Promise<T> => {
  batchState.depth += 1
  try {
    return await run()
  } finally {
    batchState.depth -= 1
  }
})

vi.mock('apis/app/uploader/uploadNotifier', () => ({
  uploadNotifier: { runBatch: runBatchMock }
}))

vi.mock('apis/gui', () => ({
  default: {
    getInstance: () => guiApiMock
  }
}))

vi.mock('@core/picgo', () => ({
  default: {
    getConfig: getConfigMock,
    saveConfig: saveConfigMock,
    on: (event: string, listener: (...args: unknown[]) => void) => emitter.on(event, listener),
    removeListener: (event: string, listener: (...args: unknown[]) => void) => emitter.removeListener(event, listener),
    cloud: {
      page: pageMock
    }
  }
}))

vi.mock('@core/picgo/logger', () => ({
  default: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn()
  }
}))

vi.mock('electron', () => ({
  BrowserWindow: {
    fromWebContents: vi.fn(() => null)
  },
  dialog: {
    showOpenDialog: vi.fn()
  }
}))

vi.mock('~/main/i18n', () => ({
  T: (key: string) => key
}))


const MD_PATH = '/notes/post.md'
const USER_ID = 'user-1'

function createInvokeEvent () {
  const send = vi.fn()
  const event = {
    sender: {
      send,
      isDestroyed: () => false
    }
  } as unknown as IpcMainInvokeEvent
  return { event, send }
}

async function invoke (action: IRPCActionType, args: unknown[], event = createInvokeEvent().event) {
  const { cloudPageRouter } = await import('../../main/events/rpc/routes/cloudPage')
  const handler = cloudPageRouter.routes().get(action)
  expect(handler).toBeDefined()
  return await handler!(args, event)
}

function createPageInfo (overrides: Partial<IPageInfo> = {}): IPageInfo {
  return {
    id: 'page-1',
    sourceType: PageSourceType.Markdown,
    title: 'Hello',
    status: PageStatus.Draft,
    draftVersion: 2,
    publicationVersion: 0,
    lastPublishedDraftVersion: null,
    online: false,
    takenDown: false,
    hasUnpublishedChanges: true,
    publicUrl: null,
    updatedAt: '2026-12-12T00:00:00.000Z',
    previewUrl: 'https://cloud.picgo.app/pages/page-1/preview',
    draftUrl: 'https://cloud.picgo.app/pages/page-1',
    coverUrl: null,
    ...overrides
  }
}

function createSaveResult (overrides: Partial<IPageSaveResult> = {}): IPageSaveResult {
  const file = { path: '/notes/a.png', displayPath: './a.png', kind: PageAssetKind.Image, isCover: false, references: [] }
  return {
    markdownPath: MD_PATH,
    page: createPageInfo(),
    unchanged: false,
    localCopyPath: '/notes/post.picgo.md',
    coverUrl: null,
    uploaded: [{ ...file, url: 'https://img.example.com/a.png' }],
    cached: [],
    failed: [{ ...file, path: '/notes/b.png', displayPath: './b.png', reason: 'network error' }],
    missing: [],
    skipped: [],
    warnings: [],
    ...overrides
  }
}

describe('cloud page RPC', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    emitter.removeAllListeners()
    Object.keys(configValues).forEach(key => delete configValues[key])
    pageMock.getAccess.mockResolvedValue({ userId: USER_ID, pageAuthoringEnabled: true })
  })

  it('reports the page authoring access', async () => {
    expect(await invoke(IRPCActionType.PICGO_CLOUD_PAGE_GET_ACCESS, [])).toEqual({
      success: true,
      data: { userId: USER_ID, pageAuthoringEnabled: true }
    })
  })

  it('maps the scan result into plain objects', async () => {
    const scan: IPageScanResult = {
      markdownPath: MD_PATH,
      sourceType: PageSourceType.Markdown,
      suggestedTitle: 'Hello',
      inline: null,
      files: [{
        path: '/notes/a.png',
        displayPath: './a.png',
        kind: PageAssetKind.Image,
        status: PageFileStatus.Ready,
        size: 10,
        isCover: false,
        references: [{ scanner: 'markdown', syntax: 'markdown-image', rawPath: './a.png', line: 3, column: 3 }],
        cachedUrl: null
      }],
      coverUrl: null,
      uploader: { type: 'github', configId: 'c1', configName: 'Work' },
      warnings: [{ code: 'DYNAMIC_PATH', scanner: 'html', message: 'dynamic', file: 'app.js', line: 7 } as IPageScanResult['warnings'][number]]
    }
    pageMock.scan.mockResolvedValue(scan)

    const result = await invoke(IRPCActionType.PICGO_CLOUD_PAGE_SCAN, [MD_PATH, { cover: ' ./cover.png ' }])

    expect(pageMock.scan).toHaveBeenCalledWith(MD_PATH, { cover: './cover.png' })
    expect(result).toEqual({
      success: true,
      data: {
        path: MD_PATH,
        sourceType: IPicGoCloudPageSourceType.MARKDOWN,
        suggestedTitle: 'Hello',
        files: [{
          path: '/notes/a.png',
          displayPath: './a.png',
          kind: 'image',
          status: IPicGoCloudPageFileStatus.READY,
          size: 10,
          isCover: false,
          cachedUrl: null,
          referenceCount: 1
        }],
        inline: null,
        coverUrl: null,
        uploader: { type: 'github', configName: 'Work' },
        warnings: [{ code: 'DYNAMIC_PATH', message: 'dynamic', file: 'app.js', line: 7 }]
      }
    })
  })

  it('refuses files that are not Markdown or HTML without calling PicGo-Core', async () => {
    const result = await invoke(IRPCActionType.PICGO_CLOUD_PAGE_SCAN, ['/notes/photo.png'])

    expect(pageMock.scan).not.toHaveBeenCalled()
    expect(result).toEqual({
      success: false,
      error: 'PICGO_CLOUD_PAGE_ERROR_UNSUPPORTED_SOURCE',
      code: IPicGoCloudPageErrorCode.UNSUPPORTED_SOURCE
    })
  })

  it('saves with the approved files and forwards upload progress, without storing anything about the page locally', async () => {
    pageMock.save.mockImplementation(async () => {
      const file = { path: '/notes/a.png', displayPath: './a.png', kind: PageAssetKind.Image, isCover: false, references: [] }
      emitter.emit(IBuildInEvent.CLOUD_PAGE_UPLOAD_PROGRESS, { markdownPath: MD_PATH, file, index: 1, total: 2, stage: PageUploadStage.Uploaded, url: 'u' })
      // Progress of another file's save is not forwarded.
      emitter.emit(IBuildInEvent.CLOUD_PAGE_UPLOAD_PROGRESS, { markdownPath: '/elsewhere/x.md', file, index: 1, total: 1, stage: PageUploadStage.Uploading })
      return createSaveResult()
    })
    const { event, send } = createInvokeEvent()

    const result = await invoke(IRPCActionType.PICGO_CLOUD_PAGE_SAVE, [MD_PATH, {
      approvedFiles: ['/notes/a.png', '/notes/b.png'],
      title: '  My title ',
      cover: './cover.png',
      newPage: false,
      replaceCloudDraft: true
    }], event)

    expect(pageMock.save).toHaveBeenCalledWith(MD_PATH, {
      approvedFiles: ['/notes/a.png', '/notes/b.png'],
      cover: './cover.png',
      title: 'My title',
      newPage: false,
      replaceCloudDraft: true,
      guiApi: guiApiMock
    })
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith(IRPCActionType.PICGO_CLOUD_PAGE_UPLOAD_PROGRESS, {
      path: MD_PATH,
      file: '/notes/a.png',
      displayPath: './a.png',
      index: 1,
      total: 2,
      stage: IPicGoCloudPageUploadStage.UPLOADED,
      reason: null
    })
    expect(emitter.listenerCount(IBuildInEvent.CLOUD_PAGE_UPLOAD_PROGRESS)).toBe(0)

    expect(result.success).toBe(true)
    if (!result.success) return
    expect(result.data).toMatchObject({
      path: MD_PATH,
      unchanged: false,
      localCopyPath: '/notes/post.picgo.md',
      page: { id: 'page-1', status: IPicGoCloudPageStatus.DRAFT, hasUnpublishedChanges: true },
      uploaded: [{ displayPath: './a.png', url: 'https://img.example.com/a.png', reason: null }],
      failed: [{ displayPath: './b.png', url: null, reason: 'network error' }]
    })

    expect(saveConfigMock).not.toHaveBeenCalled()
  })

  it('uploads page assets through the GUI upload API, so each one is a normal GUI upload', async () => {
    guiUploadMock.mockResolvedValueOnce([{ origin: '/notes/a.png', imgUrl: 'https://img.example.com/a.png' }])
    // A cancelled rename or failed upload resolves with no result; PicGo-Core then reports that file as failed.
    guiUploadMock.mockResolvedValueOnce([])
    pageMock.save.mockImplementation(async (_path: string, options: { guiApi: { upload: (inputs: string[]) => Promise<unknown[]> } }) => {
      expect(batchState.depth).toBe(1)
      const first = await options.guiApi.upload(['/notes/a.png'])
      const second = await options.guiApi.upload(['/notes/b.png'])
      expect(first).toHaveLength(1)
      expect(second).toHaveLength(0)
      return createSaveResult()
    })

    const result = await invoke(IRPCActionType.PICGO_CLOUD_PAGE_SAVE, [MD_PATH, { approvedFiles: ['/notes/a.png', '/notes/b.png'] }])

    expect(runBatchMock).toHaveBeenCalledTimes(1)
    expect(guiUploadMock).toHaveBeenNthCalledWith(1, ['/notes/a.png'])
    expect(guiUploadMock).toHaveBeenNthCalledWith(2, ['/notes/b.png'])
    expect(result).toMatchObject({ success: true, data: { failed: [{ displayPath: './b.png', reason: 'network error' }] } })
  })

  it('returns the PageError code instead of the Hub api code', async () => {
    pageMock.save.mockRejectedValue(new PageError(PageErrorCode.DraftConflict, 'draft changed', { apiCode: 'CONFLICT', status: 409 }))

    const result = await invoke(IRPCActionType.PICGO_CLOUD_PAGE_SAVE, [MD_PATH, { approvedFiles: [] }])

    expect(result).toEqual({ success: false, error: 'draft changed', code: IPicGoCloudPageErrorCode.DRAFT_CONFLICT })
    expect(saveConfigMock).not.toHaveBeenCalled()
    expect(emitter.listenerCount(IBuildInEvent.CLOUD_PAGE_UPLOAD_PROGRESS)).toBe(0)
  })

  it('refuses a second operation on the same file while the first one runs', async () => {
    let finishSave: (value: IPageSaveResult) => void = () => {}
    pageMock.save.mockImplementation(async () => await new Promise<IPageSaveResult>((resolve) => {
      finishSave = resolve
    }))

    const first = invoke(IRPCActionType.PICGO_CLOUD_PAGE_SAVE, [MD_PATH, { approvedFiles: [] }])
    await vi.waitFor(() => expect(pageMock.save).toHaveBeenCalledTimes(1))
    const second = await invoke(IRPCActionType.PICGO_CLOUD_PAGE_PUBLISH, [MD_PATH])

    expect(second).toEqual({ success: false, error: 'PICGO_CLOUD_PAGE_ERROR_BUSY', code: IPicGoCloudPageErrorCode.BUSY })
    expect(pageMock.publish).not.toHaveBeenCalled()

    finishSave(createSaveResult())
    expect((await first).success).toBe(true)

    pageMock.publish.mockResolvedValue({ markdownPath: MD_PATH, page: createPageInfo({ status: PageStatus.Online, online: true }), cacheWindowSeconds: 60 })
    expect((await invoke(IRPCActionType.PICGO_CLOUD_PAGE_PUBLISH, [MD_PATH])).success).toBe(true)
  })

  it('publishes with ignoreLocalChanges and withdraws, keeping the file path when PicGo-Core reports none', async () => {
    const online = createPageInfo({ status: PageStatus.Online, online: true, hasUnpublishedChanges: false, publicUrl: 'https://p.picgo.app/x' })
    pageMock.publish.mockResolvedValue({ markdownPath: MD_PATH, page: online, cacheWindowSeconds: 60 })
    pageMock.withdraw.mockResolvedValue({ markdownPath: null, page: createPageInfo({ status: PageStatus.Offline }), cacheWindowSeconds: null })

    const published = await invoke(IRPCActionType.PICGO_CLOUD_PAGE_PUBLISH, [MD_PATH, { ignoreLocalChanges: true }])
    expect(pageMock.publish).toHaveBeenCalledWith(MD_PATH, { ignoreLocalChanges: true })
    expect(published).toMatchObject({ success: true, data: { page: { status: IPicGoCloudPageStatus.ONLINE, publicUrl: 'https://p.picgo.app/x' }, cacheWindowSeconds: 60 } })

    const withdrawn = await invoke(IRPCActionType.PICGO_CLOUD_PAGE_WITHDRAW, [MD_PATH])
    expect(pageMock.withdraw).toHaveBeenCalledWith(MD_PATH)
    expect(withdrawn).toMatchObject({ success: true, data: { path: MD_PATH, page: { status: IPicGoCloudPageStatus.OFFLINE } } })
  })

  it('reports the status with pending operations and local changes', async () => {
    pageMock.getStatus.mockResolvedValue({
      markdownPath: MD_PATH,
      page: createPageInfo(),
      pending: { action: 'publish', key: 'k', publicationVersion: 1 },
      draftChanged: true,
      localChanged: null
    })

    const result = await invoke(IRPCActionType.PICGO_CLOUD_PAGE_GET_STATUS, [MD_PATH])

    expect(result).toMatchObject({ success: true, data: { draftChanged: true, localChanged: null, hasPendingOperation: true } })
  })

  it('lists one page of cloud pages with a trimmed title search', async () => {
    pageMock.list.mockResolvedValue({
      items: [createPageInfo({ status: PageStatus.Online, online: true, publicUrl: 'https://p.picgo.app/x' })],
      total: 1,
      matchedTotal: 1,
      hasMore: false,
      pageLimit: 10,
      limit: PICGO_CLOUD_PAGE_LIST_LIMIT,
      offset: 0
    })

    const result = await invoke(IRPCActionType.PICGO_CLOUD_PAGE_LIST, [{ offset: 0, search: '  Hello  ' }])

    expect(pageMock.list).toHaveBeenCalledWith({ limit: PICGO_CLOUD_PAGE_LIST_LIMIT, offset: 0, search: 'Hello' })
    expect(result).toEqual({
      success: true,
      data: {
        items: [{
          id: 'page-1',
          sourceType: IPicGoCloudPageSourceType.MARKDOWN,
          title: 'Hello',
          status: IPicGoCloudPageStatus.ONLINE,
          online: true,
          hasUnpublishedChanges: true,
          draftVersion: 2,
          publicationVersion: 0,
          publicUrl: 'https://p.picgo.app/x',
          updatedAt: '2026-12-12T00:00:00.000Z'
        }],
        total: 1,
        matchedTotal: 1,
        hasMore: false,
        pageLimit: 10,
        limit: PICGO_CLOUD_PAGE_LIST_LIMIT,
        offset: 0
      }
    })
  })

  it('links a local file to an existing page', async () => {
    pageMock.bind.mockResolvedValue({ markdownPath: MD_PATH, page: createPageInfo(), pending: null, draftChanged: false, localChanged: null })

    const result = await invoke(IRPCActionType.PICGO_CLOUD_PAGE_BIND, [MD_PATH, 'page-1'])

    expect(pageMock.bind).toHaveBeenCalledWith(MD_PATH, 'page-1')
    expect(result).toMatchObject({ success: true, data: { path: MD_PATH, page: { id: 'page-1' }, localChanged: null } })
  })

  it('returns the source type mismatch of a bind', async () => {
    pageMock.bind.mockRejectedValue(new PageError(PageErrorCode.SourceTypeMismatch, 'mismatch'))

    const result = await invoke(IRPCActionType.PICGO_CLOUD_PAGE_BIND, [MD_PATH, 'page-1'])

    expect(result).toEqual({ success: false, error: 'mismatch', code: IPicGoCloudPageErrorCode.SOURCE_TYPE_MISMATCH })
  })

  it('publishes and withdraws by id with the expected versions', async () => {
    const online = createPageInfo({ status: PageStatus.Online, online: true })
    pageMock.publishPage.mockResolvedValue({ markdownPath: null, page: online, cacheWindowSeconds: 60 })
    pageMock.withdrawPage.mockResolvedValue({ markdownPath: null, page: createPageInfo({ status: PageStatus.Offline }), cacheWindowSeconds: null })

    const published = await invoke(IRPCActionType.PICGO_CLOUD_PAGE_PUBLISH_BY_ID, ['page-1', { expectedDraftVersion: 2, expectedPublicationVersion: 0 }])
    expect(pageMock.publishPage).toHaveBeenCalledWith('page-1', { expectedDraftVersion: 2, expectedPublicationVersion: 0 })
    expect(published).toMatchObject({ success: true, data: { page: { status: IPicGoCloudPageStatus.ONLINE }, cacheWindowSeconds: 60 } })

    const withdrawn = await invoke(IRPCActionType.PICGO_CLOUD_PAGE_WITHDRAW_BY_ID, ['page-1', { expectedPublicationVersion: 1 }])
    expect(pageMock.withdrawPage).toHaveBeenCalledWith('page-1', { expectedPublicationVersion: 1 })
    expect(withdrawn).toMatchObject({ success: true, data: { page: { status: IPicGoCloudPageStatus.OFFLINE }, cacheWindowSeconds: null } })
  })

  it('returns the PageError code of a publish by id and refuses a second one on the same page', async () => {
    let finish: (value: unknown) => void = () => {}
    pageMock.publishPage.mockImplementation(async () => await new Promise((resolve) => { finish = resolve }))

    const first = invoke(IRPCActionType.PICGO_CLOUD_PAGE_PUBLISH_BY_ID, ['page-1'])
    await vi.waitFor(() => expect(pageMock.publishPage).toHaveBeenCalledTimes(1))
    expect(await invoke(IRPCActionType.PICGO_CLOUD_PAGE_WITHDRAW_BY_ID, ['page-1'])).toMatchObject({ code: IPicGoCloudPageErrorCode.BUSY })
    finish({ markdownPath: null, page: createPageInfo(), cacheWindowSeconds: null })
    expect((await first).success).toBe(true)

    pageMock.publishPage.mockRejectedValue(new PageError(PageErrorCode.DraftConflict, 'draft changed', { apiCode: 'CONFLICT' }))
    expect(await invoke(IRPCActionType.PICGO_CLOUD_PAGE_PUBLISH_BY_ID, ['page-1', { expectedDraftVersion: 1 }])).toEqual({
      success: false,
      error: 'draft changed',
      code: IPicGoCloudPageErrorCode.DRAFT_CONFLICT
    })
  })
})
