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
