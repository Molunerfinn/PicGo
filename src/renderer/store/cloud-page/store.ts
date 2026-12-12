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
  path: string
  title: string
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
  lastResult: CloudPageLastResult | null
}

export const initialCloudPageDialogState: CloudPageSaveDialogState = {
  open: false,
  path: '',
  scan: null,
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
  title: '',
  isRunning: false,
  error: null
}

const initialCloudPageStoreState: CloudPageStoreState = {
  dialog: initialCloudPageDialogState,
  confirm: initialCloudPageConfirmState,
  busyPaths: {},
  lastResult: null
}

export const useCloudPageStoreBase = create<CloudPageStoreState>()(
  immer(() => initialCloudPageStoreState)
)

export const useCloudPageStore = createSelectors(useCloudPageStoreBase)
