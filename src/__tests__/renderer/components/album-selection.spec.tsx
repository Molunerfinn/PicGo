// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { PicGoAlbum } from '@/components/main/album/picgo-album'
import type { MasonryViewProps } from '@/components/main/album/masonry-view'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@/components/ui/sidebar-context', () => ({ useSidebar: () => ({ state: 'expanded' }) }))
vi.mock('@/queries/picgo-cloud', () => ({ usePicGoCloudUserInfo: () => ({ isPaid: false }) }))
vi.mock('@/store/app-actions', () => ({ appActions: { ensureHydrated: async () => {} } }))
vi.mock('@/adapters/album', () => ({
  albumAdapter: {
    getAlbumItems: async () => [
      { id: 'cat', fileName: 'cat.png', type: 'demo' },
      { id: 'dog', fileName: 'dog.png', type: 'demo' }
    ]
  }
}))

vi.mock('@/components/main/album/album-sidebar', () => ({ AlbumSidebar: () => null, allPhotosKey: 'all' }))
vi.mock('@/components/main/album/album-inspector', () => ({ AlbumInspector: () => null }))
vi.mock('@/components/main/album/album-preview', () => ({ AlbumPreview: () => null }))
vi.mock('@/components/main/album/masonry-view', () => ({
  MasonryView: ({ images, selectedSet, onCardClick }: MasonryViewProps) => images.map(image => (
    <button key={image.id} aria-pressed={selectedSet.has(image.id)} onClick={() => onCardClick(image.id)}>
      {image.name}
    </button>
  ))
}))

async function clickMenuItem (name: string) {
  fireEvent.click(screen.getByRole('button', { name: 'ALBUM_MENU' }))
  fireEvent.click(await screen.findByRole('menuitem', { name }))
}

it('selects the visible photo when only a hidden photo is selected', async () => {
  render(<PicGoAlbum />)
  fireEvent.click(await screen.findByText('cat.png'))
  fireEvent.change(screen.getByRole('textbox', { name: 'SEARCH' }), { target: { value: 'dog' } })
  expect(screen.queryByText('cat.png')).toBeNull()

  await clickMenuItem('SELECT_ALL')
  expect(screen.getByText('dog.png')).toHaveAttribute('aria-pressed', 'true')
})

it('clears the visible selection when another selected photo is hidden', async () => {
  render(<PicGoAlbum />)
  await screen.findByText('cat.png')
  await clickMenuItem('SELECT_ALL')
  fireEvent.change(screen.getByRole('textbox', { name: 'SEARCH' }), { target: { value: 'dog' } })

  await clickMenuItem('ALBUM_CLEAR_SELECTION')
  expect(screen.getByText('dog.png')).toHaveAttribute('aria-pressed', 'false')
})
