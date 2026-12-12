// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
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
  type IPicGoCloudPageScanResult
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
  cloudPageAdapter: {
    getAccess: vi.fn(),
    chooseFile: vi.fn(),
    scan: vi.fn(),
    save: vi.fn(),
    getStatus: vi.fn(),
    publish: vi.fn(),
    withdraw: vi.fn(),
    removeRecent: vi.fn(),
    showInFolder: vi.fn(),
    copyText: vi.fn(),
    openURL: vi.fn(),
    openAllPages: vi.fn()
  }
}))

import { cloudPageAdapter } from '@/adapters/cloud-page'
import { CloudPagesCard } from '@/components/main/cloud/cloud-pages-card'
import { useAppStore } from '@/store'
import {
  initialCloudPageConfirmState,
  initialCloudPageDialogState,
  useCloudPageStoreBase
} from '@/store/cloud-page/store'
import { normalizeAppConfig } from '@/store/utils'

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

function setAppConfig (recentPages: unknown[] = []) {
  const config = {
    picBed: { uploader: 'github', current: 'github' },
    settings: { picgoCloud: { recentPages } }
  } as unknown as IConfig
  useAppStore.setState((state) => {
    state.appConfig = normalizeAppConfig(config, picBeds)
    state.picBeds = picBeds
  })
}

function renderCard () {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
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
      lastResult: null
    })
    setAppConfig()
    vi.mocked(cloudPageAdapter.getAccess).mockResolvedValue({ success: true, data: { userId: 'user-1', pageAuthoringEnabled: true } })
    vi.mocked(cloudPageAdapter.getStatus).mockResolvedValue({
      success: true,
      data: { path: MD_PATH, page: createPage({ status: IPicGoCloudPageStatus.ONLINE, online: true, hasUnpublishedChanges: false }), draftChanged: false, localChanged: true, hasPendingOperation: false }
    })
  })

  it('stays hidden for accounts that cannot author pages', async () => {
    vi.mocked(cloudPageAdapter.getAccess).mockResolvedValue({ success: true, data: { userId: 'user-1', pageAuthoringEnabled: false } })

    const { container } = renderCard()

    await waitFor(() => expect(cloudPageAdapter.getAccess).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })

  it('stays hidden when access cannot be checked', async () => {
    vi.mocked(cloudPageAdapter.getAccess).mockResolvedValue({ success: false, error: 'network', code: IPicGoCloudPageErrorCode.REQUEST_FAILED })

    const { container } = renderCard()

    await waitFor(() => expect(cloudPageAdapter.getAccess).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })

  it('lists the pages saved on this computer by the current account with their status', async () => {
    setAppConfig([
      { path: MD_PATH, userId: 'user-1', pageId: 'page-1', title: 'Hello', sourceType: 'markdown' },
      { path: '/notes/someone-else.md', userId: 'user-2', pageId: 'page-9', title: 'Other account' }
    ])

    renderCard()

    expect(await screen.findByText('PICGO_CLOUD_PAGE_TITLE')).toBeInTheDocument()
    expect(await screen.findByText('PICGO_CLOUD_PAGE_STATUS_ONLINE')).toBeInTheDocument()
    expect(screen.getByText('PICGO_CLOUD_PAGE_STATUS_LOCAL_CHANGES')).toBeInTheDocument()
    expect(screen.queryByText('Other account')).toBeNull()
    expect(cloudPageAdapter.getStatus).toHaveBeenCalledTimes(1)
    expect(cloudPageAdapter.getStatus).toHaveBeenCalledWith(MD_PATH)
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
    const { toast } = await import('sonner')
    renderCard()
    const title = await screen.findByText('PICGO_CLOUD_PAGE_TITLE')
    const card = title.closest('section') as HTMLElement

    fireEvent.drop(card, { dataTransfer: { files: { item: () => new File(['x'], 'photo.png') } } })

    // The test bridge reports every dropped file as /tmp/mock-file.png.
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('PICGO_CLOUD_PAGE_ERROR_UNSUPPORTED_SOURCE'))
    expect(cloudPageAdapter.scan).not.toHaveBeenCalled()
  })
})
