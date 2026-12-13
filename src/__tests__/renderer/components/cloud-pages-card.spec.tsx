// @vitest-environment jsdom

import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import type { IConfig } from 'picgo'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  IPicGoCloudPageErrorCode,
  IPicGoCloudPageFileKind,
  IPicGoCloudPageFileStatus,
  IPicGoCloudPageSourceType,
  IPicGoCloudPageStatus,
  type IPicGoCloudPageInfo,
  type IPicGoCloudPageSaveResult,
  type IPicGoCloudPageScanResult,
  type IPicGoCloudPageSummary
} from '#/types/cloudPage'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key })
}))

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipContent: () => null
}))

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), warning: vi.fn() })
}))

vi.mock('@/adapters/cloud-page', () => ({
  getPicGoCloudPagePortalUrl: (id: string) => `https://cloud.picgo.app/pages/${id}`,
  getPicGoCloudPagePreviewUrl: (id: string) => `https://cloud.picgo.app/pages/${id}/preview`,
  cloudPageAdapter: {
    chooseFile: vi.fn(),
    scan: vi.fn(),
    save: vi.fn(),
    getStatus: vi.fn(),
    publish: vi.fn(),
    withdraw: vi.fn(),
    list: vi.fn(),
    bind: vi.fn(),
    publishById: vi.fn(),
    withdrawById: vi.fn(),
    showInFolder: vi.fn(),
    copyText: vi.fn(),
    openURL: vi.fn(),
    openAllPages: vi.fn()
  }
}))

import { cloudPageAdapter } from '@/adapters/cloud-page'
import { toast } from 'sonner'
import { CloudPagesCard } from '@/components/main/cloud/cloud-pages-card'
import { useAppStore } from '@/store'
import {
  initialCloudPageConfirmState,
  initialCloudPageDialogState,
  useCloudPageStoreBase
} from '@/store/cloud-page/store'
import { normalizeAppConfig } from '@/store/utils'
import { rendererQueryClient } from '@/queries/query-client'

const MD_PATH = '/notes/post.md'
const picBeds: IPicBedType[] = [{ type: 'github', name: 'GitHub', visible: true }]

function createPage (overrides: Partial<IPicGoCloudPageInfo> = {}): IPicGoCloudPageInfo {
  return {
    id: 'page-1',
    sourceType: IPicGoCloudPageSourceType.MARKDOWN,
    title: 'Hello',
    status: IPicGoCloudPageStatus.DRAFT,
    online: false,
    hasUnpublishedChanges: true,
    draftVersion: 1,
    publicationVersion: 0,
    previewUrl: 'https://cloud.picgo.app/pages/page-1/preview',
    draftUrl: 'https://cloud.picgo.app/pages/page-1',
    publicUrl: null,
    updatedAt: null,
    ...overrides
  }
}

const scanResult: IPicGoCloudPageScanResult = {
  path: MD_PATH,
  sourceType: IPicGoCloudPageSourceType.MARKDOWN,
  suggestedTitle: 'Hello',
  inline: null,
  coverUrl: null,
  uploader: { type: 'github', configName: 'Work' },
  warnings: [{ code: 'SCANNER_FAILED', message: 'scanner broke', file: 'post.md', line: 7 }],
  files: [
    { path: '/notes/new.png', displayPath: './new.png', kind: IPicGoCloudPageFileKind.IMAGE, status: IPicGoCloudPageFileStatus.READY, size: 2048, isCover: false, cachedUrl: null, referenceCount: 1 },
    { path: '/notes/old.png', displayPath: './old.png', kind: IPicGoCloudPageFileKind.IMAGE, status: IPicGoCloudPageFileStatus.READY, size: 1024, isCover: false, cachedUrl: 'https://img/old.png', referenceCount: 1 },
    { path: '/notes/gone.png', displayPath: './gone.png', kind: IPicGoCloudPageFileKind.IMAGE, status: IPicGoCloudPageFileStatus.MISSING, size: null, isCover: false, cachedUrl: null, referenceCount: 1 }
  ]
}

const saveResult: IPicGoCloudPageSaveResult = {
  path: MD_PATH,
  page: createPage(),
  unchanged: false,
  localCopyPath: '/notes/post.picgo.md',
  coverUrl: null,
  uploaded: [{ path: '/notes/new.png', displayPath: './new.png', kind: IPicGoCloudPageFileKind.IMAGE, isCover: false, url: 'https://img/new.png', reason: null }],
  cached: [{ path: '/notes/old.png', displayPath: './old.png', kind: IPicGoCloudPageFileKind.IMAGE, isCover: false, url: 'https://img/old.png', reason: null }],
  failed: [],
  missing: [{ path: '/notes/gone.png', displayPath: './gone.png', kind: IPicGoCloudPageFileKind.IMAGE, isCover: false, url: null, reason: null }],
  skipped: [],
  warnings: []
}

