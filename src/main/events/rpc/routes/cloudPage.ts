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
  PICGO_CLOUD_PAGE_RECENT_CONFIG_KEY,
  PICGO_CLOUD_PAGE_RECENT_LIMIT,
  PICGO_CLOUD_PAGE_SOURCE_EXTENSIONS,
  type IPicGoCloudPageAccess,
  type IPicGoCloudPageFileOutcome,
  type IPicGoCloudPageInfo,
  type IPicGoCloudPageInlineFile,
  type IPicGoCloudPagePublicationResult,
  type IPicGoCloudPagePublishOptions,
  type IPicGoCloudPageRecentFile,
  type IPicGoCloudPageSaveOptions,
  type IPicGoCloudPageSaveResult,
  type IPicGoCloudPageScanOptions,
  type IPicGoCloudPageScanResult,
  type IPicGoCloudPageStatusResult,
  type IPicGoCloudPageUploadProgress,
  type IPicGoCloudPageWarning
} from '#/types/cloudPage'
import {
  isPicGoCloudPageSourceFile,
  normalizePicGoCloudPageRecentFiles
} from '#/utils/cloudPage'
import { T } from '~/main/i18n'
import { notifyAppConfigUpdated } from '~/main/utils/appConfigNotifier'
import { RPCRouter } from '../router'
import { fail, ok } from '../utils'

const cloudPageRouter = new RPCRouter()

/** Files with a Pages operation in progress, so the same file is never saved or published twice at once. */
const busyPaths = new Set<string>()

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

const readRecentPages = (): IPicGoCloudPageRecentFile[] => {
  return normalizePicGoCloudPageRecentFiles(picgo.getConfig<unknown>(PICGO_CLOUD_PAGE_RECENT_CONFIG_KEY))
}

const writeRecentPages = (list: IPicGoCloudPageRecentFile[]): void => {
  picgo.saveConfig({ [PICGO_CLOUD_PAGE_RECENT_CONFIG_KEY]: list.slice(0, PICGO_CLOUD_PAGE_RECENT_LIMIT) })
  notifyAppConfigUpdated()
}

/** Moves the saved file to the top of the "My pages on this computer" list. */
const rememberRecentPage = (entry: IPicGoCloudPageRecentFile): void => {
  const rest = readRecentPages().filter(item => !(item.path === entry.path && item.userId === entry.userId))
  writeRecentPages([entry, ...rest])
}

const getDialogWindow = (sender: Electron.WebContents): BrowserWindow | null => {
  return BrowserWindow.fromWebContents(sender)
}

cloudPageRouter
  .add(IRPCActionType.PICGO_CLOUD_PAGE_GET_ACCESS, async () => {
    try {
      const access = await picgo.cloud.page.getAccess()
      const result: IPicGoCloudPageAccess = { userId: access.userId, pageAuthoringEnabled: access.pageAuthoringEnabled }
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
        const access = await picgo.cloud.page.getAccess()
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
        rememberRecentPage({
          path: saved.markdownPath,
          userId: access.userId,
          pageId: page.id,
          title: page.title,
          sourceType: page.sourceType,
          savedAt: new Date().toISOString(),
          customTitle: title,
          cover: typeof cover === 'string' ? cover : ''
        })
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
      const status = await picgo.cloud.page.getStatus(filePath)
      const result: IPicGoCloudPageStatusResult = {
        path: status.markdownPath,
        page: toPageInfo(status.page),
        draftChanged: status.draftChanged,
        localChanged: status.localChanged,
        hasPendingOperation: status.pending !== null
      }
      return ok(result)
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
  .add(IRPCActionType.PICGO_CLOUD_PAGE_REMOVE_RECENT, async (args) => {
    try {
      const [filePath, userId] = args as [string, string]
      // Only forgets the entry in the list; the file, its page and its binding are left as they are.
      writeRecentPages(readRecentPages().filter(item => !(item.path === filePath && item.userId === userId)))
      return ok(true)
    } catch (e) {
      return fail(e)
    }
  })

export {
  cloudPageRouter
}
