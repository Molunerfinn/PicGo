import {
  AnnouncementAudience,
  AnnouncementCapability,
  AnnouncementDismissalRule,
  AnnouncementNavTarget,
  type IFeatureAnnouncement
} from '#/types/appState'

/**
 * Declarative registry of feature announcements.
 *
 * Adding a future feature onboarding requires only appending a new entry here with a newer
 * `minAppVersion` (or higher `priority` for the same version). Any older unseen announcement
 * is automatically superseded so users upgrading across multiple releases only see the latest one.
 */
export const PICGO_PAGES_ANNOUNCEMENT_ID = 'picgo-pages-v1'

export const FEATURE_ANNOUNCEMENTS: readonly IFeatureAnnouncement[] = [
  {
    id: PICGO_PAGES_ANNOUNCEMENT_ID,
    targetNav: AnnouncementNavTarget.CLOUD,
    targetRoute: '/main/cloud',
    minAppVersion: '3.0.5',
    audience: AnnouncementAudience.ALL,
    priority: 100,
    dismissalRule: AnnouncementDismissalRule.CLEAR_ON_DISMISS_OR_SECOND_VISIT,
    stages: {
      loggedOut: {
        targetSectionId: 'cloud-login-feature-pages',
        autoScroll: false,
        highlightTarget: true,
        showNewBadge: true,
        showCoachmark: false
      },
      loggedIn: {
        targetSectionId: 'cloud-pages-card',
        autoScroll: true,
        highlightTarget: true,
        showNewBadge: true,
        showCoachmark: true,
        requiresCapability: AnnouncementCapability.CLOUD_PAGES_AUTHORING
      }
    },
    copyKeys: {
      tooltipKey: 'PICGO_CLOUD_PAGE_ANNOUNCEMENT_TOOLTIP',
      coachmarkTitleKey: 'PICGO_CLOUD_PAGE_COACHMARK_TITLE',
      coachmarkDescKey: 'PICGO_CLOUD_PAGE_COACHMARK_DESC',
      srAnnouncementKey: 'PICGO_CLOUD_PAGE_ARRIVAL_SR_ANNOUNCEMENT'
    }
  }
]
