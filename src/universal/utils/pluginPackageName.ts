/** Longest package name the npm registry accepts */
const NPM_PACKAGE_NAME_MAX_LENGTH = 214

// A strict subset of valid npm package names: lowercase URL-safe characters, each segment starting with a letter or digit, and an optional scope. The name is passed to `npm install`, so it must never be read as a CLI flag, a path, a URL, a git spec or a version range.
const pluginPackageNamePattern = /^(?:@[a-z0-9][a-z0-9._-]*\/)?picgo-plugin-[a-z0-9][a-z0-9._-]*$/
// npm treats a spec ending in a tarball extension as a local file.
const tarballSuffixPattern = /\.(?:tgz|tar|tar\.gz)$/

/** Whether `name` is a plain PicGo plugin package name (`picgo-plugin-x` or `@scope/picgo-plugin-x`) that is safe to hand to `npm install`. */
export function isValidPluginPackageName (name: unknown): name is string {
  return typeof name === 'string' &&
    name.length <= NPM_PACKAGE_NAME_MAX_LENGTH &&
    pluginPackageNamePattern.test(name) &&
    !tarballSuffixPattern.test(name)
}
