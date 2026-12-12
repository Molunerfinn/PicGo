import path from 'path'
import fs from 'fs-extra'
import { BrowserWindow, dialog, type OpenDialogOptions } from 'electron'
import {
  IBuildInEvent,
  isPageError,
  type IPageFileResult,
  type IPageInfo,
  type IPageInlineFile,
  type IPageScanWarning,
  type IPageSummary,
  type IPageUploadProgress
} from 'picgo'
import picgo from '@core/picgo'
import logger from '@core/picgo/logger'
import { IRPCActionType } from '~/universal/types/enum'
import {
  IPicGoCloudPageChooseFileKind,
  IPicGoCloudPageErrorCode,
  IPicGoCloudPageFileKind,
  IPicGoCloudPageFileStatus,
  IPicGoCloudPageSourceType,
  IPicGoCloudPageStatus,
  IPicGoCloudPageUploadStage,
  PICGO_CLOUD_PAGE_COVER_EXTENSIONS,
  PICGO_CLOUD_PAGE_LIST_LIMIT,
  PICGO_CLOUD_PAGE_SOURCE_EXTENSIONS,
  type IPicGoCloudPageAccess,
  type IPicGoCloudPageByIdResult,
  type IPicGoCloudPageFileOutcome,
  type IPicGoCloudPageInfo,
  type IPicGoCloudPageInlineFile,
  type IPicGoCloudPageListQuery,
  type IPicGoCloudPageListResult,
  type IPicGoCloudPagePublicationResult,
  type IPicGoCloudPagePublishByIdOptions,
  type IPicGoCloudPagePublishOptions,
  type IPicGoCloudPageSaveOptions,
  type IPicGoCloudPageSaveResult,
  type IPicGoCloudPageScanOptions,
  type IPicGoCloudPageScanResult,
  type IPicGoCloudPageStatusResult,
  type IPicGoCloudPageSummary,
  type IPicGoCloudPageUploadProgress,
  type IPicGoCloudPageWarning,
  type IPicGoCloudPageWithdrawByIdOptions
} from '#/types/cloudPage'
import { isPicGoCloudPageSourceFile } from '#/utils/cloudPage'
import { T } from '~/main/i18n'
import { RPCRouter } from '../router'
import { fail, ok } from '../utils'

const cloudPageRouter = new RPCRouter()

/** Files with a Pages operation in progress, so the same file is never saved or published twice at once. */
const busyPaths = new Set<string>()

/** Result of `publishPage` / `withdrawPage`; the fields the app reads. */
interface IPageByIdOperationResult {
  page: IPageInfo
  cacheWindowSeconds?: number | null
}

/**
 * Publishing and withdrawing by page id (`ctx.cloud.page.publishPage` / `withdrawPage`) arrive in a newer PicGo-Core
 * than 3.3.0. Both are optional here and only used when the installed PicGo-Core has them.
 */
interface IPageByIdOperations {
  publishPage?: (pageId: string, options?: IPicGoCloudPagePublishByIdOptions) => Promise<IPageByIdOperationResult>
  withdrawPage?: (pageId: string, options?: IPicGoCloudPageWithdrawByIdOptions) => Promise<IPageByIdOperationResult>
}

const getPageByIdOperations = (): IPageByIdOperations => {
  // `getAccess` keeps the type from being all-optional, so the current PageService still type-checks against it.
  const operations: IPageByIdOperations & Pick<typeof picgo.cloud.page, 'getAccess'> = picgo.cloud.page
  return operations
}

const canPublishById = (): boolean => {
  const operations = getPageByIdOperations()
  return typeof operations.publishPage === 'function' && typeof operations.withdrawPage === 'function'
}

/** Pages with a publish or withdraw by id in progress. */
const busyPageIds = new Set<string>()

const toEnumValue = <E extends string>(values: Record<string, E>, value: unknown, fallback: E): E => {
  return Object.values(values).find(item => item === value) ?? fallback
}

const pageFail = <T>(error: unknown): IRPCResult<T> => {
  if (isPageError(error)) {
    // Branch on the stable PageErrorCode, not on the Hub `apiCode` that the generic `fail` prefers.
    logger.warn(`[PicGo Cloud][page] ${error.code}: ${error.message}`)
    return { success: false, error: error.message, code: error.code }
  }
  return fail(error)
}

