import { beforeEach, describe, expect, it, vi } from 'vitest'
import { IPasteStyle } from '#/types/enum'

const mocks = vi.hoisted(() => ({
  configValues: {} as Record<string, unknown>,
  handleCopyUrlMock: vi.fn(),
  showNotificationMock: vi.fn()
}))

vi.mock('@core/picgo', () => ({
  default: {
    getConfig: (key: string) => mocks.configValues[key]
  }
}))

vi.mock('~/main/i18n', () => ({
  T: (key: string, args?: Record<string, unknown>) => args ? `${key}:${JSON.stringify(args)}` : key
}))

vi.mock('~/main/utils/pasteTemplate', () => ({
  default: (style: IPasteStyle, item: ImgInfo) => `${style}(${item.imgUrl ?? ''})`
}))

// handleCopyUrl itself honours `settings.autoCopyUrl`; the notifier only decides when and what to copy.
vi.mock('~/main/utils/common', () => ({
  handleCopyUrl: mocks.handleCopyUrlMock,
  showNotification: mocks.showNotificationMock
}))

const { uploadNotifier } = await import('../../main/apis/app/uploader/uploadNotifier')

const img = (name: string): ImgInfo => ({ imgUrl: `https://img.example/${name}`, fileName: name })

/** Resolves on a later macrotask, like an upload or a rename prompt answered over IPC. */
const later = async <T>(value: T, ms = 5): Promise<T> => await new Promise(resolve => setTimeout(() => resolve(value), ms))

/** Mimics `GuiApi.upload` / `uploadSelectedFilesWithInfo`: one upload call that reports its own results. */
const uploadCall = async (items: ImgInfo[], failed = 0, error?: unknown) => await uploadNotifier.runBatch(async () => {
  await later(null)
  uploadNotifier.reportFailure(failed, error)
  uploadNotifier.reportSuccess(items)
  return items
})

