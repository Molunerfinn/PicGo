// @vitest-environment jsdom

import { QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode, useRef, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AnnouncementDismissalReason,
  AnnouncementStage,
  createDefaultPicGoLocalState,
  createEmptyAnnouncementUserState,
  type IPicGoLocalState
} from '#/types/appState'
import { PICGO_PAGES_ANNOUNCEMENT_ID } from '#/announcements/registry'
import { UserPlanLevel } from '#/types/cloud'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key })
}))

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipContent: () => null
}))

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ open, children }: { open?: boolean, children: ReactNode }) => (open ? <div data-testid="coachmark-popover">{children}</div> : null),
  PopoverContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  PopoverHeader: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  PopoverTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
  PopoverDescription: ({ children }: { children: ReactNode }) => <p>{children}</p>
}))

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn()
  })
}))

vi.mock('@/adapters/cloud', () => ({
  PICGO_CLOUD_URL: 'https://cloud.picgo.app',
  cloudAdapter: {
    getUserInfo: vi.fn()
  }
}))

vi.mock('@/adapters/cloud-page', () => ({
  getPicGoCloudPagePortalUrl: (id: string) => `https://cloud.picgo.app/pages/${id}`,
  getPicGoCloudPagePreviewUrl: (id: string) => `https://cloud.picgo.app/pages/${id}/preview`,
  cloudPageAdapter: {
    getAccess: vi.fn(),
    chooseFile: vi.fn().mockResolvedValue({ success: true, data: null, error: '' }),
    list: vi.fn().mockResolvedValue({
      success: true,
      data: { items: [], total: 0, matchedTotal: 0, hasMore: false, pageLimit: 10, limit: 20, offset: 0 },
      error: ''
    }),
    openAllPages: vi.fn()
  }
}))

vi.mock('@/adapters/announcements', () => ({
  announcementsAdapter: {
    getLocalState: vi.fn(),
    patchAnnouncementState: vi.fn()
  }
}))

import { announcementsAdapter } from '@/adapters/announcements'
import { cloudAdapter } from '@/adapters/cloud'
import { cloudPageAdapter } from '@/adapters/cloud-page'
import { CloudPagesCard } from '@/components/main/cloud/cloud-pages-card'
import { PicGoCloudQueryKeys } from '@/queries/picgo-cloud'
import { PicGoCloudPageQueryKeys } from '@/queries/picgo-cloud-page'
import { rendererQueryClient } from '@/queries/query-client'
import { useAnnouncementStoreBase, useCloudStoreBase } from '@/store'
import {
  initialCloudPageConfirmState,
  initialCloudPageDialogState,
  useCloudPageStoreBase
} from '@/store/cloud-page/store'

function CloudPagesCardHost () {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  return (
    <div ref={scrollRef} data-testid="cloud-scroll-container">
      <CloudPagesCard user="alice" scrollContainerRef={scrollRef} />
    </div>
  )
}

function setReducedMotion (matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(() => false)
    })
  })
}

function seedLoggedInQueries () {
  rendererQueryClient.setQueryData(PicGoCloudQueryKeys.userInfo, {
    user: 'alice',
    plan: UserPlanLevel.Pro
  })
  rendererQueryClient.setQueryData(PicGoCloudPageQueryKeys.access('alice'), {
    userId: 'u-1',
    pageAuthoringEnabled: true
  })
}

function hydrateState (localState: IPicGoLocalState) {
  useAnnouncementStoreBase.setState({
    localState,
    hasHydrated: true
  })
}