const appFail = <T>(code: IPicGoCloudPageErrorCode, message: string): IRPCResult<T> => {
  return { success: false, error: message, code }
}

const toWarning = (warning: IPageScanWarning): IPicGoCloudPageWarning => ({
  code: warning.code,
  message: warning.message,
  file: warning.file ?? null,
  line: warning.line ?? null
})

const toPageInfo = (page: IPageInfo): IPicGoCloudPageInfo => ({
  id: page.id,
  sourceType: toEnumValue(IPicGoCloudPageSourceType, page.sourceType, IPicGoCloudPageSourceType.MARKDOWN),
  title: page.title,
  status: toEnumValue(IPicGoCloudPageStatus, page.status, IPicGoCloudPageStatus.DRAFT),
  online: page.online,
  hasUnpublishedChanges: page.hasUnpublishedChanges,
  draftVersion: page.draftVersion,
  publicationVersion: page.publicationVersion,
  previewUrl: page.previewUrl ?? null,
  draftUrl: page.draftUrl ?? null,
  publicUrl: page.publicUrl ?? null,
  updatedAt: page.updatedAt ?? null
})

const toPageSummary = (page: IPageSummary): IPicGoCloudPageSummary => ({
  id: page.id,
  sourceType: toEnumValue(IPicGoCloudPageSourceType, page.sourceType, IPicGoCloudPageSourceType.MARKDOWN),
  title: page.title,
  status: toEnumValue(IPicGoCloudPageStatus, page.status, IPicGoCloudPageStatus.DRAFT),
  online: page.online,
  hasUnpublishedChanges: page.hasUnpublishedChanges,
  draftVersion: page.draftVersion,
  publicationVersion: page.publicationVersion,
  publicUrl: page.publicUrl ?? null,
  updatedAt: page.updatedAt ?? null
})

const toStatusResult = (status: Awaited<ReturnType<typeof picgo.cloud.page.getStatus>>): IPicGoCloudPageStatusResult => ({
  path: status.markdownPath,
  page: toPageInfo(status.page),
  draftChanged: status.draftChanged,
  localChanged: status.localChanged,
  hasPendingOperation: status.pending !== null
})

const toPositiveInteger = (value: unknown, fallback: number): number => {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : fallback
}

const toFileOutcome = (file: IPageFileResult & { url?: string, reason?: string }): IPicGoCloudPageFileOutcome => ({
  path: file.path,
  displayPath: file.displayPath,
  kind: toEnumValue(IPicGoCloudPageFileKind, file.kind, IPicGoCloudPageFileKind.OTHER),
  isCover: file.isCover,
  url: file.url ?? null,
  reason: file.reason ?? null
})

const toInlineFiles = (files: IPageInlineFile[]): IPicGoCloudPageInlineFile[] => {
  return files.map(file => ({ displayPath: file.displayPath, size: file.size }))
}

const toProgress = (progress: IPageUploadProgress): IPicGoCloudPageUploadProgress => ({
  path: progress.markdownPath,
  file: progress.file.path,
  displayPath: progress.file.displayPath,
  index: progress.index,
  total: progress.total,
  stage: toEnumValue(IPicGoCloudPageUploadStage, progress.stage, IPicGoCloudPageUploadStage.UPLOADING),
  reason: progress.reason ?? null
})

/** The path as given and its real path, since PicGo-Core reports the resolved path of the file. */
const getPathAliases = async (filePath: string): Promise<Set<string>> => {
  const resolved = path.resolve(filePath)
  const real = await fs.realpath(resolved).catch(() => resolved)
  return new Set([filePath, resolved, real])
}

const requireSourceFile = (filePath: unknown): string | null => {
  return typeof filePath === 'string' && path.isAbsolute(filePath) && isPicGoCloudPageSourceFile(filePath) ? filePath : null
}

const unsupportedSource = <T>(): IRPCResult<T> => {
  return appFail(IPicGoCloudPageErrorCode.UNSUPPORTED_SOURCE, T('PICGO_CLOUD_PAGE_ERROR_UNSUPPORTED_SOURCE'))
}