describe('uploadNotifier', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.keys(mocks.configValues).forEach(key => delete mocks.configValues[key])
    mocks.configValues['settings.pasteStyle'] = IPasteStyle.MARKDOWN
  })

  it('N=1: keeps the single-file notification and copies the one link', async () => {
    await uploadCall([img('a.png')])

    expect(mocks.handleCopyUrlMock).toHaveBeenCalledTimes(1)
    expect(mocks.handleCopyUrlMock).toHaveBeenCalledWith('markdown(https://img.example/a.png)')
    expect(mocks.showNotificationMock).toHaveBeenCalledTimes(1)
    expect(mocks.showNotificationMock).toHaveBeenCalledWith({ title: 'UPLOAD_SUCCEED', body: 'https://img.example/a.png' })
  })

  it('N>1 in one call: one summary notification and one clipboard write in input order', async () => {
    await uploadCall([img('a.png'), img('b.png'), img('c.png')])

    expect(mocks.handleCopyUrlMock).toHaveBeenCalledTimes(1)
    expect(mocks.handleCopyUrlMock).toHaveBeenCalledWith([
      'markdown(https://img.example/a.png)',
      'markdown(https://img.example/b.png)',
      'markdown(https://img.example/c.png)'
    ].join('\n'))
    expect(mocks.showNotificationMock).toHaveBeenCalledTimes(1)
    expect(mocks.showNotificationMock).toHaveBeenCalledWith({ title: 'UPLOAD_SUCCEED', body: 'UPLOAD_SUCCEED_COUNT:{"n":3}' })
  })

  it('N separate back-to-back calls in one batch (a page save, a plugin): one notification and one clipboard write at the end', async () => {
    mocks.configValues['settings.pasteStyle'] = IPasteStyle.URL
    await uploadNotifier.runBatch(async () => {
      for (const name of ['a.png', 'b.png', 'c.png']) {
        await uploadCall([img(name)])
        // Nothing is shown while the batch is still running.
        expect(mocks.showNotificationMock).not.toHaveBeenCalled()
        expect(mocks.handleCopyUrlMock).not.toHaveBeenCalled()
      }
    })

    expect(mocks.handleCopyUrlMock).toHaveBeenCalledTimes(1)
    expect(mocks.handleCopyUrlMock).toHaveBeenCalledWith('URL(https://img.example/a.png)\nURL(https://img.example/b.png)\nURL(https://img.example/c.png)')
    expect(mocks.showNotificationMock).toHaveBeenCalledTimes(1)
    expect(mocks.showNotificationMock).toHaveBeenCalledWith({ title: 'UPLOAD_SUCCEED', body: 'UPLOAD_SUCCEED_COUNT:{"n":3}' })
  })

  it('summarises successes and failures of a batch in one notification', async () => {
    await uploadNotifier.runBatch(async () => {
      await uploadCall([img('a.png')])
      await uploadCall([], 1, new Error('network down'))
      await uploadCall([img('b.png')], 1)
    })

    expect(mocks.handleCopyUrlMock).toHaveBeenCalledTimes(1)
    expect(mocks.handleCopyUrlMock).toHaveBeenCalledWith('markdown(https://img.example/a.png)\nmarkdown(https://img.example/b.png)')
    expect(mocks.showNotificationMock).toHaveBeenCalledTimes(1)
    expect(mocks.showNotificationMock).toHaveBeenCalledWith(expect.objectContaining({
      title: 'UPLOAD_PARTIALLY_FAILED',
      body: 'UPLOAD_PARTIALLY_FAILED_BODY:{"succeeded":2,"failed":2}',
      clickToCopy: true,
      copyContent: expect.stringContaining('network down')
    }))
  })

  it('shows one failure notification when everything in a batch failed, and copies nothing', async () => {
    await uploadNotifier.runBatch(async () => {
      await uploadCall([], 1, new Error('first'))
      await uploadCall([], 1, new Error('second'))
    })

    expect(mocks.handleCopyUrlMock).not.toHaveBeenCalled()
    expect(mocks.showNotificationMock).toHaveBeenCalledTimes(1)
    const [notification] = mocks.showNotificationMock.mock.calls[0]
    expect(notification.title).toBe('UPLOAD_FAILED')
    expect(notification.body).toContain('UPLOAD_FAILED_COUNT:{"n":2}')
    expect(notification.body).toContain('first')
  })

  it('outside a batch reports right away: an error as before, a failure without error stays silent', () => {
    uploadNotifier.reportFailure(1)
    expect(mocks.showNotificationMock).not.toHaveBeenCalled()

    uploadNotifier.reportFailure(1, new Error('boom'))
    expect(mocks.showNotificationMock).toHaveBeenCalledTimes(1)
    expect(mocks.showNotificationMock).toHaveBeenCalledWith(expect.objectContaining({ title: 'UPLOAD_FAILED', clickToCopy: true, body: expect.stringContaining('boom') }))

    uploadNotifier.reportSuccess([img('a.png')])
    expect(mocks.handleCopyUrlMock).toHaveBeenCalledWith('markdown(https://img.example/a.png)')
  })

  it('keeps separate user actions apart, even when they overlap', async () => {
    await Promise.all([uploadCall([img('a.png')]), uploadCall([img('b.png'), img('c.png')])])

    expect(mocks.showNotificationMock).toHaveBeenCalledTimes(2)
    expect(mocks.handleCopyUrlMock).toHaveBeenCalledTimes(2)
  })

  it('shows the "uploading" notification once per batch', async () => {
    const shown: boolean[] = []
    await uploadNotifier.runBatch(async () => {
      for (let i = 0; i < 3; i++) {
        await later(null)
        shown.push(uploadNotifier.shouldNotifyUploadStart())
      }
    })
    expect(shown).toEqual([true, false, false])
    expect(uploadNotifier.shouldNotifyUploadStart()).toBe(true)
  })

  it('shows nothing for a batch without uploads', async () => {
    await uploadNotifier.runBatch(async () => await later(null))
    expect(mocks.showNotificationMock).not.toHaveBeenCalled()
    expect(mocks.handleCopyUrlMock).not.toHaveBeenCalled()
  })

  it('returns exactly what the wrapped action returns, also when nested', async () => {
    const value = { saved: true }
    await expect(uploadNotifier.runBatch(async () => value)).resolves.toBe(value)
    await expect(uploadNotifier.runBatch(async () => undefined)).resolves.toBeUndefined()
    const items = [img('a.png')]
    await expect(uploadNotifier.runBatch(async () => await uploadCall(items))).resolves.toBe(items)
  })

  it('rethrows the same error, after reporting what was uploaded before it', async () => {
    const error = new Error('plugin failed')
    await expect(uploadNotifier.runBatch(async () => {
      uploadNotifier.reportSuccess([img('a.png')])
      await later(null)
      throw error
    })).rejects.toBe(error)
    expect(mocks.showNotificationMock).toHaveBeenCalledTimes(1)
    expect(mocks.handleCopyUrlMock).toHaveBeenCalledWith('markdown(https://img.example/a.png)')
  })
})
