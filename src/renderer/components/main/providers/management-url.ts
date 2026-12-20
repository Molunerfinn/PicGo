import { PICGO_CLOUD_UPLOADER_TYPE } from "#/utils/static"

/**
 * Browser management page for built-in uploaders, opened from the provider
 * title in the upload area and in provider settings (issue #379).
 *
 * Plugin uploaders have no known management page, so they resolve to
 * `undefined` and no link is rendered for them. The GitHub uploader is
 * repo-based, so its link is derived from the configured `repo` value and
 * is only offered when that value is a plain `owner/repo` pair.
 */
const PROVIDER_MANAGEMENT_URLS: Record<string, string> = {
  // SM.MS migrated to S.EE; its dashboard is the management page (see FAQ.md).
  smms: "https://s.ee/user/dashboard/",
  tcyun: "https://console.cloud.tencent.com/cos5/bucket",
  aliyun: "https://oss.console.aliyun.com/",
  qiniu: "https://portal.qiniu.com/kodo/bucket",
  upyun: "https://console.upyun.com/services/",
  imgur: "https://imgur.com/upload",
  "aws-s3": "https://s3.console.aws.amazon.com/s3/home",
  [PICGO_CLOUD_UPLOADER_TYPE]: "https://cloud.picgo.app",
}

const GITHUB_REPO_PATTERN = /^[\w.-]+\/[\w.-]+$/

function resolveGitHubManagementUrl(config: Record<string, unknown> | null | undefined): string | undefined {
  const repo = config?.repo
  if (typeof repo !== "string") return undefined

  const normalizedRepo = repo.trim()
  if (!GITHUB_REPO_PATTERN.test(normalizedRepo)) return undefined

  const [owner, repoName] = normalizedRepo.split("/")
  return `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}`
}

export function resolveProviderManagementUrl(
  providerId: string,
  config?: Record<string, unknown> | null
): string | undefined {
  if (providerId === "github") {
    return resolveGitHubManagementUrl(config)
  }

  return PROVIDER_MANAGEMENT_URLS[providerId]
}

/**
 * Pick the config values a provider-level management link should be derived
 * from: the default config when one is set, otherwise the first config.
 */
export function resolveManagementConfigValues(
  configList: ReadonlyArray<Record<string, unknown>> | undefined,
  defaultId?: string
): Record<string, unknown> | undefined {
  if (!configList || configList.length === 0) return undefined

  return configList.find((config) => config._id === defaultId) ?? configList[0]
}