/** Runs one Pages operation on a file, refusing a second one on the same file until the first ends. */
const withBusyPath = async <T>(filePath: string, run: () => Promise<IRPCResult<T>>): Promise<IRPCResult<T>> => {
  const key = path.resolve(filePath)
  if (busyPaths.has(key)) {
    return appFail(IPicGoCloudPageErrorCode.BUSY, T('PICGO_CLOUD_PAGE_ERROR_BUSY'))
  }
  busyPaths.add(key)
  try {
    return await run()
  } finally {
    busyPaths.delete(key)
  }
}

/** Runs a publish or withdraw by page id, unless PicGo-Core lacks it or the page is already busy. */
const runByIdOperation = async (
  pageId: unknown,
  run: (operations: IPageByIdOperations) => Promise<IPageByIdOperationResult | null>,
  label: string
): Promise<IRPCResult<IPicGoCloudPageByIdResult>> => {
  if (typeof pageId !== 'string' || pageId === '') {
    return appFail(IPicGoCloudPageErrorCode.INVALID_PAGE_ID, T('PICGO_CLOUD_PAGE_ERROR_UNKNOWN'))
  }
  if (!canPublishById()) {
    return appFail(IPicGoCloudPageErrorCode.UNSUPPORTED_OPERATION, T('PICGO_CLOUD_PAGE_ERROR_UNSUPPORTED_OPERATION'))
  }
  if (busyPageIds.has(pageId)) {
    return appFail(IPicGoCloudPageErrorCode.BUSY, T('PICGO_CLOUD_PAGE_ERROR_BUSY'))
  }
  busyPageIds.add(pageId)
  try {
    const result = await run(getPageByIdOperations())
    if (!result) {
      return appFail(IPicGoCloudPageErrorCode.UNSUPPORTED_OPERATION, T('PICGO_CLOUD_PAGE_ERROR_UNSUPPORTED_OPERATION'))
    }
    logger.info(`[PicGo Cloud][page][${label}-by-id] ${pageId}`)
    return ok({ page: toPageInfo(result.page), cacheWindowSeconds: result.cacheWindowSeconds ?? null })
  } catch (e) {
    return pageFail(e)
  } finally {
    busyPageIds.delete(pageId)
  }
}

const getDialogWindow = (sender: Electron.WebContents): BrowserWindow | null => {
  return BrowserWindow.fromWebContents(sender)
}

