// @vitest-environment jsdom

import { describe, expect, it } from 'vitest'

import { sanitizeUntrustedHtml } from '@/utils/untrusted-html'

const parse = (html: string) => {
  const container = document.createElement('div')
  container.innerHTML = sanitizeUntrustedHtml(html)
  return container
}

describe('sanitizeUntrustedHtml', () => {
  it.each([
    ['form', '<form action="https://evil.example/"><input name="q"></form>', 'form'],
    ['submit button', '<button type="submit">Go</button>', 'button'],
    ['textarea', '<textarea>x</textarea>', 'textarea'],
    ['select', '<select><option>1</option></select>', 'select'],
    ['style', '<style>body{display:none}</style><p>x</p>', 'style'],
    ['meta refresh', '<meta http-equiv="refresh" content="0;url=https://evil.example/"><p>x</p>', 'meta'],
    ['base', '<base href="https://evil.example/"><p>x</p>', 'base'],
    ['stylesheet link', '<link rel="stylesheet" href="https://evil.example/x.css"><p>x</p>', 'link'],
    ['script', '<script>alert(1)</script><p>x</p>', 'script'],
    ['iframe', '<iframe src="https://evil.example/"></iframe>', 'iframe']
  ])('removes %s', (_label, html, selector) => {
    expect(parse(html).querySelector(selector)).toBeNull()
  })

  it('removes attributes that submit forms or open new windows', () => {
    const container = parse('<input type="image" formaction="https://evil.example/" form="f"><a href="https://example.com/" target="_blank">x</a>')

    expect(container.querySelector('[formaction]')).toBeNull()
    expect(container.querySelector('[form]')).toBeNull()
    expect(container.querySelector('[target]')).toBeNull()
    expect(container.querySelector('a')?.getAttribute('href')).toBe('https://example.com/')
  })

  it('drops javascript: links and event handlers', () => {
    const container = parse('<a href="javascript:alert(1)" onclick="alert(1)">x</a><img src="x" onerror="alert(1)">')

    expect(container.querySelector('a')?.hasAttribute('href')).toBe(false)
    expect(container.querySelector('[onclick]')).toBeNull()
    expect(container.querySelector('[onerror]')).toBeNull()
  })

  it('keeps ordinary README markup', () => {
    const container = parse('<h2 id="usage">Usage</h2><p><strong>bold</strong> <code>code</code></p><input type="checkbox" checked disabled><table><tr><td>1</td></tr></table>')

    expect(container.querySelector('h2#usage')).not.toBeNull()
    expect(container.querySelector('strong')).not.toBeNull()
    expect(container.querySelector('input[type="checkbox"]')).not.toBeNull()
    expect(container.querySelector('table')).not.toBeNull()
  })
})
