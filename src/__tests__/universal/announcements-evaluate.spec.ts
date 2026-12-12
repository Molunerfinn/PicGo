import { describe, expect, it } from 'vitest'
import {
  AnnouncementAudience,
  AnnouncementCapability,
  AnnouncementDismissalReason,
  AnnouncementDismissalRule,
  AnnouncementNavTarget,
  AnnouncementStage,
  createDefaultPicGoLocalState,
  createEmptyAnnouncementUserState,
  type IFeatureAnnouncement,
  type IPicGoLocalState
} from '#/types/appState'
import {
  FEATURE_ANNOUNCEMENTS,
  PICGO_PAGES_ANNOUNCEMENT_ID
} from '#/announcements/registry'
import {
  findSupersededAnnouncementUpdates,
  selectActiveAnnouncement
} from '#/announcements/evaluate'

function createAnnouncement (overrides: Partial<IFeatureAnnouncement>): IFeatureAnnouncement {
  return {
    id: 'test-feature-v1',
    targetNav: AnnouncementNavTarget.PLUGINS,
    targetRoute: '/main/plugins',
    minAppVersion: '3.1.0',
    audience: AnnouncementAudience.ALL,
    priority: 100,
    dismissalRule: AnnouncementDismissalRule.CLEAR_ON_DISMISS_OR_SECOND_VISIT,
    stages: {
      loggedOut: {
        targetSectionId: 'test-section',
        autoScroll: false,
        highlightTarget: true,
        showNewBadge: true,
        showCoachmark: false
      },
      loggedIn: {
        targetSectionId: 'test-section',
        autoScroll: true,
        highlightTarget: true,
        showNewBadge: true,
        showCoachmark: true
      }
    },
    copyKeys: {
      tooltipKey: 'PICGO_CLOUD_PAGE_ANNOUNCEMENT_TOOLTIP',
      coachmarkTitleKey: 'PICGO_CLOUD_PAGE_COACHMARK_TITLE',
      coachmarkDescKey: 'PICGO_CLOUD_PAGE_COACHMARK_DESC',
      srAnnouncementKey: 'PICGO_CLOUD_PAGE_ARRIVAL_SR_ANNOUNCEMENT'
    },
    ...overrides
  }
}