describe('CloudPagesCard onboarding scroll, highlight, and coachmark', () => {
  const scrollIntoViewMock = vi.fn()

  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    rendererQueryClient.clear()
    setReducedMotion(false)
    seedLoggedInQueries()
    hydrateState(createDefaultPicGoLocalState())
    useCloudStoreBase.setState({
      isApplyResolutionLoading: false,
      isEncryptionMethodUpdating: false,
      isConflictDialogOpen: false,
      isEnableE2EConfirmOpen: false,
      isRestartPromptOpen: false
    })
    useCloudPageStoreBase.setState({
      dialog: initialCloudPageDialogState,
      confirm: initialCloudPageConfirmState,
      busyPaths: {},
      busyPageIds: {},
      lastResult: null
    })
    vi.mocked(cloudAdapter.getUserInfo).mockResolvedValue({
      success: true,
      data: { user: 'alice', plan: UserPlanLevel.Pro }
    })
    vi.mocked(cloudPageAdapter.getAccess).mockResolvedValue({
      success: true,
      data: { userId: 'u-1', pageAuthoringEnabled: true }
    })
    vi.mocked(announcementsAdapter.patchAnnouncementState).mockImplementation(async () => ({
      success: true,
      data: useAnnouncementStoreBase.getState().localState
    }))

    Element.prototype.scrollIntoView = scrollIntoViewMock
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0)
      return 1
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('auto-scrolls smoothly, highlights the Pages card, shows the coachmark, and dismisses via Got it', async () => {
    render(
      <QueryClientProvider client={rendererQueryClient}>
        <CloudPagesCardHost />
      </QueryClientProvider>
    )

    expect(screen.getByText('FEATURE_ANNOUNCEMENT_BADGE_NEW')).toBeInTheDocument()

    // Settle (120ms) + fallback visibility (650ms), then the coachmark reveal (150ms) scheduled after that re-render.
    await act(async () => {
      vi.advanceTimersByTime(800)
    })
    await act(async () => {
      vi.advanceTimersByTime(200)
    })

    expect(scrollIntoViewMock).toHaveBeenCalledWith(
      expect.objectContaining({ behavior: 'smooth' })
    )
    const card = document.getElementById('cloud-pages-card')
    expect(card).toHaveAttribute('data-highlighted', 'true')
    expect(screen.getByTestId('coachmark-popover')).toBeInTheDocument()
    expect(screen.getByText('PICGO_CLOUD_PAGE_COACHMARK_TITLE')).toBeInTheDocument()
    expect(useAnnouncementStoreBase.getState().localState.announcements[PICGO_PAGES_ANNOUNCEMENT_ID]?.stagesSeen.loggedIn).toBeTruthy()

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'FEATURE_ANNOUNCEMENT_GOT_IT' }))
    })

    expect(screen.queryByTestId('coachmark-popover')).not.toBeInTheDocument()
    expect(card).not.toHaveAttribute('data-highlighted')
    expect(screen.queryByText('FEATURE_ANNOUNCEMENT_BADGE_NEW')).not.toBeInTheDocument()
    expect(useAnnouncementStoreBase.getState().localState.announcements[PICGO_PAGES_ANNOUNCEMENT_ID]?.dismissalReason).toBe(
      AnnouncementDismissalReason.EXPLICIT_DISMISS
    )
  })

  it('still completes the arrival under StrictMode and across re-renders after the stage is marked seen', async () => {
    render(
      <StrictMode>
        <QueryClientProvider client={rendererQueryClient}>
          <CloudPagesCardHost />
        </QueryClientProvider>
      </StrictMode>
    )

    // Settle + fallback visibility: marks the stage seen, which re-renders the card.
    await act(async () => {
      vi.advanceTimersByTime(800)
    })
    // Coachmark reveal delay must survive that re-render.
    await act(async () => {
      vi.advanceTimersByTime(400)
    })

    expect(scrollIntoViewMock).toHaveBeenCalled()
    expect(document.getElementById('cloud-pages-card')).toHaveAttribute('data-highlighted', 'true')
    expect(screen.getByTestId('coachmark-popover')).toBeInTheDocument()
    expect(useAnnouncementStoreBase.getState().localState.announcements[PICGO_PAGES_ANNOUNCEMENT_ID]?.visitCountAfterSeen).toBe(0)
  })

  it('uses instant scroll (behavior: auto) when prefers-reduced-motion is enabled', async () => {
    setReducedMotion(true)

    render(
      <QueryClientProvider client={rendererQueryClient}>
        <CloudPagesCardHost />
      </QueryClientProvider>
    )

    await act(async () => {
      vi.advanceTimersByTime(200)
    })

    expect(scrollIntoViewMock).toHaveBeenCalledWith(
      expect.objectContaining({ behavior: 'auto' })
    )
  })

  it('aborts auto-scroll if the user manually scrolls during the settle window', async () => {
    render(
      <QueryClientProvider client={rendererQueryClient}>
        <CloudPagesCardHost />
      </QueryClientProvider>
    )

    const container = screen.getByTestId('cloud-scroll-container')
    fireEvent.wheel(container)

    await act(async () => {
      vi.advanceTimersByTime(1000)
    })

    expect(scrollIntoViewMock).not.toHaveBeenCalled()
  })

  it('suppresses the coachmark while a modal dialog is open and dismisses on card interaction', async () => {
    useCloudStoreBase.setState({ isConflictDialogOpen: true })

    render(
      <QueryClientProvider client={rendererQueryClient}>
        <CloudPagesCardHost />
      </QueryClientProvider>
    )

    await act(async () => {
      vi.advanceTimersByTime(800)
    })
    await act(async () => {
      vi.advanceTimersByTime(200)
    })

    // Suppressed while conflict dialog is open.
    expect(screen.queryByTestId('coachmark-popover')).not.toBeInTheDocument()

    // Once modal closes, coachmark becomes visible.
    await act(async () => {
      useCloudStoreBase.setState({ isConflictDialogOpen: false })
    })
    expect(screen.getByTestId('coachmark-popover')).toBeInTheDocument()

    // Clicking "View all pages" dismisses coachmark as USER_INTERACTION.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'PICGO_CLOUD_PAGE_VIEW_ALL' }))
    })
    expect(screen.queryByTestId('coachmark-popover')).not.toBeInTheDocument()
    const entry = useAnnouncementStoreBase.getState().localState.announcements[PICGO_PAGES_ANNOUNCEMENT_ID]
    expect(entry?.dismissalReason).toBe(AnnouncementDismissalReason.USER_INTERACTION)
    expect(entry?.interactedAt).toBeTruthy()
  })

  it('does not scroll, highlight, or open coachmark for a returning dismissed user', async () => {
    hydrateState({
      ...createDefaultPicGoLocalState(),
      announcements: {
        [PICGO_PAGES_ANNOUNCEMENT_ID]: {
          ...createEmptyAnnouncementUserState(),
          stagesSeen: { [AnnouncementStage.LOGGED_IN]: '2026-04-15T08:00:00.000Z' },
          dismissedAt: '2026-04-15T08:01:00.000Z',
          dismissalReason: AnnouncementDismissalReason.EXPLICIT_DISMISS
        }
      }
    })

    render(
      <QueryClientProvider client={rendererQueryClient}>
        <CloudPagesCardHost />
      </QueryClientProvider>
    )

    await act(async () => {
      vi.advanceTimersByTime(1000)
    })

    expect(scrollIntoViewMock).not.toHaveBeenCalled()
    expect(screen.queryByTestId('coachmark-popover')).not.toBeInTheDocument()
    expect(screen.queryByText('FEATURE_ANNOUNCEMENT_BADGE_NEW')).not.toBeInTheDocument()
    expect(document.getElementById('cloud-pages-card')).not.toHaveAttribute('data-highlighted')
  })
})
