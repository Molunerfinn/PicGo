/**
 * Types of the PicGo Pages workflow shared by the main process and the renderer.
 *
 * The main process talks to `picgo.cloud.page` (PicGo-Core) and converts its results into these plain objects, so the
 * renderer never imports runtime values from `picgo`. Enum values mirror the string values used by PicGo-Core.
 */

export enum IPicGoCloudPageSourceType {
  MARKDOWN = 'markdown',
  HTML = 'html'
}

export enum IPicGoCloudPageFileKind {
  IMAGE = 'image',
  VIDEO = 'video',
  AUDIO = 'audio',
  OTHER = 'other'
}

export enum IPicGoCloudPageFileStatus {
  READY = 'ready',
  MISSING = 'missing',
  /** Exists but is not an image, video or audio file. */
  UNSUPPORTED = 'unsupported'
}

export enum IPicGoCloudPageStatus {
  /** Never published. */
  DRAFT = 'draft',
  ONLINE = 'online',
  /** Published before, currently withdrawn. */
  OFFLINE = 'offline',
  TAKEN_DOWN = 'taken-down'
}

export enum IPicGoCloudPageUploadStage {
  UPLOADING = 'uploading',
  UPLOADED = 'uploaded',
  CACHED = 'cached',
  FAILED = 'failed'
}

export enum IPicGoCloudPageChooseFileKind {
  /** The Markdown or HTML file to save as a page. */
  SOURCE = 'source',
  /** A local cover image. */
  COVER = 'cover'
}

/** Error codes of the Pages RPC calls: the `PageErrorCode` values of PicGo-Core plus a few app-only codes. */
export enum IPicGoCloudPageErrorCode {
  LOGIN_REQUIRED = 'PAGE_LOGIN_REQUIRED',
  AUTHORING_DISABLED = 'PAGE_AUTHORING_DISABLED',
  SOURCE_UNREADABLE = 'PAGE_SOURCE_UNREADABLE',
  SOURCE_TOO_LARGE = 'PAGE_SOURCE_TOO_LARGE',
  COVER_NOT_FOUND = 'PAGE_COVER_NOT_FOUND',
  COVER_UNSUPPORTED = 'PAGE_COVER_UNSUPPORTED',
  NOT_BOUND = 'PAGE_NOT_BOUND',
  INVALID_PAGE_ID = 'PAGE_INVALID_ID',
  NOT_FOUND = 'PAGE_NOT_FOUND',
  DRAFT_CONFLICT = 'PAGE_DRAFT_CONFLICT',
  PUBLICATION_CONFLICT = 'PAGE_PUBLICATION_CONFLICT',
  LOCAL_CHANGED = 'PAGE_LOCAL_CHANGED',
  SOURCE_TYPE_MISMATCH = 'PAGE_SOURCE_TYPE_MISMATCH',
  HTML_TOO_LARGE = 'PAGE_HTML_TOO_LARGE',
  OPERATION_PENDING = 'PAGE_OPERATION_PENDING',
  LOCKED = 'PAGE_LOCKED',
  COUNT_LIMIT = 'PAGE_COUNT_LIMIT',
  PUBLISHING_UNAVAILABLE = 'PAGE_PUBLISHING_UNAVAILABLE',
  CANCELLED = 'PAGE_CANCELLED',
  CONFIRMATION_REQUIRED = 'PAGE_CONFIRMATION_REQUIRED',
  REQUEST_FAILED = 'PAGE_REQUEST_FAILED',
  /** App only: another Pages operation on the same file is still running. */
  BUSY = 'PAGE_BUSY',
  /** App only: the file is not a Markdown or HTML file. */
  UNSUPPORTED_SOURCE = 'PAGE_UNSUPPORTED_SOURCE'
}

/** Extensions (lower case, with the dot) of the files that can be saved as a page. */
export const PICGO_CLOUD_PAGE_SOURCE_EXTENSIONS: readonly string[] = ['.md', '.markdown', '.html', '.htm']

/** Extensions (without the dot) offered by the cover picker. */
export const PICGO_CLOUD_PAGE_COVER_EXTENSIONS: readonly string[] = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg']

/** Pages fetched per request of the cloud page list. */
export const PICGO_CLOUD_PAGE_LIST_LIMIT = 20

export const PICGO_CLOUD_PAGE_LOCAL_COPY_CONFIG_KEY = 'settings.picgoCloud.pageLocalCopy'

export interface IPicGoCloudPageAccess {
  userId: string
  pageAuthoringEnabled: boolean
}

export interface IPicGoCloudPageWarning {
  code: string
  message: string
  /** File the problem is in, when known. */
  file: string | null
  /** 1-based line in `file`, when known. */
  line: number | null
}

export interface IPicGoCloudPageLocalFile {
  /** Absolute path; the value to approve for upload. */
  path: string
  /** Path relative to the page file, or the absolute path for files outside its folder. */
  displayPath: string
  kind: IPicGoCloudPageFileKind
  status: IPicGoCloudPageFileStatus
  /** Size in bytes, `null` when missing. */
  size: number | null
  isCover: boolean
  /** URL reused from the upload cache of the current uploader; such a file is not uploaded again. */
  cachedUrl: string | null
  referenceCount: number
}

export interface IPicGoCloudPageInlineFile {
  displayPath: string
  size: number
}