const cloudPage: IPicGoCloudPageSummary = {
  id: 'page-1',
  sourceType: IPicGoCloudPageSourceType.MARKDOWN,
  title: 'Cloud page',
  status: IPicGoCloudPageStatus.ONLINE,
  online: true,
  hasUnpublishedChanges: true,
  draftVersion: 3,
  publicationVersion: 1,
  publicUrl: 'https://p.picgo.app/u/page-1',
  updatedAt: '2026-12-12T08:00:00.000Z'
}

function mockList (items: IPicGoCloudPageSummary[]) {
  vi.mocked(cloudPageAdapter.list).mockResolvedValue({
    success: true,
    data: { items, total: items.length, matchedTotal: items.length, hasMore: false, pageLimit: 10, limit: 20, offset: 0 }
  })
}

function setAppConfig () {
  const config = {
    picBed: { uploader: 'github', current: 'github' },
    settings: { picgoCloud: { pageLocalCopy: true } }
  } as unknown as IConfig
  useAppStore.setState((state) => {
    state.appConfig = normalizeAppConfig(config, picBeds)
    state.picBeds = picBeds
  })
}

function renderCard () {
  // The app provides `rendererQueryClient`; the Pages actions invalidate the list through it.
  rendererQueryClient.clear()
  const client = rendererQueryClient
  return render(
    <QueryClientProvider client={client}>
      <CloudPagesCard user="alice" />
    </QueryClientProvider>
  )
}

