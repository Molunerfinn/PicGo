import { describe, expect, it } from 'vitest'
import {
  getRendererBaseUrlFromArgv,
  isSafeExternalUrl,
  isTrustedRendererUrl,
  RENDERER_BASE_URL_ARG_PREFIX,
  WebUrlProtocols
} from '#/utils/urlSecurity'

describe('isSafeExternalUrl', () => {
  it.each([
    'https://picgo.app/',
    'http://example.com/path?q=1#x',
    'mailto:someone@example.com'
  ])('allows %s', (url) => {
    expect(isSafeExternalUrl(url)).toBe(true)
  })

  it.each([
    ['file URL', 'file:///etc/passwd'],
    ['windows file URL', 'file:///C:/Windows/System32/calc.exe'],
    ['javascript', 'javascript:alert(1)'],
    ['smb share', 'smb://attacker/share'],
    ['UNC-like', '\\\\attacker\\share\\x.exe'],
    ['custom app protocol', 'ms-msdt:/id PCWDiagnostic'],
    ['data URL', 'data:text/html,<script>alert(1)</script>'],
    ['relative path', '../x.html'],
    ['empty', ''],
    ['non-string', 42]
  ])('refuses %s', (_label, url) => {
    expect(isSafeExternalUrl(url)).toBe(false)
  })

  it('only allows web links with WebUrlProtocols', () => {
    expect(isSafeExternalUrl('https://picgo.app/', WebUrlProtocols)).toBe(true)
    expect(isSafeExternalUrl('mailto:someone@example.com', WebUrlProtocols)).toBe(false)
  })
})

describe('isTrustedRendererUrl', () => {
  const packagedBase = 'file:///Applications/PicGo.app/Contents/Resources/app.asar/dist_electron/renderer/index.html'
  const devBase = 'http://localhost:5173/'

  it('trusts the packaged renderer page with any hash or query', () => {
    expect(isTrustedRendererUrl(packagedBase, packagedBase, 'darwin')).toBe(true)
    expect(isTrustedRendererUrl(`${packagedBase}#/main/dashboard`, packagedBase, 'darwin')).toBe(true)
    expect(isTrustedRendererUrl(`${packagedBase}?lang=en#tray`, packagedBase, 'darwin')).toBe(true)
  })

  it.each([
    ['another local file', 'file:///tmp/evil.html'],
    ['a sibling file', 'file:///Applications/PicGo.app/Contents/Resources/app.asar/dist_electron/renderer/other.html'],
    ['a path climbing out and back', 'file:///Applications/PicGo.app/Contents/Resources/app.asar/dist_electron/x/../renderer/index.html.evil'],
    ['a UNC host', 'file://attacker/Applications/PicGo.app/Contents/Resources/app.asar/dist_electron/renderer/index.html'],
    ['a website', 'https://evil.example/'],
    ['the dev server', 'http://localhost:5173/'],
    ['a data URL', 'data:text/html,hi'],
    ['about:blank', 'about:blank'],
    ['garbage', 'not a url']
  ])('does not trust %s in the packaged app', (_label, url) => {
    expect(isTrustedRendererUrl(url, packagedBase, 'darwin')).toBe(false)
  })

  it('compares Windows file paths case-insensitively and decodes them', () => {
    const windowsBase = 'file:///C:/Program%20Files/PicGo/resources/app.asar/dist_electron/renderer/index.html'

    expect(isTrustedRendererUrl('file:///c:/program files/PicGo/resources/app.asar/dist_electron/renderer/index.html#/mini', windowsBase, 'win32')).toBe(true)
    expect(isTrustedRendererUrl('file:///c:/program files/PicGo/resources/app.asar/dist_electron/renderer/index.html', windowsBase, 'darwin')).toBe(false)
    expect(isTrustedRendererUrl('file:///C:/Users/x/Downloads/index.html', windowsBase, 'win32')).toBe(false)
  })

  it('trusts every page of the dev server origin and nothing else', () => {
    expect(isTrustedRendererUrl('http://localhost:5173/#/main/dashboard', devBase, 'darwin')).toBe(true)
    expect(isTrustedRendererUrl('http://localhost:5173/@vite/client', devBase, 'darwin')).toBe(true)
    expect(isTrustedRendererUrl('http://localhost:5174/', devBase, 'darwin')).toBe(false)
    expect(isTrustedRendererUrl('http://127.0.0.1:5173/', devBase, 'darwin')).toBe(false)
    expect(isTrustedRendererUrl('https://localhost:5173/', devBase, 'darwin')).toBe(false)
    expect(isTrustedRendererUrl('file:///tmp/index.html', devBase, 'darwin')).toBe(false)
  })

  it('trusts nothing without a valid base URL', () => {
    expect(isTrustedRendererUrl(packagedBase, '', 'darwin')).toBe(false)
    expect(isTrustedRendererUrl('data:text/html,hi', 'data:text/html,hi', 'darwin')).toBe(false)
    expect(isTrustedRendererUrl(null, packagedBase, 'darwin')).toBe(false)
  })
})

describe('getRendererBaseUrlFromArgv', () => {
  it('reads the base URL main passed to the renderer', () => {
    expect(getRendererBaseUrlFromArgv(['electron', '--type=renderer', `${RENDERER_BASE_URL_ARG_PREFIX}http://localhost:5173/`])).toBe('http://localhost:5173/')
  })

  it('is empty when the switch is missing', () => {
    expect(getRendererBaseUrlFromArgv(['electron', '--type=renderer'])).toBe('')
  })
})
