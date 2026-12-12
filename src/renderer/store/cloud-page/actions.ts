import {
  IPicGoCloudPageErrorCode,
  IPicGoCloudPageFileStatus,
  type IPicGoCloudPageByIdResult,
  type IPicGoCloudPageInfo,
  type IPicGoCloudPagePublicationResult,
  type IPicGoCloudPagePublishOptions,
  type IPicGoCloudPageSaveResult,
  type IPicGoCloudPageScanResult,
  type IPicGoCloudPageSummary,
  type IPicGoCloudPageUploadProgress
} from '#/types/cloudPage'
import { getPicGoCloudPageSourceType } from '#/utils/cloudPage'
import { cloudPageAdapter } from '@/adapters/cloud-page'
import { invalidatePicGoCloudPageListQuery } from '@/queries/picgo-cloud-page'
import type { PicGoCloudPageErrorState } from '@/utils/cloud-page-error'
import {
  CloudPageBusyAction,
  CloudPageConfirmAction,
  initialCloudPageConfirmState,
  initialCloudPageDialogState,
  useCloudPageStore
} from './store'

export interface CloudPageSaveDialogPreset {
  newPage?: boolean
  replaceCloudDraft?: boolean
  error?: PicGoCloudPageErrorState | null
  /** The page the file was just linked to; when omitted the dialog looks the link up itself. */
  boundPage?: IPicGoCloudPageInfo | null
}

export enum CloudPageBindOutcome {
  /** Linked; the save dialog is open. */
  DIALOG = 'dialog',
  FAILED = 'failed',
  BUSY = 'busy'
}

export type CloudPageBindResult =
  | { outcome: CloudPageBindOutcome.DIALOG }
  | { outcome: CloudPageBindOutcome.BUSY }
  | { outcome: CloudPageBindOutcome.FAILED, error: PicGoCloudPageErrorState }

/** Increases with every dialog scan, so an older scan that finishes late is ignored. */
let scanSequence = 0

function setBusyPath (filePath: string, action: CloudPageBusyAction | null) {
  useCloudPageStore.setState((state) => {
    if (action) {
      state.busyPaths[filePath] = action
    } else {
      delete state.busyPaths[filePath]
    }
  })
}

function setBusyPageId (pageId: string, action: CloudPageBusyAction | null) {
  useCloudPageStore.setState((state) => {
    if (action) {
      state.busyPageIds[pageId] = action
    } else {
      delete state.busyPageIds[pageId]
    }
  })
}

function isBusyPath (filePath: string) {
  return Boolean(useCloudPageStore.getState().busyPaths[filePath])
}

function isBusyPageId (pageId: string) {
  return Boolean(useCloudPageStore.getState().busyPageIds[pageId])
}

function getReadyFiles (scan: IPicGoCloudPageScanResult) {
  return scan.files.filter(file => file.status === IPicGoCloudPageFileStatus.READY)
}

async function refreshPageList () {
  await invalidatePicGoCloudPageListQuery()
}

function rememberSaveResult (result: IPicGoCloudPageSaveResult) {
  useCloudPageStore.setState((state) => {
    state.lastResult = { path: result.path, page: result.page, save: result }
  })
}

function rememberPublicationResult (filePath: string, result: IPicGoCloudPagePublicationResult | IPicGoCloudPageByIdResult) {
  useCloudPageStore.setState((state) => {
    // Keep the save summary when the result is about the page of the last saved file.
    if (state.lastResult && (state.lastResult.path === filePath || state.lastResult.page.id === result.page.id)) {
      state.lastResult = { ...state.lastResult, page: result.page }
      return
    }
    state.lastResult = filePath ? { path: filePath, page: result.page, save: null } : state.lastResult
  })
}

/** Looks up the page an opened file is linked to, and prefills its title so a save keeps it. */
async function loadDialogBinding (filePath: string) {
  const status = await cloudPageAdapter.getStatus(filePath)
  // Not linked (PAGE_NOT_BOUND) or not reachable: the save creates a new page or reports the problem itself.
  if (!status.success) return
  useCloudPageStore.setState((state) => {
    if (!state.dialog.open || state.dialog.path !== filePath || state.dialog.boundPage) return
    state.dialog.boundPage = status.data.page
    if (state.dialog.title === '') state.dialog.title = status.data.page.title
  })
}

