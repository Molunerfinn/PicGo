import { AsyncLocalStorage } from 'node:async_hooks'
import util from 'util'
import picgo from '@core/picgo'
import { T } from '~/main/i18n'
import pasteTemplate from '~/main/utils/pasteTemplate'
import { handleCopyUrl, showNotification } from '~/main/utils/common'
import { IPasteStyle } from '#/types/enum'

/**
 * Result feedback of GUI uploads: the success/failure notification and the clipboard write.
 *
 * Feedback is grouped per upload batch. `runBatch` opens a batch for one user action; every upload that finishes inside
 * it (in any async continuation, also when the uploads are issued one file at a time, e.g. by PicGo-Core while saving a
 * page or by a plugin calling `guiApi.upload` in a loop) is collected, and when the action ends the batch shows ONE
 * notification and writes the clipboard ONCE with all links, in the order the uploads finished. Batches nest: an inner
 * `runBatch` joins the outer one. An upload outside any batch reports right away, as before.
 *
 * A scope is used instead of coalescing by time because a time window cannot tell "the same action" from "a slow next
 * file": rename prompts and large uploads can take longer than any window, and a window would delay the feedback of
 * every single upload.
 */
interface UploadBatch {
  succeeded: ImgInfo[]
  /** Paste text of each succeeded item, in the user's link format. */
  links: string[]
  failedCount: number
  /** Error details of failed uploads, for the failure notification. */
  errors: string[]
  /** Whether the "uploading" notification was shown in this batch already. */
  startNotified: boolean
}

const storage = new AsyncLocalStorage<UploadBatch>()

const createBatch = (): UploadBatch => ({
  succeeded: [],
  links: [],
  failedCount: 0,
  errors: [],
  startNotified: false
})

const toPasteText = (item: ImgInfo): string => {
  const pasteStyle = picgo.getConfig<IPasteStyle>('settings.pasteStyle') || IPasteStyle.MARKDOWN
  return pasteTemplate(pasteStyle, item, picgo.getConfig<string>('settings.customLink'))
}

const describeError = (error: unknown): string => {
  return util.format(error instanceof Error ? error.stack : error)
}

const flush = (batch: UploadBatch): void => {
  const succeededCount = batch.succeeded.length
  const failedCount = batch.failedCount

  if (succeededCount > 0) {
    // One clipboard write with every link, joined like PicGo always joined several links.
    handleCopyUrl(batch.links.join('\n'))
  }

  if (succeededCount > 0 && failedCount === 0) {
    showNotification({
      title: T('UPLOAD_SUCCEED'),
      body: succeededCount === 1
        ? batch.succeeded[0].imgUrl ?? ''
        : T('UPLOAD_SUCCEED_COUNT', { n: succeededCount })
    })
    return
  }

  if (succeededCount > 0) {
    const [firstError] = batch.errors
    showNotification({
      title: T('UPLOAD_PARTIALLY_FAILED'),
      body: T('UPLOAD_PARTIALLY_FAILED_BODY', { succeeded: succeededCount, failed: failedCount }),
      ...(firstError ? { clickToCopy: true, copyContent: firstError } : {})
    })
    return
  }

  if (failedCount > 0) {
    const [firstError] = batch.errors
    const body = failedCount === 1
      ? firstError ?? ''
      : [T('UPLOAD_FAILED_COUNT', { n: failedCount }), firstError].filter(Boolean).join('\n')
    showNotification({
      title: T('UPLOAD_FAILED'),
      body,
      clickToCopy: true,
      ...(firstError ? { copyContent: firstError } : {})
    })
  }
}

export const uploadNotifier = {
  /** Runs one user action; the uploads finished inside it get one notification and one clipboard write at the end. */
  async runBatch<T> (run: () => Promise<T>): Promise<T> {
    if (storage.getStore()) return await run()
    const batch = createBatch()
    try {
      return await storage.run(batch, run)
    } finally {
      flush(batch)
    }
  },
  /** Records uploaded items (in input order). Outside a batch the feedback is shown right away. */
  reportSuccess (items: ImgInfo[]): void {
    if (items.length === 0) return
    const batch = storage.getStore()
    const target = batch ?? createBatch()
    target.succeeded.push(...items)
    target.links.push(...items.map(toPasteText))
    if (!batch) flush(target)
  },
  /**
   * Records `count` inputs that failed to upload. Outside a batch, a failure with an error is shown right away (as it
   * always was) and one without an error stays silent.
   */
  reportFailure (count: number, error?: unknown): void {
    if (count <= 0) return
    const batch = storage.getStore()
    if (!batch) {
      if (error !== undefined) {
        flush({ ...createBatch(), failedCount: count, errors: [describeError(error)] })
      }
      return
    }
    batch.failedCount += count
    if (error !== undefined) batch.errors.push(describeError(error))
  },
  /** Whether to show the "uploading" notification: once per batch, or for every upload outside a batch. */
  shouldNotifyUploadStart (): boolean {
    const batch = storage.getStore()
    if (!batch) return true
    if (batch.startNotified) return false
    batch.startNotified = true
    return true
  }
}
