import {
  IPicGoCloudPageErrorCode,
  IPicGoCloudPageFileStatus,
  type IPicGoCloudPagePublicationResult,
  type IPicGoCloudPagePublishOptions,
  type IPicGoCloudPageRecentFile,
  type IPicGoCloudPageSaveResult,
  type IPicGoCloudPageScanResult,
  type IPicGoCloudPageUploadProgress
} from '#/types/cloudPage'
import { cloudPageAdapter } from '@/adapters/cloud-page'
import { invalidatePicGoCloudPageStatusQuery } from '@/queries/picgo-cloud-page'
import {
  canReplaceCloudDraft,
  canSaveAsNewPage,
  type PicGoCloudPageErrorState
} from '@/utils/cloud-page-error'
import {
  CloudPageBusyAction,
  CloudPageConfirmAction,
  initialCloudPageConfirmState,
  initialCloudPageDialogState,
  useCloudPageStore
} from './store'

export interface CloudPageSaveDialogPreset {
  title?: string
  cover?: string
  newPage?: boolean
  replaceCloudDraft?: boolean
  error?: PicGoCloudPageErrorState | null
}

export enum CloudPageSyncOutcome {
  SAVED = 'saved',
  /** New files need confirmation or the save needs a decision, so the save dialog was opened. */
  DIALOG = 'dialog',
  FAILED = 'failed',
  BUSY = 'busy'
}

export type CloudPageSyncResult =
  | { outcome: CloudPageSyncOutcome.SAVED, result: IPicGoCloudPageSaveResult }
  | { outcome: CloudPageSyncOutcome.DIALOG }
  | { outcome: CloudPageSyncOutcome.BUSY }
  | { outcome: CloudPageSyncOutcome.FAILED, error: PicGoCloudPageErrorState }

/** Increases with every dialog scan, so an older scan that finishes late is ignored. */
let scanSequence = 0

function setBusy (filePath: string, action: CloudPageBusyAction | null) {
  useCloudPageStore.setState((state) => {
    if (action) {
      state.busyPaths[filePath] = action
    } else {
      delete state.busyPaths[filePath]
    }
  })
}

function isBusy (filePath: string) {
  return Boolean(useCloudPageStore.getState().busyPaths[filePath])
}

function getReadyFiles (scan: IPicGoCloudPageScanResult) {
  return scan.files.filter(file => file.status === IPicGoCloudPageFileStatus.READY)
}

async function refreshStatus (...filePaths: string[]) {
  await Promise.all(Array.from(new Set(filePaths)).map(async filePath => await invalidatePicGoCloudPageStatusQuery(filePath)))
}

function rememberSaveResult (result: IPicGoCloudPageSaveResult) {
  useCloudPageStore.setState((state) => {
    state.lastResult = { path: result.path, page: result.page, save: result }
  })
}

function rememberPublicationResult (result: IPicGoCloudPagePublicationResult) {
  useCloudPageStore.setState((state) => {
    const previousSave = state.lastResult?.path === result.path ? state.lastResult.save : null
    state.lastResult = { path: result.path, page: result.page, save: previousSave }
  })
}

