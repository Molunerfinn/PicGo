const runtimeProcess = typeof process !== 'undefined' ? process : undefined

export const isUrl = (url: string): boolean => (url.startsWith('http://') || url.startsWith('https://'))

export interface IParseNewlineSeparatedUrlsResult {
  urls: string[]
  invalidLines: string[]
}

export interface IParseNewlineSeparatedUrlsOptions {
  source?: 'plain' | 'uri-list'
}

export const parseNewlineSeparatedUrls = (
  input: string,
  options: IParseNewlineSeparatedUrlsOptions = {}
): IParseNewlineSeparatedUrlsResult => {
  const source = options.source || 'plain'
  const urls: string[] = []
  const invalidLines: string[] = []
  const seen = new Set<string>()

  const splitConcatenatedUrls = (line: string): string[] => {
    const indexes: number[] = []
    const re = /https?:\/\//g
    let match: RegExpExecArray | null = null
    while ((match = re.exec(line))) {
      const index = match.index
      if (index === 0) {
        indexes.push(index)
        continue
      }
      const prevChar = line[index - 1]
      if (prevChar === '=' || prevChar === '?' || prevChar === '&' || prevChar === '#') continue
      indexes.push(index)
    }

    if (indexes.length <= 1) return [line]

    return indexes.map((startIndex, i) => {
      const endIndex = indexes[i + 1] || line.length
      return line.slice(startIndex, endIndex)
    })
  }

  const normalizedInput = input
    .split('\u0000').join('\n')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')

  normalizedInput.split('\n').forEach((rawLine) => {
    const line = rawLine.trim()
    if (!line) return
    if (source === 'uri-list' && line.startsWith('#')) return

    if (!isUrl(line)) {
      invalidLines.push(rawLine)
      return
    }

    const parts = splitConcatenatedUrls(line)
    parts.forEach((part) => {
      if (seen.has(part)) return
      urls.push(part)
      seen.add(part)
    })
  })

  return {
    urls,
    invalidLines
  }
}

export const extractHttpUrlsFromText = (text: string): string[] => {
  const urls: string[] = []
  const seen = new Set<string>()
  const matches = text.match(/https?:\/\/[^\s<>"']+/g) || []

  matches.forEach((match) => {
    const maybeUrl = match.replace(/[)\]}>.,;:!?]+$/, '')

    if (seen.has(maybeUrl)) return
    if (!isUrl(maybeUrl)) return

    urls.push(maybeUrl)
    seen.add(maybeUrl)
  })

  return urls
}

/**
 * Encode a URL for output. Escapes that are already in the URL stay as they are:
 * uploaders return `icon%402x.png` for `icon@2x.png`, and encoding its `%` again breaks the link.
 */
export const handleUrlEncode = (url: string): string => {
  return encodeURI(url).replace(/%25([0-9a-f]{2})/gi, '%$1')
}

/**
 * streamline the full plugin name to a simple one
 * for example:
 * 1. picgo-plugin-xxx -> xxx
 * 2. @xxx/picgo-plugin-yyy -> yyy
 * @param name pluginFullName
 */
export const handleStreamlinePluginName = (name: string) => {
  if (/^@[^/]+\/picgo-plugin-/.test(name)) {
    return name.replace(/^@[^/]+\/picgo-plugin-/, '')
  } else {
    return name.replace(/picgo-plugin-/, '')
  }
}

/**
 * for just simple clone an object
 */
export const simpleClone = (obj: any) => {
  return JSON.parse(JSON.stringify(obj))
}

export const enforceNumber = (num: number | string) => {
  return isNaN(Number(num)) ? 0 : Number(num)
}

export const isDev = runtimeProcess?.env.NODE_ENV === 'development'

export const trimValues = (obj: IStringKeyMap) => {
  const newObj = {} as IStringKeyMap
  Object.keys(obj).forEach(key => {
    newObj[key] = typeof obj[key] === 'string' ? obj[key].trim() : obj[key]
  })
  return newObj
}

export const isMacOS = runtimeProcess?.platform === 'darwin'
export const isWindows = runtimeProcess?.platform === 'win32'
export const isLinux = runtimeProcess?.platform === 'linux'
