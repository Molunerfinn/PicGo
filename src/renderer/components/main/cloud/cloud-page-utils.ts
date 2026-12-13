import {
  IPicGoCloudPageSourceType,
  IPicGoCloudPageStatus,
  type IPicGoCloudPageInfo,
  type IPicGoCloudPageSummary
} from '#/types/cloudPage'

export type CloudPageStateFields = Pick<IPicGoCloudPageSummary, 'status' | 'online' | 'hasUnpublishedChanges'>

export function getFileName (filePath: string) {
  return filePath.split(/[\\/]/).pop() || filePath
}

/** Publishing makes sense for a page that is not online yet, or online with a newer draft. */
export function canPublishPage (page: CloudPageStateFields) {
  return page.status !== IPicGoCloudPageStatus.TAKEN_DOWN && (!page.online || page.hasUnpublishedChanges)
}

/** The web editor only edits Markdown pages. */
export function getPageEditorUrl (page: IPicGoCloudPageInfo) {
  return page.sourceType === IPicGoCloudPageSourceType.MARKDOWN ? page.draftUrl : null
}

/** Page numbers to show: always the first and last, a window around the current page, and ellipses for the gaps. */
export function getVisiblePageNumbers (current: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1)
  const start = Math.max(2, Math.min(current - 1, totalPages - 4))
  const end = Math.min(totalPages - 1, Math.max(current + 1, 5))
  const numbers: Array<number | 'ellipsis'> = [1]
  if (start > 2) numbers.push('ellipsis')
  for (let page = start; page <= end; page++) numbers.push(page)
  if (end < totalPages - 1) numbers.push('ellipsis')
  numbers.push(totalPages)
  return numbers
}