export const cloudPageStoreActions = {
  async openSaveDialog (filePath: string, preset: CloudPageSaveDialogPreset = {}) {
    if (useCloudPageStore.getState().dialog.isSaving) return

    useCloudPageStore.setState((state) => {
      state.dialog = {
        ...initialCloudPageDialogState,
        open: true,
        path: filePath,
        title: preset.title ?? '',
        cover: preset.cover ?? '',
        newPage: preset.newPage ?? false,
        replaceCloudDraft: preset.replaceCloudDraft ?? false,
        saveError: preset.error ?? null
      }
    })
    await cloudPageStoreActions.scanDialogFile()
  },
  /** Scans the dialog's file again, e.g. after the cover changed. Only the latest scan is applied. */
  async scanDialogFile () {
    const { path: filePath, cover, isSaving } = useCloudPageStore.getState().dialog
    if (!filePath || isSaving) return

    scanSequence += 1
    const sequence = scanSequence
    useCloudPageStore.setState((state) => {
      state.dialog.isScanning = true
      state.dialog.scanError = null
    })

    const coverValue = cover.trim()
    const result = await cloudPageAdapter.scan(filePath, coverValue ? { cover: coverValue } : {})

    useCloudPageStore.setState((state) => {
      // The dialog was closed, switched to another file or scanned again meanwhile.
      if (sequence !== scanSequence || !state.dialog.open || state.dialog.path !== filePath) return
      state.dialog.isScanning = false
      if (!result.success) {
        state.dialog.scan = null
        state.dialog.scanError = { code: result.code ?? null, message: result.error }
        return
      }
      // Files the user unchecked in the previous scan stay unchecked; new files start checked.
      const previousScan = state.dialog.scan
      const approved = new Set(state.dialog.approvedFiles)
      const unchecked = new Set(previousScan ? getReadyFiles(previousScan).map(file => file.path).filter(item => !approved.has(item)) : [])
      state.dialog.scan = result.data
      state.dialog.scannedCover = coverValue
      state.dialog.approvedFiles = getReadyFiles(result.data).map(file => file.path).filter(item => !unchecked.has(item))
    })
  },
  setDialogTitle (title: string) {
    useCloudPageStore.setState((state) => {
      state.dialog.title = title
    })
  },
  setDialogCover (cover: string) {
    useCloudPageStore.setState((state) => {
      state.dialog.cover = cover
    })
  },
  setFileApproved (filePath: string, approved: boolean) {
    useCloudPageStore.setState((state) => {
      const rest = state.dialog.approvedFiles.filter(item => item !== filePath)
      state.dialog.approvedFiles = approved ? [...rest, filePath] : rest
    })
  },
  setDialogNewPage (newPage: boolean) {
    useCloudPageStore.setState((state) => {
      state.dialog.newPage = newPage
    })
  },
  setDialogReplaceCloudDraft (replaceCloudDraft: boolean) {
    useCloudPageStore.setState((state) => {
      state.dialog.replaceCloudDraft = replaceCloudDraft
    })
  },
  closeSaveDialog () {
    if (useCloudPageStore.getState().dialog.isSaving) return
    useCloudPageStore.setState((state) => {
      state.dialog = initialCloudPageDialogState
    })
  },
  applyUploadProgress (progress: IPicGoCloudPageUploadProgress) {
    useCloudPageStore.setState((state) => {
      const { dialog } = state
      if (!dialog.isSaving || (progress.path !== dialog.path && progress.path !== dialog.scan?.path)) return
      dialog.fileStages[progress.file] = progress.stage
      dialog.currentProgress = progress
    })
  },
  /** Saves the dialog's file with the approved files. Returns the result, or `null` when it failed or did not run. */
  async submitSaveDialog (): Promise<IPicGoCloudPageSaveResult | null> {
    const { dialog } = useCloudPageStore.getState()
    if (!dialog.open || !dialog.scan || dialog.isSaving || dialog.isScanning || isBusy(dialog.path)) return null

    // The cover was edited after the last scan: show the updated file list for confirmation first.
    if (dialog.cover.trim() !== dialog.scannedCover) {
      await cloudPageStoreActions.scanDialogFile()
      return null
    }

    const filePath = dialog.path
    useCloudPageStore.setState((state) => {
      state.dialog.isSaving = true
      state.dialog.fileStages = {}
      state.dialog.currentProgress = null
      state.dialog.saveError = null
    })
    setBusy(filePath, CloudPageBusyAction.SAVE)

    const cover = dialog.cover.trim()
    const title = dialog.title.trim()
    const response = await cloudPageAdapter.save(filePath, {
      approvedFiles: dialog.approvedFiles,
      ...(cover ? { cover } : {}),
      ...(title ? { title } : {}),
      newPage: dialog.newPage,
      replaceCloudDraft: dialog.replaceCloudDraft
    })
    setBusy(filePath, null)

    if (!response.success) {
      useCloudPageStore.setState((state) => {
        state.dialog.isSaving = false
        state.dialog.currentProgress = null
        state.dialog.saveError = { code: response.code ?? null, message: response.error }
      })
      if (response.code === IPicGoCloudPageErrorCode.PUBLICATION_CONFLICT || response.code === IPicGoCloudPageErrorCode.NOT_FOUND) {
        await refreshStatus(filePath)
      }
      return null
    }

    rememberSaveResult(response.data)
    useCloudPageStore.setState((state) => {
      state.dialog = initialCloudPageDialogState
    })
    await refreshStatus(filePath, response.data.path)
    return response.data
  },
  /**
   * Saves a file from "My pages on this computer" again. Files that were never uploaded with the current uploader need
   * the user's approval, and conflicts need a decision, so both open the save dialog instead.
   */
  async syncRecentPage (entry: IPicGoCloudPageRecentFile): Promise<CloudPageSyncResult> {
    if (isBusy(entry.path) || useCloudPageStore.getState().dialog.isSaving) return { outcome: CloudPageSyncOutcome.BUSY }

    const preset: CloudPageSaveDialogPreset = { title: entry.customTitle, cover: entry.cover }
    setBusy(entry.path, CloudPageBusyAction.SCAN)
    const scanned = await cloudPageAdapter.scan(entry.path, entry.cover ? { cover: entry.cover } : {})
    if (!scanned.success) {
      setBusy(entry.path, null)
      return { outcome: CloudPageSyncOutcome.FAILED, error: { code: scanned.code ?? null, message: scanned.error } }
    }

    const readyFiles = getReadyFiles(scanned.data)
    if (readyFiles.some(file => !file.cachedUrl)) {
      setBusy(entry.path, null)
      await cloudPageStoreActions.openSaveDialog(entry.path, preset)
      return { outcome: CloudPageSyncOutcome.DIALOG }
    }

    setBusy(entry.path, CloudPageBusyAction.SAVE)
    const saved = await cloudPageAdapter.save(entry.path, {
      approvedFiles: readyFiles.map(file => file.path),
      ...(entry.cover ? { cover: entry.cover } : {}),
      ...(entry.customTitle ? { title: entry.customTitle } : {})
    })
    setBusy(entry.path, null)

    if (!saved.success) {
      const error = { code: saved.code ?? null, message: saved.error }
      if (canSaveAsNewPage(error.code) || canReplaceCloudDraft(error.code)) {
        await cloudPageStoreActions.openSaveDialog(entry.path, { ...preset, error })
        return { outcome: CloudPageSyncOutcome.DIALOG }
      }
      return { outcome: CloudPageSyncOutcome.FAILED, error }
    }

    rememberSaveResult(saved.data)
    await refreshStatus(entry.path, saved.data.path)
    return { outcome: CloudPageSyncOutcome.SAVED, result: saved.data }
  },
  openConfirm (action: CloudPageConfirmAction, filePath: string, title: string) {
    if (isBusy(filePath)) return
    useCloudPageStore.setState((state) => {
      state.confirm = { ...initialCloudPageConfirmState, open: true, action, path: filePath, title }
    })
  },
  closeConfirm () {
    if (useCloudPageStore.getState().confirm.isRunning) return
    useCloudPageStore.setState((state) => {
      state.confirm = initialCloudPageConfirmState
    })
  },
  /** Runs the confirmed publish or withdraw. Returns the result, or `null` when it failed or did not run. */
  async runConfirm (options: IPicGoCloudPagePublishOptions = {}): Promise<IPicGoCloudPagePublicationResult | null> {
    const { confirm } = useCloudPageStore.getState()
    if (!confirm.open || confirm.isRunning || isBusy(confirm.path)) return null

    const filePath = confirm.path
    const isPublish = confirm.action === CloudPageConfirmAction.PUBLISH
    useCloudPageStore.setState((state) => {
      state.confirm.isRunning = true
      state.confirm.error = null
    })
    setBusy(filePath, isPublish ? CloudPageBusyAction.PUBLISH : CloudPageBusyAction.WITHDRAW)

    const response = isPublish
      ? await cloudPageAdapter.publish(filePath, options)
      : await cloudPageAdapter.withdraw(filePath)
    setBusy(filePath, null)

    if (!response.success) {
      useCloudPageStore.setState((state) => {
        state.confirm.isRunning = false
        state.confirm.error = { code: response.code ?? null, message: response.error }
      })
      await refreshStatus(filePath)
      return null
    }

    rememberPublicationResult(response.data)
    useCloudPageStore.setState((state) => {
      state.confirm = initialCloudPageConfirmState
    })
    await refreshStatus(filePath, response.data.path)
    return response.data
  },
  async removeRecentPage (entry: IPicGoCloudPageRecentFile) {
    if (isBusy(entry.path)) return false
    const response = await cloudPageAdapter.removeRecent(entry.path, entry.userId)
    if (!response.success) {
      throw new Error(response.error)
    }
    useCloudPageStore.setState((state) => {
      if (state.lastResult?.path === entry.path) {
        state.lastResult = null
      }
    })
    return true
  }
}