describe('CloudPagesCard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useCloudPageStoreBase.setState({
      dialog: initialCloudPageDialogState,
      confirm: initialCloudPageConfirmState,
      busyPaths: {},
      busyPageIds: {},
      lastResult: null
    })
    setAppConfig()
    mockList([])
    // Files are not linked to a page unless a test says so.
    vi.mocked(cloudPageAdapter.getStatus).mockResolvedValue({ success: false, error: 'not bound', code: IPicGoCloudPageErrorCode.NOT_BOUND })
  })

  it('closes the last result and never shows it to another account', async () => {
    const lastResult = { path: '/notes/post.md', page: createPage({ title: 'Saved page' }), save: null }
    useCloudPageStoreBase.setState({ lastResult, resultUser: 'alice' })

    const { unmount } = renderCard()
    expect(await screen.findByRole('region', { name: 'PICGO_CLOUD_PAGE_RESULT_TITLE' })).toBeInTheDocument()

    fireEvent.click(screen.getByLabelText('PICGO_CLOUD_PAGE_RESULT_DISMISS'))
    expect(screen.queryByRole('region', { name: 'PICGO_CLOUD_PAGE_RESULT_TITLE' })).not.toBeInTheDocument()
    unmount()

    useCloudPageStoreBase.setState({ lastResult, resultUser: 'bob' })
    renderCard()
    await waitFor(() => expect(useCloudPageStoreBase.getState().resultUser).toBe('alice'))
    expect(useCloudPageStoreBase.getState().lastResult).toBeNull()
    expect(screen.queryByRole('region', { name: 'PICGO_CLOUD_PAGE_RESULT_TITLE' })).not.toBeInTheDocument()
  })

  it('lists the pages from PicGo Cloud with their actions', async () => {
    mockList([cloudPage])

    renderCard()

    expect(await screen.findByText('Cloud page')).toBeInTheDocument()
    expect(screen.getByText('PICGO_CLOUD_PAGE_TYPE_MARKDOWN')).toBeInTheDocument()
    expect(screen.getByText('PICGO_CLOUD_PAGE_STATUS_ONLINE')).toBeInTheDocument()
    expect(screen.getByText('PICGO_CLOUD_PAGE_STATUS_UNPUBLISHED_CHANGES')).toBeInTheDocument()
    expect(screen.getByText('PICGO_CLOUD_PAGE_UPDATED_AT')).toBeInTheDocument()
    expect(screen.getByLabelText('PICGO_CLOUD_PAGE_COPY_PUBLIC_URL')).toBeInTheDocument()
    // Online with unpublished changes: both publishing the new draft and withdrawing are offered.
    expect(screen.getByLabelText('PICGO_CLOUD_PAGE_PUBLISH')).toBeInTheDocument()
    expect(screen.getByLabelText('PICGO_CLOUD_PAGE_WITHDRAW')).toBeInTheDocument()
    expect(cloudPageAdapter.list).toHaveBeenCalledTimes(1)
    expect(cloudPageAdapter.getStatus).not.toHaveBeenCalled()

    fireEvent.click(screen.getByLabelText('PICGO_CLOUD_PAGE_PREVIEW'))
    expect(cloudPageAdapter.openURL).toHaveBeenCalledWith('https://cloud.picgo.app/pages/page-1/preview')
    fireEvent.click(screen.getByLabelText('PICGO_CLOUD_PAGE_OPEN_IN_CLOUD'))
    expect(cloudPageAdapter.openURL).toHaveBeenCalledWith('https://cloud.picgo.app/pages/page-1')
  })

  it('pages through the list by number and searches titles from page 1', async () => {
    vi.mocked(cloudPageAdapter.list).mockImplementation(async (query = {}) => ({
      success: true,
      data: query.search
        ? { items: [{ ...cloudPage, title: 'Found page' }], total: 45, matchedTotal: 1, hasMore: false, pageLimit: 100, limit: 20, offset: 0 }
        : { items: [{ ...cloudPage, id: `page-${query.offset ?? 0}` }], total: 45, matchedTotal: 45, hasMore: true, pageLimit: 100, limit: 20, offset: query.offset ?? 0 }
    }))

    renderCard()

    expect(await screen.findByText('45 / 100')).toBeInTheDocument()
    fireEvent.click(await screen.findByText('3'))
    await waitFor(() => expect(cloudPageAdapter.list).toHaveBeenLastCalledWith({ limit: 20, offset: 40, search: '' }))
    expect(screen.getByText('3').closest('a')).toHaveAttribute('aria-current', 'page')

    fireEvent.change(screen.getByLabelText('PICGO_CLOUD_PAGE_SEARCH_PLACEHOLDER'), { target: { value: ' Found ' } })
    expect(await screen.findByText('Found page')).toBeInTheDocument()
    expect(cloudPageAdapter.list).toHaveBeenLastCalledWith({ limit: 20, offset: 0, search: 'Found' })
    // One page of matches: no pager.
    expect(screen.queryByText('3')).not.toBeInTheDocument()
  })

  it('publishes a listed page by id with the versions shown in the list', async () => {
    mockList([cloudPage])
    vi.mocked(cloudPageAdapter.publishById).mockResolvedValue({
      success: true,
      data: { page: createPage({ status: IPicGoCloudPageStatus.ONLINE, online: true, hasUnpublishedChanges: false }), cacheWindowSeconds: 60 }
    })

    renderCard()
    fireEvent.click(await screen.findByLabelText('PICGO_CLOUD_PAGE_PUBLISH'))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByText('PICGO_CLOUD_PAGE_PUBLISH'))

    await waitFor(() => expect(cloudPageAdapter.publishById).toHaveBeenCalledWith('page-1', { expectedDraftVersion: 3, expectedPublicationVersion: 1 }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('PICGO_CLOUD_PAGE_PUBLISHED'))
    await waitFor(() => expect(cloudPageAdapter.list).toHaveBeenCalledTimes(2))
  })

  it('updates a listed page from a local file: links it, then opens the save dialog', async () => {
    mockList([cloudPage])
    vi.mocked(cloudPageAdapter.chooseFile).mockResolvedValue({ success: true, data: MD_PATH })
    vi.mocked(cloudPageAdapter.bind).mockResolvedValue({
      success: true,
      data: { path: MD_PATH, page: createPage({ title: 'Cloud page' }), draftChanged: false, localChanged: null, hasPendingOperation: false }
    })
    vi.mocked(cloudPageAdapter.scan).mockResolvedValue({ success: true, data: scanResult })

    renderCard()
    fireEvent.click(await screen.findByLabelText('PICGO_CLOUD_PAGE_UPDATE_FROM_FILE'))

    await waitFor(() => expect(cloudPageAdapter.bind).toHaveBeenCalledWith(MD_PATH, 'page-1'))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('PICGO_CLOUD_PAGE_LINKED_TO')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('PICGO_CLOUD_PAGE_FIELD_TITLE')).toHaveValue('Cloud page')
    expect(cloudPageAdapter.getStatus).not.toHaveBeenCalled()
  })

  it('refuses to update a Markdown page from an HTML file before linking anything', async () => {
    mockList([cloudPage])
    vi.mocked(cloudPageAdapter.chooseFile).mockResolvedValue({ success: true, data: '/site/index.html' })

    renderCard()
    fireEvent.click(await screen.findByLabelText('PICGO_CLOUD_PAGE_UPDATE_FROM_FILE'))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('PICGO_CLOUD_PAGE_ERROR_SOURCE_TYPE_MISMATCH', expect.objectContaining({
      action: expect.objectContaining({ label: 'PICGO_CLOUD_PAGE_SAVE_AS_NEW_PAGE' })
    })))
    expect(cloudPageAdapter.bind).not.toHaveBeenCalled()
  })

  it('confirms the files to upload, then recovers from a draft conflict by replacing the cloud draft', async () => {
    vi.mocked(cloudPageAdapter.chooseFile).mockResolvedValue({ success: true, data: MD_PATH })
    vi.mocked(cloudPageAdapter.scan).mockResolvedValue({ success: true, data: scanResult })
    vi.mocked(cloudPageAdapter.save)
      .mockResolvedValueOnce({ success: false, error: 'conflict', code: IPicGoCloudPageErrorCode.DRAFT_CONFLICT })
      .mockResolvedValueOnce({ success: true, data: saveResult })

    renderCard()
    fireEvent.click(await screen.findByText('PICGO_CLOUD_PAGE_CHOOSE_FILE'))

    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('./new.png')).toBeInTheDocument()
    expect(within(dialog).getByText('PICGO_CLOUD_PAGE_FILE_WILL_UPLOAD')).toBeInTheDocument()
    expect(within(dialog).getByText('PICGO_CLOUD_PAGE_FILE_CACHED')).toBeInTheDocument()
    expect(within(dialog).getByText('PICGO_CLOUD_PAGE_FILE_MISSING')).toBeInTheDocument()
    expect(within(dialog).getByText('GitHub · Work')).toBeInTheDocument()
    expect(within(dialog).getByText('post.md:7')).toBeInTheDocument()

    fireEvent.click(within(dialog).getByText('PICGO_CLOUD_PAGE_SAVE_CONFIRM'))

    expect(await within(dialog).findByText('PICGO_CLOUD_PAGE_ERROR_DRAFT_CONFLICT')).toBeInTheDocument()
    expect(cloudPageAdapter.save).toHaveBeenLastCalledWith(MD_PATH, {
      approvedFiles: ['/notes/new.png', '/notes/old.png'],
      newPage: false,
      replaceCloudDraft: false
    })

    fireEvent.click(within(dialog).getByText('PICGO_CLOUD_PAGE_REPLACE_CLOUD_DRAFT'))

    await waitFor(() => expect(cloudPageAdapter.save).toHaveBeenCalledTimes(2))
    expect(cloudPageAdapter.save).toHaveBeenLastCalledWith(MD_PATH, expect.objectContaining({ replaceCloudDraft: true, newPage: false }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    expect(screen.getByText('/notes/post.picgo.md')).toBeInTheDocument()
    expect(screen.getByText('PICGO_CLOUD_PAGE_EDIT_IN_CLOUD')).toBeInTheDocument()
    expect(screen.getByText('PICGO_CLOUD_PAGE_STATUS_DRAFT')).toBeInTheDocument()
  })

  it('keeps the header and footer fixed and scrolls the form, file list, warnings and errors', async () => {
    vi.mocked(cloudPageAdapter.chooseFile).mockResolvedValue({ success: true, data: MD_PATH })
    vi.mocked(cloudPageAdapter.scan).mockResolvedValue({ success: true, data: scanResult })
    vi.mocked(cloudPageAdapter.save).mockResolvedValue({ success: false, error: 'conflict', code: IPicGoCloudPageErrorCode.DRAFT_CONFLICT })

    renderCard()
    fireEvent.click(await screen.findByText('PICGO_CLOUD_PAGE_CHOOSE_FILE'))

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveClass('flex', 'flex-col', 'max-h-[calc(100vh-4rem)]')
    await within(dialog).findByText('./new.png')
    fireEvent.click(within(dialog).getByText('PICGO_CLOUD_PAGE_SAVE_CONFIRM'))
    await within(dialog).findByText('PICGO_CLOUD_PAGE_ERROR_DRAFT_CONFLICT')

    // The dialog only has a max height, so the scroll area must be a shrinkable flex column for its viewport to scroll.
    const body = within(dialog).getByText('./new.png').closest('[data-slot="scroll-area"]')
    expect(body).toHaveClass('flex', 'min-h-0', 'flex-1', 'flex-col')
    expect(body).toContainElement(within(dialog).getByText('post.md:7'))
    expect(body).toContainElement(within(dialog).getByText('PICGO_CLOUD_PAGE_ERROR_DRAFT_CONFLICT'))
    expect(body).not.toContainElement(within(dialog).getByText('CANCEL'))
    expect(body).not.toContainElement(within(dialog).getByText('PICGO_CLOUD_PAGE_SAVE_CONFIRM'))
  })

  it('saves as a new page when the file was saved to a page of the other type', async () => {
    vi.mocked(cloudPageAdapter.chooseFile).mockResolvedValue({ success: true, data: MD_PATH })
    vi.mocked(cloudPageAdapter.scan).mockResolvedValue({ success: true, data: scanResult })
    vi.mocked(cloudPageAdapter.save)
      .mockResolvedValueOnce({ success: false, error: 'mismatch', code: IPicGoCloudPageErrorCode.SOURCE_TYPE_MISMATCH })
      .mockResolvedValueOnce({ success: true, data: saveResult })

    renderCard()
    fireEvent.click(await screen.findByText('PICGO_CLOUD_PAGE_CHOOSE_FILE'))
    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByText('./new.png')
    fireEvent.click(within(dialog).getByText('PICGO_CLOUD_PAGE_SAVE_CONFIRM'))

    expect(await within(dialog).findByText('PICGO_CLOUD_PAGE_ERROR_SOURCE_TYPE_MISMATCH')).toBeInTheDocument()
    expect(within(dialog).queryByText('PICGO_CLOUD_PAGE_REPLACE_CLOUD_DRAFT')).toBeNull()
    fireEvent.click(within(dialog).getByText('PICGO_CLOUD_PAGE_SAVE_AS_NEW_PAGE'))

    await waitFor(() => expect(cloudPageAdapter.save).toHaveBeenCalledTimes(2))
    expect(cloudPageAdapter.save).toHaveBeenLastCalledWith(MD_PATH, expect.objectContaining({ newPage: true }))
  })

  it('rescans instead of saving when the cover changed after the last scan, and keeps unchecked files unchecked', async () => {
    vi.mocked(cloudPageAdapter.chooseFile).mockResolvedValue({ success: true, data: MD_PATH })
    vi.mocked(cloudPageAdapter.scan).mockResolvedValue({ success: true, data: scanResult })
    vi.mocked(cloudPageAdapter.save).mockResolvedValue({ success: true, data: saveResult })

    renderCard()
    fireEvent.click(await screen.findByText('PICGO_CLOUD_PAGE_CHOOSE_FILE'))
    const dialog = await screen.findByRole('dialog')
    await within(dialog).findByText('./new.png')

    const [newFileCheckbox] = within(dialog).getAllByRole('checkbox')
    fireEvent.click(newFileCheckbox)
    fireEvent.change(within(dialog).getByLabelText('PICGO_CLOUD_PAGE_FIELD_COVER'), { target: { value: './cover.png' } })
    fireEvent.click(within(dialog).getByText('PICGO_CLOUD_PAGE_SAVE_CONFIRM'))

    await waitFor(() => expect(cloudPageAdapter.scan).toHaveBeenCalledTimes(2))
    expect(cloudPageAdapter.scan).toHaveBeenLastCalledWith(MD_PATH, { cover: './cover.png' })
    expect(cloudPageAdapter.save).not.toHaveBeenCalled()

    await waitFor(() => expect(within(dialog).getByText('PICGO_CLOUD_PAGE_SAVE_CONFIRM')).toBeEnabled())
    fireEvent.click(within(dialog).getByText('PICGO_CLOUD_PAGE_SAVE_CONFIRM'))

    await waitFor(() => expect(cloudPageAdapter.save).toHaveBeenCalledTimes(1))
    expect(cloudPageAdapter.save).toHaveBeenCalledWith(MD_PATH, {
      approvedFiles: ['/notes/old.png'],
      cover: './cover.png',
      newPage: false,
      replaceCloudDraft: false
    })
  })

  it('refuses dropped files that are not Markdown or HTML', async () => {
    renderCard()
    const title = await screen.findByText('PICGO_CLOUD_PAGE_TITLE')
    const card = title.closest('section') as HTMLElement

    fireEvent.drop(card, { dataTransfer: { files: { item: () => new File(['x'], 'photo.png') } } })

    // The test bridge reports every dropped file as /tmp/mock-file.png.
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('PICGO_CLOUD_PAGE_ERROR_UNSUPPORTED_SOURCE'))
    expect(cloudPageAdapter.scan).not.toHaveBeenCalled()
  })
})
