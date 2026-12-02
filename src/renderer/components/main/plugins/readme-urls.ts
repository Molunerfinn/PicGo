import { PLUGIN_CDN_NPM_BASE_URL, PLUGIN_README_OPENABLE_PROTOCOLS } from "@/utils/consts"

// `scheme:` at the start means the URL is absolute (http:, https:, data:, mailto:, file:, javascript:, ...).
const URL_SCHEME_PATTERN = /^[a-z][a-z\d+.-]*:/i

interface SrcsetCandidate {
  url: string
  descriptor: string
}

/**
 * jsDelivr folder of a published plugin package, ending with `/`. Pinned to `version` when it is known, otherwise jsDelivr serves the latest version.
 */
export function buildPluginCdnBaseUrl(fullName: string, version?: string) {
  const normalizedVersion = version?.trim() ?? ""
  return `${PLUGIN_CDN_NPM_BASE_URL}${fullName}${normalizedVersion ? `@${normalizedVersion}` : ""}/`
}

/**
 * Resolves a README-relative URL (`./logo.webp`, `docs/a.png`, `/docs/a.png`) against a plugin package folder URL.
 *
 * Returns `null` when the value should be left as it is:
 * - absolute URLs (`https:`, `data:`, `mailto:`, `file:` ...), protocol-relative `//host/...` and pure `#fragment` links;
 * - paths that climb out of the package root (`../x.png`): for a jsDelivr base they would point at an unrelated URL, for a local base at files outside the plugin, so neither is resolved.
 *
 * A leading `/` means "from the package root", like GitHub does for repository files, not "from the host root".
 */
export function resolvePluginReadmeUrl(rawUrl: string, baseUrl: string): string | null {
  const value = rawUrl.trim()

  if (!value || value.startsWith("#") || value.startsWith("//") || URL_SCHEME_PATTERN.test(value)) {
    return null
  }

  try {
    const base = new URL(baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`)
    const resolved = new URL(value.startsWith("/") ? `.${value}` : value, base)

    // Also catches inputs the scheme check misses but the URL parser still turns into another origin, e.g. `\\host\x` or `java\nscript:`.
    const staysInPackage =
      resolved.protocol === base.protocol &&
      resolved.host === base.host &&
      resolved.pathname.startsWith(base.pathname)

    return staysInPackage ? resolved.href : null
  } catch {
    return null
  }
}

function parseSrcset(srcset: string): SrcsetCandidate[] {
  const candidates: SrcsetCandidate[] = []
  let index = 0

  while (index < srcset.length) {
    while (index < srcset.length && /[\s,]/.test(srcset[index])) {
      index += 1
    }

    if (index >= srcset.length) {
      break
    }

    const urlStart = index

    while (index < srcset.length && !/\s/.test(srcset[index])) {
      index += 1
    }

    const rawUrl = srcset.slice(urlStart, index)

    // `a.png,b.png 2x`: a URL ending with commas has no descriptor.
    if (rawUrl.endsWith(",")) {
      candidates.push({ url: rawUrl.replace(/,+$/, ""), descriptor: "" })
      continue
    }

    const commaIndex = srcset.indexOf(",", index)
    const descriptorEnd = commaIndex < 0 ? srcset.length : commaIndex

    candidates.push({ url: rawUrl, descriptor: srcset.slice(index, descriptorEnd).trim() })
    index = descriptorEnd
  }

  return candidates
}

/**
 * Resolves every URL in a `srcset` with {@link resolvePluginReadmeUrl}.
 *
 * Returns `null` (leave the attribute untouched) unless every candidate is relative and resolvable. Mixed values are rare, and keeping them as written means an authored absolute URL never rides along with our resolved ones.
 */
export function resolvePluginReadmeSrcset(srcset: string, baseUrl: string): string | null {
  const candidates = parseSrcset(srcset)

  if (candidates.length === 0) {
    return null
  }

  const resolvedCandidates: string[] = []

  for (const candidate of candidates) {
    const resolvedUrl = resolvePluginReadmeUrl(candidate.url, baseUrl)

    if (!resolvedUrl) {
      return null
    }

    resolvedCandidates.push(candidate.descriptor ? `${resolvedUrl} ${candidate.descriptor}` : resolvedUrl)
  }

  return resolvedCandidates.join(", ")
}

/**
 * Returns the URL a clicked README link may open outside the app, or `null`.
 *
 * Only absolute `http:`, `https:` and `mailto:` links qualify. Relative links that could not be resolved, and anything like `file:`, are never handed to `shell.openExternal`, which would otherwise open or run local files.
 */
export function resolveOpenableReadmeLink(href: string): string | null {
  const value = href.trim()

  if (!URL_SCHEME_PATTERN.test(value)) {
    return null
  }

  try {
    const url = new URL(value)
    return PLUGIN_README_OPENABLE_PROTOCOLS.includes(url.protocol) ? url.href : null
  } catch {
    return null
  }
}
