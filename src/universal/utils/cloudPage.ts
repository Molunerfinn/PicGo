import {
  IPicGoCloudPageSourceType,
  PICGO_CLOUD_PAGE_SOURCE_EXTENSIONS
} from '#/types/cloudPage'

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
