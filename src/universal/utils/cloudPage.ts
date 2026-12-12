import {
  IPicGoCloudPageSourceType,
  PICGO_CLOUD_PAGE_RECENT_LIMIT,
  PICGO_CLOUD_PAGE_SOURCE_EXTENSIONS,
  type IPicGoCloudPageRecentFile
} from '#/types/cloudPage'

function isRecord (value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function getExtension (filePath: string) {
  const name = filePath.split(/[\\/]/).pop() ?? ''
  const index = name.lastIndexOf('.')
  return index > 0 ? name.slice(index).toLowerCase() : ''
}

/** Whether the file can be saved as a page (Markdown or HTML, judged by its extension). */
export function isPicGoCloudPageSourceFile (filePath: string) {
  return PICGO_CLOUD_PAGE_SOURCE_EXTENSIONS.includes(getExtension(filePath))
}

/** Source type PicGo-Core uses for this file: `.html`/`.htm` are HTML, everything else is Markdown. */
export function getPicGoCloudPageSourceType (filePath: string) {
  const extension = getExtension(filePath)
  return extension === '.html' || extension === '.htm'
    ? IPicGoCloudPageSourceType.HTML
    : IPicGoCloudPageSourceType.MARKDOWN
}

function normalizeRecentFile (value: unknown): IPicGoCloudPageRecentFile | null {
  if (!isRecord(value)) return null
  const { path, userId, pageId } = value
  if (typeof path !== 'string' || path === '' || typeof userId !== 'string' || userId === '' || typeof pageId !== 'string' || pageId === '') {
    return null
  }

  return {
    path,
    userId,
    pageId,
    title: typeof value.title === 'string' ? value.title : '',
    sourceType: value.sourceType === IPicGoCloudPageSourceType.HTML ? IPicGoCloudPageSourceType.HTML : getPicGoCloudPageSourceType(path),
    savedAt: typeof value.savedAt === 'string' ? value.savedAt : '',
    customTitle: typeof value.customTitle === 'string' ? value.customTitle : '',
    cover: typeof value.cover === 'string' ? value.cover : ''
  }
}

/**
 * Normalizes the persisted `settings.picgoCloud.recentPages` list: drops invalid entries and duplicates (same file and
 * account, first one wins) and keeps at most `PICGO_CLOUD_PAGE_RECENT_LIMIT` entries.
 */
export function normalizePicGoCloudPageRecentFiles (value: unknown): IPicGoCloudPageRecentFile[] {
  if (!Array.isArray(value)) return []

  const seen = new Set<string>()
  const result: IPicGoCloudPageRecentFile[] = []
  for (const item of value) {
    const entry = normalizeRecentFile(item)
    if (!entry) continue
    const key = `${entry.userId}\n${entry.path}`
    if (seen.has(key)) continue
    seen.add(key)
    result.push(entry)
    if (result.length >= PICGO_CLOUD_PAGE_RECENT_LIMIT) break
  }

  return result
}
