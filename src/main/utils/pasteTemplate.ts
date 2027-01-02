import { IPasteStyle } from '#/types/enum'
import { handleUrlEncodeWithSetting } from './common'

const formatMarkdownDestination = (url: string) => {
  // Angle-delimited destinations allow unmatched parentheses without changing the URL.
  let depth = 0
  for (const character of url) {
    if (character === '(') {
      depth++
    } else if (character === ')') {
      if (depth === 0) return `<${url}>`
      depth--
    }
  }
  return depth === 0 ? url : `<${url}>`
}

const formatCustomLink = (customLink: string, item: ImgInfo) => {
  const rawFileName = item.fileName || ''
  const extName = item.extname || ''
  const fileName = extName && rawFileName.endsWith(extName)
    ? rawFileName.slice(0, -extName.length)
    : rawFileName
  const url = item.url || item.imgUrl || ''
  const formatObj: Record<string, string> = {
    url,
    fileName,
    extName
  }
  return customLink.replace(/\$(url|fileName|extName)/g, (_, key: string) => formatObj[key])
}

export default (style: IPasteStyle, item: ImgInfo, customLink: string | undefined) => {
  const pasteUrl = item.url || item.imgUrl || ''
  const url = handleUrlEncodeWithSetting(pasteUrl)
  const _customLink = customLink || '$url'
  const tpl = {
    markdown: `![](${formatMarkdownDestination(url)})`,
    HTML: `<img src="${url}"/>`,
    URL: url,
    UBB: `[IMG]${url}[/IMG]`,
    Custom: formatCustomLink(_customLink, {
      ...item,
      url
    })
  }
  return tpl[style]
}