export const cloudPageStoreActions = {
  /** Clears the result panel when a different PicGo Cloud account is signed in. */
  syncResultUser (user: string) {
    if (useCloudPageStore.getState().resultUser === user) return
    useCloudPageStore.setState((state) => {
      state.resultUser = user
      state.lastResult = null
    })
  },

  dismissLastResult () {
    useCloudPageStore.setState((state) => {
      state.lastResult = null
    })
  },

  async openSaveDialog (filePath: string, preset: CloudPageSaveDialogPreset = {}) {
    if (useCloudPageStore.getState().dialog.isSaving) return

    useCloudPageStore.setState((state) => {
      state.dialog = {
        ...initialCloudPageDialogState,
        open: true,
        path: filePath,
        boundPage: preset.boundPage ?? null,
        title: preset.boundPage?.title ?? '',
        newPage: preset.newPage ?? false,
        replaceCloudDraft: preset.replaceCloudDraft ?? false,
        saveError: preset.error ?? null
      }
    })
    await Promise.all([
      cloudPageStoreActions.scanDialogFile(),
      preset.boundPage === undefined ? loadDialogBinding(filePath) : Promise.resolve()
    ])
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
    if (!dialog.open || !dialog.scan || dialog.isSaving || dialog.isScanning || isBusyPath(dialog.path)) return null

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
    setBusyPath(filePath, CloudPageBusyAction.SAVE)

    const cover = dialog.cover.trim()
    const title = dialog.title.trim()
    const response = await cloudPageAdapter.save(filePath, {
      approvedFiles: dialog.approvedFiles,
      ...(cover ? { cover } : {}),
      ...(title ? { title } : {}),
      newPage: dialog.newPage,
      replaceCloudDraft: dialog.replaceCloudDraft
    })
    setBusyPath(filePath, null)

    if (!response.success) {
      useCloudPageStore.setState((state) => {
        state.dialog.isSaving = false
        state.dialog.currentProgress = null
        state.dialog.saveError = { code: response.code ?? null, message: response.error }
      })
      return null
    }

    rememberSaveResult(response.data)
    useCloudPageStore.setState((state) => {
      state.dialog = initialCloudPageDialogState
    })
    await refreshPageList()
    return response.data
  },
  /**
   * "Update from local file…": links the chosen file to an existing cloud page, then opens the normal save dialog so
   * the user confirms the upload. A file of the other source type is refused before anything is linked.
   */
  async bindFileToPage (filePath: string, page: IPicGoCloudPageSummary): Promise<CloudPageBindResult> {
    if (isBusyPageId(page.id) || isBusyPath(filePath) || useCloudPageStore.getState().dialog.isSaving) {
      return { outcome: CloudPageBindOutcome.BUSY }
    }
    if (getPicGoCloudPageSourceType(filePath) !== page.sourceType) {
      return { outcome: CloudPageBindOutcome.FAILED, error: { code: IPicGoCloudPageErrorCode.SOURCE_TYPE_MISMATCH, message: '' } }
    }

    setBusyPageId(page.id, CloudPageBusyAction.BIND)
    const response = await cloudPageAdapter.bind(filePath, page.id)
    setBusyPageId(page.id, null)

    if (!response.success) {
      return { outcome: CloudPageBindOutcome.FAILED, error: { code: response.code ?? null, message: response.error } }
    }
    await cloudPageStoreActions.openSaveDialog(filePath, { boundPage: response.data.page })
    return { outcome: CloudPageBindOutcome.DIALOG }
  },
  /** Publish or withdraw the last saved file (by its path). */
  openFileConfirm (action: CloudPageConfirmAction, filePath: string, page: IPicGoCloudPageInfo) {
    if (isBusyPath(filePath) || isBusyPageId(page.id)) return
    useCloudPageStore.setState((state) => {
      state.confirm = { ...initialCloudPageConfirmState, open: true, action, path: filePath, pageId: page.id, title: page.title }
    })
  },
  /** Publish or withdraw a cloud page from the list (by its id). */
  openPageConfirm (action: CloudPageConfirmAction, page: IPicGoCloudPageSummary) {
    if (isBusyPageId(page.id)) return
    useCloudPageStore.setState((state) => {
      state.confirm = {
        ...initialCloudPageConfirmState,
        open: true,
        action,
        pageId: page.id,
        title: page.title,
        expectedDraftVersion: page.draftVersion,
        expectedPublicationVersion: page.publicationVersion
      }
    })
  },
  closeConfirm () {
    if (useCloudPageStore.getState().confirm.isRunning) return
    useCloudPageStore.setState((state) => {
      state.confirm = initialCloudPageConfirmState
    })
  },
  /** Runs the confirmed publish or withdraw. Returns the new page state, or `null` when it failed or did not run. */
  async runConfirm (options: IPicGoCloudPagePublishOptions = {}): Promise<IPicGoCloudPageInfo | null> {
    const { confirm } = useCloudPageStore.getState()
    if (!confirm.open || confirm.isRunning || isBusyPageId(confirm.pageId) || (confirm.path && isBusyPath(confirm.path))) return null

    const isPublish = confirm.action === CloudPageConfirmAction.PUBLISH
    const busyAction = isPublish ? CloudPageBusyAction.PUBLISH : CloudPageBusyAction.WITHDRAW
    useCloudPageStore.setState((state) => {
      state.confirm.isRunning = true
      state.confirm.error = null
    })
    setBusyPageId(confirm.pageId, busyAction)
    if (confirm.path) setBusyPath(confirm.path, busyAction)

    const expectedPublicationVersion = confirm.expectedPublicationVersion ?? undefined
    const response = confirm.path
      ? isPublish
        ? await cloudPageAdapter.publish(confirm.path, options)
        : await cloudPageAdapter.withdraw(confirm.path)
      : isPublish
        ? await cloudPageAdapter.publishById(confirm.pageId, {
          expectedDraftVersion: confirm.expectedDraftVersion ?? undefined,
          expectedPublicationVersion
        })
        : await cloudPageAdapter.withdrawById(confirm.pageId, { expectedPublicationVersion })

    setBusyPageId(confirm.pageId, null)
    if (confirm.path) setBusyPath(confirm.path, null)

    if (!response.success) {
      useCloudPageStore.setState((state) => {
        state.confirm.isRunning = false
        state.confirm.error = { code: response.code ?? null, message: response.error }
      })
      await refreshPageList()
      return null
    }

    rememberPublicationResult(confirm.path, response.data)
    useCloudPageStore.setState((state) => {
      state.confirm = initialCloudPageConfirmState
    })
    await refreshPageList()
    return response.data.page
  }
}