describe('feature announcements registry & evaluation', () => {
  it('activates PicGo Pages for logged-out fresh installs on >= 3.0.5', () => {
    const state = createDefaultPicGoLocalState()
    const active = selectActiveAnnouncement(FEATURE_ANNOUNCEMENTS, state, {
      appVersion: '3.0.5',
      isLoggedIn: false,
      capabilities: {}
    })

    expect(active).not.toBeNull()
    expect(active?.announcement.id).toBe(PICGO_PAGES_ANNOUNCEMENT_ID)
    expect(active?.stageKey).toBe(AnnouncementStage.LOGGED_OUT)
    expect(active?.showDot).toBe(true)
    expect(active?.showNewBadge).toBe(true)
    expect(active?.showHighlight).toBe(true)
    expect(active?.shouldScroll).toBe(false)
    expect(active?.showCoachmark).toBe(false)
  })

  it('clears the logged-out dot once seen while preserving logged-in discovery after sign-in', () => {
    const state: IPicGoLocalState = {
      ...createDefaultPicGoLocalState(),
      announcements: {
        [PICGO_PAGES_ANNOUNCEMENT_ID]: {
          ...createEmptyAnnouncementUserState(),
          stagesSeen: { loggedOut: '2026-04-15T08:00:00.000Z' }
        }
      }
    }

    const loggedOutActive = selectActiveAnnouncement(FEATURE_ANNOUNCEMENTS, state, {
      appVersion: '3.0.5',
      isLoggedIn: false,
      capabilities: {}
    })
    expect(loggedOutActive?.showDot).toBe(false)
    expect(loggedOutActive?.showNewBadge).toBe(true)

    const loggedInActive = selectActiveAnnouncement(FEATURE_ANNOUNCEMENTS, state, {
      appVersion: '3.0.5',
      isLoggedIn: true,
      capabilities: {
        [AnnouncementCapability.CLOUD_PAGES_AUTHORING]: true
      }
    })
    expect(loggedInActive?.stageKey).toBe(AnnouncementStage.LOGGED_IN)
    expect(loggedInActive?.showDot).toBe(true)
    expect(loggedInActive?.shouldScroll).toBe(true)
    expect(loggedInActive?.showCoachmark).toBe(true)
  })

  it('defers logged-in Pages announcement while account lacks authoring access (Option A)', () => {
    const state = createDefaultPicGoLocalState()

    expect(selectActiveAnnouncement(FEATURE_ANNOUNCEMENTS, state, {
      appVersion: '3.0.5',
      isLoggedIn: true,
      capabilities: {
        [AnnouncementCapability.CLOUD_PAGES_AUTHORING]: false
      }
    })).toBeNull()

    expect(selectActiveAnnouncement(FEATURE_ANNOUNCEMENTS, state, {
      appVersion: '3.0.5',
      isLoggedIn: true,
      capabilities: {}
    })).toBeNull()

    const unlocked = selectActiveAnnouncement(FEATURE_ANNOUNCEMENTS, state, {
      appVersion: '3.0.5',
      isLoggedIn: true,
      capabilities: {
        [AnnouncementCapability.CLOUD_PAGES_AUTHORING]: true
      }
    })
    expect(unlocked?.showDot).toBe(true)
    expect(unlocked?.shouldScroll).toBe(true)
  })

  it('retires logged-in New badge on second visit after seen or explicit dismissal', () => {
    const seenOnce: IPicGoLocalState = {
      ...createDefaultPicGoLocalState(),
      announcements: {
        [PICGO_PAGES_ANNOUNCEMENT_ID]: {
          ...createEmptyAnnouncementUserState(),
          stagesSeen: { loggedIn: '2026-04-15T08:00:00.000Z' },
          visitCountAfterSeen: 0
        }
      }
    }

    const firstReturn = selectActiveAnnouncement(FEATURE_ANNOUNCEMENTS, seenOnce, {
      appVersion: '3.0.5',
      isLoggedIn: true,
      capabilities: { [AnnouncementCapability.CLOUD_PAGES_AUTHORING]: true }
    })
    expect(firstReturn?.showDot).toBe(false)
    expect(firstReturn?.shouldScroll).toBe(false)
    expect(firstReturn?.showCoachmark).toBe(false)
    expect(firstReturn?.showNewBadge).toBe(true)

    seenOnce.announcements[PICGO_PAGES_ANNOUNCEMENT_ID].visitCountAfterSeen = 1
    const secondReturn = selectActiveAnnouncement(FEATURE_ANNOUNCEMENTS, seenOnce, {
      appVersion: '3.0.5',
      isLoggedIn: true,
      capabilities: { [AnnouncementCapability.CLOUD_PAGES_AUTHORING]: true }
    })
    expect(secondReturn?.showNewBadge).toBe(false)

    seenOnce.announcements[PICGO_PAGES_ANNOUNCEMENT_ID].dismissedAt = '2026-04-15T08:05:00.000Z'
    seenOnce.announcements[PICGO_PAGES_ANNOUNCEMENT_ID].dismissalReason = AnnouncementDismissalReason.EXPLICIT_DISMISS
    expect(selectActiveAnnouncement(FEATURE_ANNOUNCEMENTS, seenOnce, {
      appVersion: '3.0.5',
      isLoggedIn: true,
      capabilities: { [AnnouncementCapability.CLOUD_PAGES_AUTHORING]: true }
    })).toBeNull()
  })

  it('presents only the newest applicable announcement by minAppVersion and supersedes older unseen ones', () => {
    const newer = createAnnouncement({
      id: 'future-feature-v1',
      minAppVersion: '3.2.0',
      priority: 50
    })
    const registry = [...FEATURE_ANNOUNCEMENTS, newer]
    const state = createDefaultPicGoLocalState()

    // On 3.0.5, future 3.2.0 announcement is not yet applicable and does not supersede Pages.
    expect(findSupersededAnnouncementUpdates(registry, state, {
      appVersion: '3.0.5',
      isLoggedIn: false
    })).toEqual([])
    expect(selectActiveAnnouncement(registry, state, {
      appVersion: '3.0.5',
      isLoggedIn: false,
      capabilities: {}
    })?.announcement.id).toBe(PICGO_PAGES_ANNOUNCEMENT_ID)

    // After upgrading to 3.2.0, only `future-feature-v1` is shown and `picgo-pages-v1` is superseded.
    const updates = findSupersededAnnouncementUpdates(registry, state, {
      appVersion: '3.2.0',
      isLoggedIn: false
    })
    expect(updates).toEqual([
      { id: PICGO_PAGES_ANNOUNCEMENT_ID, supersededBy: 'future-feature-v1' }
    ])

    const activeOn320 = selectActiveAnnouncement(registry, state, {
      appVersion: '3.2.0',
      isLoggedIn: false,
      capabilities: {}
    })
    expect(activeOn320?.announcement.id).toBe('future-feature-v1')

    // Once the newer announcement is dismissed, evaluation never falls back to the older unseen one.
    const afterDismissNewer: IPicGoLocalState = {
      ...state,
      announcements: {
        'future-feature-v1': {
          ...createEmptyAnnouncementUserState(),
          dismissedAt: '2026-06-01T00:00:00.000Z',
          dismissalReason: AnnouncementDismissalReason.EXPLICIT_DISMISS
        }
      }
    }
    expect(selectActiveAnnouncement(registry, afterDismissNewer, {
      appVersion: '3.2.0',
      isLoggedIn: false,
      capabilities: {}
    })).toBeNull()
  })

  it('uses priority to break ties for the same minAppVersion and skips already-dismissed or superseded entries', () => {
    const lowPriority = createAnnouncement({
      id: 'same-ver-low',
      minAppVersion: '3.1.0',
      priority: 10
    })
    const highPriority = createAnnouncement({
      id: 'same-ver-high',
      minAppVersion: '3.1.0',
      priority: 200
    })
    const registry = [...FEATURE_ANNOUNCEMENTS, lowPriority, highPriority]

    const state: IPicGoLocalState = {
      ...createDefaultPicGoLocalState(),
      announcements: {
        [PICGO_PAGES_ANNOUNCEMENT_ID]: {
          ...createEmptyAnnouncementUserState(),
          dismissedAt: '2026-04-15T08:00:00.000Z',
          dismissalReason: AnnouncementDismissalReason.EXPLICIT_DISMISS
        }
      }
    }

    const active = selectActiveAnnouncement(registry, state, {
      appVersion: '3.1.0',
      isLoggedIn: false,
      capabilities: {}
    })
    expect(active?.announcement.id).toBe('same-ver-high')

    // `picgo-pages-v1` is already dismissed so only `same-ver-low` is returned to mark superseded.
    const updates = findSupersededAnnouncementUpdates(registry, state, {
      appVersion: '3.1.0',
      isLoggedIn: false
    })
    expect(updates).toEqual([
      { id: 'same-ver-low', supersededBy: 'same-ver-high' }
    ])
  })
})