/** What an HTML page inlines instead of uploading. */
export interface IPicGoCloudPageInlinePlan {
  stylesheets: IPicGoCloudPageInlineFile[]
  scripts: IPicGoCloudPageInlineFile[]
  modules: IPicGoCloudPageInlineFile[]
  fonts: IPicGoCloudPageInlineFile[]
  dataFiles: IPicGoCloudPageInlineFile[]
}

export interface IPicGoCloudPageUploader {
  type: string
  configName: string | null
}

export interface IPicGoCloudPageScanResult {
  path: string
  sourceType: IPicGoCloudPageSourceType
  suggestedTitle: string
  files: IPicGoCloudPageLocalFile[]
  /** `null` for Markdown pages. */
  inline: IPicGoCloudPageInlinePlan | null
  /** The cover URL when the cover is a remote URL. */
  coverUrl: string | null
  uploader: IPicGoCloudPageUploader
  warnings: IPicGoCloudPageWarning[]
}

/** A page as listed by `ctx.cloud.page.list()`. */
export interface IPicGoCloudPageSummary {
  id: string
  sourceType: IPicGoCloudPageSourceType
  title: string
  status: IPicGoCloudPageStatus
  online: boolean
  /** The saved draft differs from the published version. */
  hasUnpublishedChanges: boolean
  draftVersion: number
  publicationVersion: number
  /** Public address, once published. */
  publicUrl: string | null
  updatedAt: string | null
}

export interface IPicGoCloudPageListQuery {
  limit?: number
  offset?: number
  /** Case-insensitive page title search. Blank lists every page. */
  search?: string
}

/** Longest title search sent to PicGo Cloud (the Hub rejects longer ones). */
export const PICGO_CLOUD_PAGE_SEARCH_MAX_LENGTH = 200

export interface IPicGoCloudPageListResult {
  items: IPicGoCloudPageSummary[]
  /** Every page of the account, ignoring `search`. */
  total: number
  /** Pages matching `search` (equals `total` without one); `null` when an older PicGo Cloud did not report it for a search. */
  matchedTotal: number | null
  hasMore: boolean
  /** Page count limit of the plan, when known. */
  pageLimit: number | null
  limit: number
  offset: number
}

export interface IPicGoCloudPageInfo {
  id: string
  sourceType: IPicGoCloudPageSourceType
  title: string
  status: IPicGoCloudPageStatus
  online: boolean
  /** The saved draft differs from the published version. */
  hasUnpublishedChanges: boolean
  draftVersion: number
  publicationVersion: number
  /** Owner-only preview of the saved draft. */
  previewUrl: string | null
  /** Web editor of the draft (Markdown pages). */
  draftUrl: string | null
  /** Public address, once published. */
  publicUrl: string | null
  updatedAt: string | null
}

export interface IPicGoCloudPageFileOutcome {
  path: string
  displayPath: string
  kind: IPicGoCloudPageFileKind
  isCover: boolean
  /** Uploaded or cached files. */
  url: string | null
  /** Failed or skipped files. */
  reason: string | null
}

export interface IPicGoCloudPageSaveResult {
  path: string
  page: IPicGoCloudPageInfo
  /** The cloud draft already had this content, so nothing was saved. */
  unchanged: boolean
  localCopyPath: string | null
  coverUrl: string | null
  uploaded: IPicGoCloudPageFileOutcome[]
  cached: IPicGoCloudPageFileOutcome[]
  failed: IPicGoCloudPageFileOutcome[]
  missing: IPicGoCloudPageFileOutcome[]
  skipped: IPicGoCloudPageFileOutcome[]
  warnings: IPicGoCloudPageWarning[]
}

export interface IPicGoCloudPageStatusResult {
  path: string
  page: IPicGoCloudPageInfo
  /** The cloud draft changed elsewhere since this file last saved it. */
  draftChanged: boolean
  /** The file changed since its last save on this computer; `null` when unknown. */
  localChanged: boolean | null
  /** A publish or withdraw has not finished; running it again retries it. */
  hasPendingOperation: boolean
}

export interface IPicGoCloudPagePublicationResult {
  path: string
  page: IPicGoCloudPageInfo
  /** Seconds before caches serve the new state everywhere, when known. */
  cacheWindowSeconds: number | null
}

export interface IPicGoCloudPageUploadProgress {
  path: string
  file: string
  displayPath: string
  /** 1-based position among the files of this save. */
  index: number
  total: number
  stage: IPicGoCloudPageUploadStage
  reason: string | null
}

export interface IPicGoCloudPageScanOptions {
  /** Cover image: an http(s) URL or a local path. */
  cover?: string
}

export interface IPicGoCloudPageSaveOptions {
  /** Absolute paths from the scan that the user approved for upload. */
  approvedFiles: string[]
  /** URL or local path; `null` removes the cover; omit to keep the current one. */
  cover?: string | null
  title?: string
  newPage?: boolean
  replaceCloudDraft?: boolean
}

export interface IPicGoCloudPagePublishOptions {
  /** Publish the saved draft even if the file changed since it was saved. */
  ignoreLocalChanges?: boolean
}

export interface IPicGoCloudPagePublishByIdOptions {
  /** Publish only if the cloud draft still has this version. */
  expectedDraftVersion?: number
  /** Publish only if the publication state still has this version. */
  expectedPublicationVersion?: number
}

export interface IPicGoCloudPageWithdrawByIdOptions {
  expectedPublicationVersion?: number
}

/** Result of publishing or withdrawing a page by its id. */
export interface IPicGoCloudPageByIdResult {
  page: IPicGoCloudPageInfo
  cacheWindowSeconds: number | null
}
