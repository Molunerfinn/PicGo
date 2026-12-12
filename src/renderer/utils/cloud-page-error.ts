import type { TFunction } from 'i18next'
import { IPicGoCloudPageErrorCode } from '#/types/cloudPage'

/** Error of a failed Pages RPC call, keeping the error code so callers can offer the right way out. */
export class PicGoCloudPageRequestError extends Error {
  readonly code: string | null

  constructor (message: string, code?: string | null) {
    super(message)
    this.name = 'PicGoCloudPageRequestError'
    this.code = code ?? null
  }
}

export interface PicGoCloudPageErrorState {
  code: string | null
  message: string
}

export function toPicGoCloudPageError (error: unknown): PicGoCloudPageErrorState {
  if (error instanceof PicGoCloudPageRequestError) {
    return { code: error.code, message: error.message }
  }
  return { code: null, message: error instanceof Error ? error.message : String(error) }
}

/**
 * Maps a Pages error code to a message that says what happened and what to do. Codes without a specific message fall
 * back to the (already localized) message from PicGo-Core.
 */
export function resolvePicGoCloudPageErrorMessage (t: TFunction, error: PicGoCloudPageErrorState): string {
  switch (error.code) {
    case IPicGoCloudPageErrorCode.LOGIN_REQUIRED:
      return t('PICGO_CLOUD_PAGE_ERROR_LOGIN_REQUIRED')
    case IPicGoCloudPageErrorCode.AUTHORING_DISABLED:
      return t('PICGO_CLOUD_PAGE_ERROR_AUTHORING_DISABLED')
    case IPicGoCloudPageErrorCode.SOURCE_UNREADABLE:
      return t('PICGO_CLOUD_PAGE_ERROR_SOURCE_UNREADABLE')
    case IPicGoCloudPageErrorCode.COVER_NOT_FOUND:
      return t('PICGO_CLOUD_PAGE_ERROR_COVER_NOT_FOUND')
    case IPicGoCloudPageErrorCode.COVER_UNSUPPORTED:
      return t('PICGO_CLOUD_PAGE_ERROR_COVER_UNSUPPORTED')
    case IPicGoCloudPageErrorCode.NOT_BOUND:
      return t('PICGO_CLOUD_PAGE_ERROR_NOT_BOUND')
    case IPicGoCloudPageErrorCode.NOT_FOUND:
      return t('PICGO_CLOUD_PAGE_ERROR_NOT_FOUND')
    case IPicGoCloudPageErrorCode.DRAFT_CONFLICT:
      return t('PICGO_CLOUD_PAGE_ERROR_DRAFT_CONFLICT')
    case IPicGoCloudPageErrorCode.PUBLICATION_CONFLICT:
      return t('PICGO_CLOUD_PAGE_ERROR_PUBLICATION_CONFLICT')
    case IPicGoCloudPageErrorCode.LOCAL_CHANGED:
      return t('PICGO_CLOUD_PAGE_ERROR_LOCAL_CHANGED')
    case IPicGoCloudPageErrorCode.SOURCE_TYPE_MISMATCH:
      return t('PICGO_CLOUD_PAGE_ERROR_SOURCE_TYPE_MISMATCH')
    case IPicGoCloudPageErrorCode.HTML_TOO_LARGE:
      return t('PICGO_CLOUD_PAGE_ERROR_HTML_TOO_LARGE')
    case IPicGoCloudPageErrorCode.OPERATION_PENDING:
      return t('PICGO_CLOUD_PAGE_ERROR_OPERATION_PENDING')
    case IPicGoCloudPageErrorCode.LOCKED:
    case IPicGoCloudPageErrorCode.BUSY:
      return t('PICGO_CLOUD_PAGE_ERROR_BUSY')
    case IPicGoCloudPageErrorCode.COUNT_LIMIT:
      return t('PICGO_CLOUD_PAGE_ERROR_COUNT_LIMIT')
    case IPicGoCloudPageErrorCode.PUBLISHING_UNAVAILABLE:
      return t('PICGO_CLOUD_PAGE_ERROR_PUBLISHING_UNAVAILABLE')
    case IPicGoCloudPageErrorCode.UNSUPPORTED_SOURCE:
      return t('PICGO_CLOUD_PAGE_ERROR_UNSUPPORTED_SOURCE')
    case IPicGoCloudPageErrorCode.UNSUPPORTED_OPERATION:
      return t('PICGO_CLOUD_PAGE_ERROR_UNSUPPORTED_OPERATION')
    default:
      return error.message || t('PICGO_CLOUD_PAGE_ERROR_UNKNOWN')
  }
}

/** Errors a save can recover from by saving into a new page instead. */
export function canSaveAsNewPage (code: string | null) {
  return code === IPicGoCloudPageErrorCode.DRAFT_CONFLICT
    || code === IPicGoCloudPageErrorCode.SOURCE_TYPE_MISMATCH
    || code === IPicGoCloudPageErrorCode.NOT_FOUND
}

/** Errors a save can recover from by overwriting the cloud draft. */
export function canReplaceCloudDraft (code: string | null) {
  return code === IPicGoCloudPageErrorCode.DRAFT_CONFLICT
}
