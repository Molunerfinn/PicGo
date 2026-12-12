import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import type {
  IPicGoCloudPageInfo,
  IPicGoCloudPageSaveResult,
  IPicGoCloudPageScanResult,
  IPicGoCloudPageUploadProgress,
  IPicGoCloudPageUploadStage
} from '#/types/cloudPage'
import { createSelectors } from '@/store/create-selectors'
import type { PicGoCloudPageErrorState } from '@/utils/cloud-page-error'

export enum CloudPageBusyAction {
  SCAN = 'scan',
  SAVE = 'save',
  BIND = 'bind',
  PUBLISH = 'publish',
  WITHDRAW = 'withdraw'
}

export enum CloudPageConfirmAction {
  PUBLISH = 'publish',
  WITHDRAW = 'withdraw'
}

export interface CloudPageSaveDialogState {
  open: boolean
  path: string
  scan: IPicGoCloudPageScanResult | null
  /** The cloud page this file is linked to and a save updates; `null` for a file never saved as a page. */
  boundPage: IPicGoCloudPageInfo | null
  /** Cover the current `scan` was made with. */
  scannedCover: string
  isScanning: boolean
  scanError: PicGoCloudPageErrorState | null
  title: string
  cover: string
  /** Absolute paths of the ready files the user approved for upload. */
  approvedFiles: string[]
  newPage: boolean
  replaceCloudDraft: boolean
  isSaving: boolean
  /** Upload stage of each file of the running save, by absolute path. */
  fileStages: Record<string, IPicGoCloudPageUploadStage>
  currentProgress: IPicGoCloudPageUploadProgress | null
  saveError: PicGoCloudPageErrorState | null
}

export interface CloudPageConfirmState {
  open: boolean
  action: CloudPageConfirmAction
  /** Local file of a path-based publish/withdraw (the last saved file); empty for one by page id. */
  path: string
  pageId: string
  title: string
  /** For a publish/withdraw by page id: the versions shown in the list, so a page changed meanwhile is refused. */
  expectedDraftVersion: number | null
  expectedPublicationVersion: number | null
  isRunning: boolean
  error: PicGoCloudPageErrorState | null
}

/** Outcome of the last save, publish or withdraw in this session, shown in the result panel. */
export interface CloudPageLastResult {
  path: string
  page: IPicGoCloudPageInfo
  save: IPicGoCloudPageSaveResult | null
}

export interface CloudPageStoreState {
  dialog: CloudPageSaveDialogState
  confirm: CloudPageConfirmState
  /** Running operation per file path, so actions cannot be triggered twice. */
  busyPaths: Record<string, CloudPageBusyAction>
  /** Running operation per cloud page id. */
  busyPageIds: Record<string, CloudPageBusyAction>
  lastResult: CloudPageLastResult | null
  /** PicGo Cloud account `lastResult` belongs to, so another account never sees it. */
  resultUser: string | null
}

export const initialCloudPageDialogState: CloudPageSaveDialogState = {
  open: false,
  path: '',
  scan: null,
  boundPage: null,
  scannedCover: '',
  isScanning: false,
  scanError: null,
  title: '',
  cover: '',
  approvedFiles: [],
  newPage: false,
  replaceCloudDraft: false,
  isSaving: false,
  fileStages: {},
  currentProgress: null,
  saveError: null
}

export const initialCloudPageConfirmState: CloudPageConfirmState = {
  open: false,
  action: CloudPageConfirmAction.PUBLISH,
  path: '',
  pageId: '',
  title: '',
  expectedDraftVersion: null,
  expectedPublicationVersion: null,
  isRunning: false,
  error: null
}

const initialCloudPageStoreState: CloudPageStoreState = {
  dialog: initialCloudPageDialogState,
  confirm: initialCloudPageConfirmState,
  busyPaths: {},
  busyPageIds: {},
  lastResult: null,
  resultUser: null
}

export const useCloudPageStoreBase = create<CloudPageStoreState>()(
  immer(() => initialCloudPageStoreState)
)

export const useCloudPageStore = createSelectors(useCloudPageStoreBase)