cloudPageRouter
  .add(IRPCActionType.PICGO_CLOUD_PAGE_GET_ACCESS, async () => {
    try {
      const access = await picgo.cloud.page.getAccess()
      const result: IPicGoCloudPageAccess = {
        userId: access.userId,
        pageAuthoringEnabled: access.pageAuthoringEnabled,
        canPublishById: canPublishById()
      }
      return ok(result)
    } catch (e) {
      return pageFail(e)
    }
  })
  .add(IRPCActionType.PICGO_CLOUD_PAGE_CHOOSE_FILE, async (args, event) => {
    try {
      const [kind] = args as [IPicGoCloudPageChooseFileKind | undefined]
      const isCover = kind === IPicGoCloudPageChooseFileKind.COVER
      const options: OpenDialogOptions = {
        title: isCover ? T('PICGO_CLOUD_PAGE_CHOOSE_COVER') : T('PICGO_CLOUD_PAGE_CHOOSE_FILE'),
        properties: ['openFile'],
        filters: isCover
          ? [{ name: T('PICGO_CLOUD_PAGE_FILE_FILTER_IMAGE'), extensions: [...PICGO_CLOUD_PAGE_COVER_EXTENSIONS] }]
          : [{
            name: T('PICGO_CLOUD_PAGE_FILE_FILTER_SOURCE'),
            extensions: PICGO_CLOUD_PAGE_SOURCE_EXTENSIONS.map(extension => extension.slice(1))
          }]
      }
      const window = getDialogWindow(event.sender)
      const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
      const [filePath] = result.filePaths
      return ok(result.canceled || !filePath ? null : filePath)
    } catch (e) {
      return fail(e)
    }
  })
  .add(IRPCActionType.PICGO_CLOUD_PAGE_SCAN, async (args) => {
    const [rawPath, options] = args as [unknown, IPicGoCloudPageScanOptions | undefined]
    const filePath = requireSourceFile(rawPath)
    if (!filePath) return unsupportedSource()
    try {
      const cover = options?.cover?.trim()
      const scan = await picgo.cloud.page.scan(filePath, cover ? { cover } : {})
      const result: IPicGoCloudPageScanResult = {
        path: scan.markdownPath,
        sourceType: toEnumValue(IPicGoCloudPageSourceType, scan.sourceType, IPicGoCloudPageSourceType.MARKDOWN),
        suggestedTitle: scan.suggestedTitle,
        files: scan.files.map(file => ({
          path: file.path,
          displayPath: file.displayPath,
          kind: toEnumValue(IPicGoCloudPageFileKind, file.kind, IPicGoCloudPageFileKind.OTHER),
          status: toEnumValue(IPicGoCloudPageFileStatus, file.status, IPicGoCloudPageFileStatus.UNSUPPORTED),
          size: file.size,
          isCover: file.isCover,
          cachedUrl: file.cachedUrl,
          referenceCount: file.references.length
        })),
        inline: scan.inline
          ? {
            stylesheets: toInlineFiles(scan.inline.stylesheets),
            scripts: toInlineFiles(scan.inline.scripts),
            modules: toInlineFiles(scan.inline.modules),
            fonts: toInlineFiles(scan.inline.fonts),
            dataFiles: toInlineFiles(scan.inline.dataFiles)
          }
          : null,
        coverUrl: scan.coverUrl,
        uploader: { type: scan.uploader.type, configName: scan.uploader.configName },
        warnings: scan.warnings.map(toWarning)
      }
      return ok(result)
    } catch (e) {
      return pageFail(e)
    }
  })
  .add(IRPCActionType.PICGO_CLOUD_PAGE_SAVE, async (args, event) => {
    const [rawPath, options] = args as [unknown, IPicGoCloudPageSaveOptions]
    const filePath = requireSourceFile(rawPath)
    if (!filePath) return unsupportedSource()

    return await withBusyPath(filePath, async () => {
      const aliases = await getPathAliases(filePath)
      const onProgress = (progress: IPageUploadProgress) => {
        if (!aliases.has(progress.markdownPath) || event.sender.isDestroyed()) return
        event.sender.send(IRPCActionType.PICGO_CLOUD_PAGE_UPLOAD_PROGRESS, toProgress(progress))
      }
      picgo.on(IBuildInEvent.CLOUD_PAGE_UPLOAD_PROGRESS, onProgress)
      try {
        const title = options.title?.trim() ?? ''
        const cover = typeof options.cover === 'string' ? options.cover.trim() : options.cover
        const saved = await picgo.cloud.page.save(filePath, {
          approvedFiles: Array.isArray(options.approvedFiles) ? options.approvedFiles : [],
          ...(cover === undefined || cover === '' ? {} : { cover }),
          ...(title ? { title } : {}),
          newPage: options.newPage === true,
          replaceCloudDraft: options.replaceCloudDraft === true
        })
        const page = toPageInfo(saved.page)
        const result: IPicGoCloudPageSaveResult = {
          path: saved.markdownPath,
          page,
          unchanged: saved.unchanged,
          localCopyPath: saved.localCopyPath,
          coverUrl: saved.coverUrl,
          uploaded: saved.uploaded.map(toFileOutcome),
          cached: saved.cached.map(toFileOutcome),
          failed: saved.failed.map(toFileOutcome),
          missing: saved.missing.map(toFileOutcome),
          skipped: saved.skipped.map(toFileOutcome),
          warnings: saved.warnings.map(toWarning)
        }
        logger.info(`[PicGo Cloud][page][save] ${page.id} uploaded=${result.uploaded.length} cached=${result.cached.length} failed=${result.failed.length} unchanged=${result.unchanged}`)
        return ok(result)
      } catch (e) {
        return pageFail(e)
      } finally {
        picgo.removeListener(IBuildInEvent.CLOUD_PAGE_UPLOAD_PROGRESS, onProgress)
      }
    })
  })
  .add(IRPCActionType.PICGO_CLOUD_PAGE_GET_STATUS, async (args) => {
    const [rawPath] = args as [unknown]
    const filePath = requireSourceFile(rawPath)
    if (!filePath) return unsupportedSource()
    try {
      return ok(toStatusResult(await picgo.cloud.page.getStatus(filePath)))
    } catch (e) {
      return pageFail(e)
    }
  })
  .add(IRPCActionType.PICGO_CLOUD_PAGE_PUBLISH, async (args) => {
    const [rawPath, options] = args as [unknown, IPicGoCloudPagePublishOptions | undefined]
    const filePath = requireSourceFile(rawPath)
    if (!filePath) return unsupportedSource()
    return await withBusyPath(filePath, async () => {
      try {
        const published = await picgo.cloud.page.publish(filePath, { ignoreLocalChanges: options?.ignoreLocalChanges === true })
        const result: IPicGoCloudPagePublicationResult = {
          path: published.markdownPath,
          page: toPageInfo(published.page),
          cacheWindowSeconds: published.cacheWindowSeconds
        }
        logger.info(`[PicGo Cloud][page][publish] ${result.page.id}`)
        return ok(result)
      } catch (e) {
        return pageFail(e)
      }
    })
  })
  .add(IRPCActionType.PICGO_CLOUD_PAGE_WITHDRAW, async (args) => {
    const [rawPath] = args as [unknown]
    const filePath = requireSourceFile(rawPath)
    if (!filePath) return unsupportedSource()
    return await withBusyPath(filePath, async () => {
      try {
        const withdrawn = await picgo.cloud.page.withdraw(filePath)
        const result: IPicGoCloudPagePublicationResult = {
          path: withdrawn.markdownPath,
          page: toPageInfo(withdrawn.page),
          cacheWindowSeconds: withdrawn.cacheWindowSeconds
        }
        logger.info(`[PicGo Cloud][page][withdraw] ${result.page.id}`)
        return ok(result)
      } catch (e) {
        return pageFail(e)
      }
    })
  })
  .add(IRPCActionType.PICGO_CLOUD_PAGE_LIST, async (args) => {
    try {
      const [query] = args as [IPicGoCloudPageListQuery | undefined]
      const limit = toPositiveInteger(query?.limit, PICGO_CLOUD_PAGE_LIST_LIMIT)
      const offset = toPositiveInteger(query?.offset, 0)
      const list = await picgo.cloud.page.list({ limit, offset })
      const result: IPicGoCloudPageListResult = {
        items: list.items.map(toPageSummary),
        total: list.total,
        hasMore: list.hasMore,
        pageLimit: list.pageLimit,
        limit: list.limit,
        offset: list.offset
      }
      return ok(result)
    } catch (e) {
      return pageFail(e)
    }
  })
  .add(IRPCActionType.PICGO_CLOUD_PAGE_BIND, async (args) => {
    const [rawPath, pageId] = args as [unknown, unknown]
    const filePath = requireSourceFile(rawPath)
    if (!filePath) return unsupportedSource()
    return await withBusyPath(filePath, async () => {
      try {
        // Links the local file to an existing cloud page; the next save of the file updates that page.
        const status = await picgo.cloud.page.bind(filePath, typeof pageId === 'string' ? pageId : '')
        logger.info(`[PicGo Cloud][page][bind] ${status.page.id}`)
        return ok(toStatusResult(status))
      } catch (e) {
        return pageFail(e)
      }
    })
  })
  .add(IRPCActionType.PICGO_CLOUD_PAGE_PUBLISH_BY_ID, async (args) => {
    const [pageId, options] = args as [string, IPicGoCloudPagePublishByIdOptions | undefined]
    return await runByIdOperation(pageId, async (operations) => {
      if (!operations.publishPage) return null
      return await operations.publishPage(pageId, {
        ...(options?.expectedDraftVersion === undefined ? {} : { expectedDraftVersion: options.expectedDraftVersion }),
        ...(options?.expectedPublicationVersion === undefined ? {} : { expectedPublicationVersion: options.expectedPublicationVersion })
      })
    }, 'publish')
  })
  .add(IRPCActionType.PICGO_CLOUD_PAGE_WITHDRAW_BY_ID, async (args) => {
    const [pageId, options] = args as [string, IPicGoCloudPageWithdrawByIdOptions | undefined]
    return await runByIdOperation(pageId, async (operations) => {
      if (!operations.withdrawPage) return null
      return await operations.withdrawPage(pageId, {
        ...(options?.expectedPublicationVersion === undefined ? {} : { expectedPublicationVersion: options.expectedPublicationVersion })
      })
    }, 'withdraw')
  })

export {
  cloudPageRouter
}
