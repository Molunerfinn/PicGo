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
  const fileName = item.fileName!.replace(new RegExp(`\\${item.extname}$`), '')
  const url = item.url || item.imgUrl
  const extName = item.extname
  const formatObj = {
    url,
    fileName,
    extName
  }
  const keys = Object.keys(formatObj) as ['url', 'fileName', 'extName']
  keys.forEach(item => {
    if (customLink.indexOf(`$${item}`) !== -1) {
      const reg = new RegExp(`\\$${item}`, 'g')
      customLink = customLink.replace(reg, formatObj[item]!)
    }
  })
  return customLink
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
