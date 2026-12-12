// @vitest-environment jsdom

import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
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

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useMatchRoute: () => () => false
}))

vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
  TooltipContent: ({ children }: { children: ReactNode }) => <div data-testid="tooltip-content">{children}</div>
}))

vi.mock('@/components/main/layout/main-more-dialog', () => ({
  MainMoreDialog: () => null
}))

vi.mock('@/adapters/cloud', () => ({
  PICGO_CLOUD_URL: 'https://cloud.picgo.app',
  cloudAdapter: {
    getUserInfo: vi.fn(),
    getBillingOverview: vi.fn().mockResolvedValue({ success: true, data: null })
  }
}))

vi.mock('@/adapters/cloud-page', () => ({
  cloudPageAdapter: {
    getAccess: vi.fn()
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
import { CloudLoginFeaturesCard } from '@/components/main/cloud/cloud-login-features-card'
import { PicGoAppSidebar } from '@/components/main/layout/picgo-app-sidebar'
import { SidebarProvider } from '@/components/ui/sidebar'
import { rendererQueryClient } from '@/queries/query-client'
import { useAnnouncementStoreBase } from '@/store'

function hydrateAnnouncementState (localState: IPicGoLocalState) {
  useAnnouncementStoreBase.setState({
    localState,
    hasHydrated: true
  })
}

function renderSidebar (sidebarOpen = true) {
  return render(
    <QueryClientProvider client={rendererQueryClient}>
      <SidebarProvider open={sidebarOpen} onOpenChange={vi.fn()}>
        <PicGoAppSidebar isDark={false} onToggleTheme={vi.fn()} />
      </SidebarProvider>
    </QueryClientProvider>
  )
}

describe('PicGo Pages sidebar red dot & logged-out Pages intro', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    rendererQueryClient.clear()
    hydrateAnnouncementState(createDefaultPicGoLocalState())
    vi.mocked(announcementsAdapter.patchAnnouncementState).mockResolvedValue({
      success: true,
      data: createDefaultPicGoLocalState()
    })
  })

  it('shows the red dot next to PicGo Cloud for unseen logged-out users', async () => {
    vi.mocked(cloudAdapter.getUserInfo).mockResolvedValue({
      success: true,
      data: null
    })

    const { container } = renderSidebar(true)

    await waitFor(() => {
      expect(container.querySelector('[data-slot="announcement-dot"]')).not.toBeNull()
    })
    expect(screen.getByText(/FEATURE_ANNOUNCEMENT_NAV_SR_HINT/)).toBeInTheDocument()
  })

  it('renders the red dot in collapsed sidebar mode as well', async () => {
    vi.mocked(cloudAdapter.getUserInfo).mockResolvedValue({
      success: true,
      data: null
    })

    const { container } = renderSidebar(false)

    await waitFor(() => {
      expect(container.querySelector('[data-slot="announcement-dot"]')).not.toBeNull()
    })
  })

  it('hides the red dot for logged-out users after visiting the Cloud sign-in screen', async () => {
    vi.mocked(cloudAdapter.getUserInfo).mockResolvedValue({
      success: true,
      data: null
    })
    hydrateAnnouncementState({
      ...createDefaultPicGoLocalState(),
      announcements: {
        [PICGO_PAGES_ANNOUNCEMENT_ID]: {
          ...createEmptyAnnouncementUserState(),
          stagesSeen: { loggedOut: '2026-04-15T08:00:00.000Z' }
        }
      }
    })

    const { container } = renderSidebar(true)

    await waitFor(() => {
      expect(cloudAdapter.getUserInfo).toHaveBeenCalled()
    })
    expect(container.querySelector('[data-slot="announcement-dot"]')).toBeNull()
  })

  it('shows the red dot for logged-in users WITH Pages access and hides it WITHOUT access (Option A)', async () => {
    vi.mocked(cloudAdapter.getUserInfo).mockResolvedValue({
      success: true,
      data: { user: 'alice', plan: UserPlanLevel.Free }
    })
    vi.mocked(cloudPageAdapter.getAccess).mockResolvedValue({
      success: true,
      data: { userId: 'u-1', pageAuthoringEnabled: true }
    })

    const { container, unmount } = renderSidebar(true)
    await waitFor(() => {
      expect(container.querySelector('[data-slot="announcement-dot"]')).not.toBeNull()
    })
    unmount()

    rendererQueryClient.clear()
    vi.mocked(cloudPageAdapter.getAccess).mockResolvedValue({
      success: true,
      data: { userId: 'u-2', pageAuthoringEnabled: false }
    })

    const { container: noAccessContainer } = renderSidebar(true)
    await waitFor(() => {
      expect(cloudPageAdapter.getAccess).toHaveBeenCalledTimes(2)
    })
    expect(noAccessContainer.querySelector('[data-slot="announcement-dot"]')).toBeNull()
  })

  it('hides the red dot once dismissed or superseded', async () => {
    vi.mocked(cloudAdapter.getUserInfo).mockResolvedValue({
      success: true,
      data: { user: 'alice', plan: UserPlanLevel.Pro }
    })
    vi.mocked(cloudPageAdapter.getAccess).mockResolvedValue({
      success: true,
      data: { userId: 'u-1', pageAuthoringEnabled: true }
    })
    hydrateAnnouncementState({
      ...createDefaultPicGoLocalState(),
      announcements: {
        [PICGO_PAGES_ANNOUNCEMENT_ID]: {
          ...createEmptyAnnouncementUserState(),
          supersededBy: 'future-v1',
          supersededAt: '2026-06-01T00:00:00.000Z'
        }
      }
    })

    const { container } = renderSidebar(true)
    await waitFor(() => {
      expect(cloudPageAdapter.getAccess).toHaveBeenCalled()
    })
    expect(container.querySelector('[data-slot="announcement-dot"]')).toBeNull()
  })

  it('renders PicGo Pages first with New badge on CloudLoginFeaturesCard and marks loggedOut seen', async () => {
    vi.mocked(cloudAdapter.getUserInfo).mockResolvedValue({
      success: true,
      data: null
    })
    vi.mocked(announcementsAdapter.patchAnnouncementState).mockImplementation(async () => ({
      success: true,
      data: {
        ...createDefaultPicGoLocalState(),
        announcements: {
          [PICGO_PAGES_ANNOUNCEMENT_ID]: {
            ...createEmptyAnnouncementUserState(),
            stagesSeen: { [AnnouncementStage.LOGGED_OUT]: '2026-04-15T08:00:00.000Z' }
          }
        }
      }
    }))

    const { container } = render(
      <QueryClientProvider client={rendererQueryClient}>
        <CloudLoginFeaturesCard />
      </QueryClientProvider>
    )

    const primaryList = container.querySelector('[data-marquee-copy="primary"]')
    const cloneList = container.querySelector('[data-marquee-copy="clone"]')
    expect(primaryList).toBeInstanceOf(HTMLElement)
    expect(cloneList).toHaveAttribute('aria-hidden', 'true')

    const primary = within(primaryList as HTMLElement)
    await waitFor(() => {
      expect(primary.getByText('FEATURE_ANNOUNCEMENT_BADGE_NEW')).toBeInTheDocument()
    })
    expect(primary.getByText('PICGO_CLOUD_PAGE_LOGIN_FEATURE_TITLE')).toBeInTheDocument()
    expect(primary.getByText('PICGO_CLOUD_PAGE_LOGIN_FEATURE_DESC')).toBeInTheDocument()
    expect(primary.getByText('PICGO_CLOUD_FEATURE_E2EE_TITLE')).toBeInTheDocument()
    expect(primary.getByText('PICGO_CLOUD_FEATURE_CUSTOM_DOMAIN_TITLE')).toBeInTheDocument()
    expect(primary.getByText('PICGO_CLOUD_FEATURE_LARGE_FILE_TITLE')).toBeInTheDocument()
    await waitFor(() => {
      expect(useAnnouncementStoreBase.getState().localState.announcements[PICGO_PAGES_ANNOUNCEMENT_ID]?.stagesSeen.loggedOut).toBeTruthy()
    })
  })

  it('replaces the New badge on CloudLoginFeaturesCard with Free once superseded while keeping Pages in the list', async () => {
    vi.mocked(cloudAdapter.getUserInfo).mockResolvedValue({
      success: true,
      data: null
    })
    hydrateAnnouncementState({
      ...createDefaultPicGoLocalState(),
      announcements: {
        [PICGO_PAGES_ANNOUNCEMENT_ID]: {
          ...createEmptyAnnouncementUserState(),
          supersededBy: 'future-v1',
          supersededAt: '2026-06-01T00:00:00.000Z'
        }
      }
    })

    const { container } = render(
      <QueryClientProvider client={rendererQueryClient}>
        <CloudLoginFeaturesCard />
      </QueryClientProvider>
    )

    const primaryList = container.querySelector('[data-marquee-copy="primary"]') as HTMLElement
    const primary = within(primaryList)
    await waitFor(() => {
      expect(cloudAdapter.getUserInfo).toHaveBeenCalled()
    })
    expect(primary.getByText('PICGO_CLOUD_PAGE_LOGIN_FEATURE_TITLE')).toBeInTheDocument()
    expect(primary.queryByText('FEATURE_ANNOUNCEMENT_BADGE_NEW')).not.toBeInTheDocument()
  })
})
