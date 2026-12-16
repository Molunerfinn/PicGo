import path from 'path'

/**
 * Resolves `relativePath` against `baseDir` and returns the absolute path only when it stays inside `baseDir`: absolute paths, `..` segments climbing out, and the folder itself are refused with `null`.
 *
 * The check is on the path text, not on symlink targets, on purpose: users may symlink files in the PicGo folder (for example `data.json` into a synced folder), and plugins imported from a local folder are symlinks in `node_modules`.
 */
export function resolvePathInside (baseDir: string, relativePath: unknown, pathModule: path.PlatformPath = path): string | null {
  if (typeof relativePath !== 'string' || relativePath.length === 0 || relativePath.includes('\0')) {
    return null
  }
  if (pathModule.isAbsolute(relativePath)) {
    return null
  }

  const base = pathModule.resolve(baseDir)
  const resolved = pathModule.resolve(base, relativePath)
  const relative = pathModule.relative(base, resolved)

  if (relative === '' || relative === '..' || relative.startsWith(`..${pathModule.sep}`) || pathModule.isAbsolute(relative)) {
    return null
  }

  return resolved
}
