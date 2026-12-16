import path from 'path'
import { describe, expect, it } from 'vitest'
import { resolvePathInside } from '~/main/utils/pathSecurity'

describe('resolvePathInside', () => {
  const base = '/Users/me/Library/Application Support/picgo'

  it('resolves files inside the folder', () => {
    expect(resolvePathInside(base, 'data.json', path.posix)).toBe(`${base}/data.json`)
    expect(resolvePathInside(base, 'picgo.log', path.posix)).toBe(`${base}/picgo.log`)
    expect(resolvePathInside(`${base}/node_modules`, '@scope/picgo-plugin-x', path.posix)).toBe(`${base}/node_modules/@scope/picgo-plugin-x`)
    expect(resolvePathInside(base, 'a/../data.json', path.posix)).toBe(`${base}/data.json`)
  })

  it.each([
    ['parent traversal', '../../../../Applications/Calculator.app'],
    ['nested traversal', 'logs/../../secret'],
    ['traversal to a sibling with the same prefix', '../picgo-evil/x'],
    ['absolute path', '/etc/passwd'],
    ['the folder itself', '.'],
    ['empty', ''],
    ['null byte', 'data.json\0.exe'],
    ['non-string', { path: 'data.json' }]
  ])('refuses %s', (_label, value) => {
    expect(resolvePathInside(base, value, path.posix)).toBeNull()
  })

  it('handles Windows paths', () => {
    const winBase = 'C:\\Users\\me\\AppData\\Roaming\\picgo'

    expect(resolvePathInside(winBase, 'data.json', path.win32)).toBe(`${winBase}\\data.json`)
    expect(resolvePathInside(winBase, '..\\..\\Desktop\\evil.exe', path.win32)).toBeNull()
    expect(resolvePathInside(winBase, '../../Desktop/evil.exe', path.win32)).toBeNull()
    expect(resolvePathInside(winBase, 'D:\\evil.exe', path.win32)).toBeNull()
    expect(resolvePathInside(winBase, '\\\\attacker\\share\\evil.exe', path.win32)).toBeNull()
    expect(resolvePathInside(winBase, 'D:evil.exe', path.win32)).toBeNull()
  })
})
