// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { PluginLogo } from '@/components/main/plugins/plugin-logo'
import { pluginDefaultLogoUrl } from '@/components/main/plugins/utils'

const base = 'https://cdn.jsdelivr.net/npm/picgo-plugin-x'

describe('PluginLogo', () => {
  it('tries the next logo file name when one fails, then the default logo', () => {
    render(<PluginLogo src={`${base}/logo.webp`} alt="x logo" />)
    const image = screen.getByAltText('x logo') as HTMLImageElement
    expect(image.src).toBe(`${base}/logo.webp`)

    fireEvent.error(image)
    expect(image.src).toBe(`${base}/logo.png`)

    for (const name of ['logo.jpg', 'logo.jpeg', 'logo.svg', 'logo.gif']) {
      fireEvent.error(image)
      expect(image.src).toBe(`${base}/${name}`)
    }

    fireEvent.error(image)
    expect(image.src).toBe(pluginDefaultLogoUrl)

    // The default logo failing too must not loop.
    fireEvent.error(image)
    expect(image.src).toBe(pluginDefaultLogoUrl)
  })

  it('shows the default logo when the plugin has none', () => {
    render(<PluginLogo src="  " alt="y logo" />)
    expect((screen.getByAltText('y logo') as HTMLImageElement).src).toBe(pluginDefaultLogoUrl)
  })
})
