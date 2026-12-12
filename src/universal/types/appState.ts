export const PICGO_STATE_SCHEMA_VERSION = 1

export enum AnnouncementAudience {
  ALL = 'all',
  LOGGED_OUT = 'logged_out',
  LOGGED_IN = 'logged_in'
}

export enum AnnouncementStage {
  LOGGED_OUT = 'loggedOut',
  LOGGED_IN = 'loggedIn'
}

export enum AnnouncementNavTarget {
  DASHBOARD = 'dashboard',
  ALBUM = 'album',
  PROVIDERS = 'providers',
  CLOUD = 'cloud',
  PLUGINS = 'plugins',
  SETTINGS = 'settings'
}

export enum AnnouncementCapability {
  CLOUD_PAGES_AUTHORING = 'cloud.pagesAuthoring',
  CLOUD_PAID_PLAN = 'cloud.paidPlan'
}

export enum AnnouncementDismissalRule {
  /** Dot clears on first visit to target route; badge & coachmark clear on explicit dismiss or interaction. */
  DOT_ON_VISIT_BADGE_ON_DISMISS = 'dot_on_visit_badge_on_dismiss',
  /** Everything clears as soon as the user visits the target section once. */
  ALL_ON_FIRST_VISIT = 'all_on_first_visit',
  /** Dot/scroll/coachmark fire on first visit; logged-in New badge clears on dismiss, interaction, or second visit. */
  CLEAR_ON_DISMISS_OR_SECOND_VISIT = 'clear_on_dismiss_or_second_visit'
}

export enum AnnouncementDismissalReason {
  EXPLICIT_DISMISS = 'explicit_dismiss',
  USER_INTERACTION = 'user_interaction',
  AUTO_ON_VISIT = 'auto_on_visit'
}

export enum AnnouncementPatchAction {
  MARK_STAGE_SEEN = 'mark_stage_seen',
  INCREMENT_VISIT_AFTER_SEEN = 'increment_visit_after_seen',
  DISMISS = 'dismiss',
  MARK_SUPERSEDED = 'mark_superseded',
  RESET_ALL = 'reset_all'
}

export interface IAnnouncementUserState {
  stagesSeen: {
    loggedOut?: string
    loggedIn?: string
  }
  visitCountAfterSeen: number
  dismissedAt: string | null
  dismissalReason: AnnouncementDismissalReason | null
  interactedAt: string | null
  seenAppVersion: string | null
  supersededBy: string | null
  supersededAt: string | null
}

export interface IPicGoLocalState {
  schemaVersion: number
  lastSeenAppVersion: string | null
  firstSeenAt: string | null
  announcements: Record<string, IAnnouncementUserState>
}

export interface ISupersededAnnouncementUpdate {
  id: string
  supersededBy: string
}

export type IPatchAnnouncementStatePayload =
  | {
    action: AnnouncementPatchAction.MARK_STAGE_SEEN
    id: string
    stage: AnnouncementStage
    appVersion: string
  }
  | {
    action: AnnouncementPatchAction.INCREMENT_VISIT_AFTER_SEEN
    id: string
  }
  | {
    action: AnnouncementPatchAction.DISMISS
    id: string
    reason: AnnouncementDismissalReason
    interacted?: boolean
    appVersion?: string
  }
  | {
    action: AnnouncementPatchAction.MARK_SUPERSEDED
    updates: ISupersededAnnouncementUpdate[]
    appVersion: string
  }
  | {
    action: AnnouncementPatchAction.RESET_ALL
  }

export interface IAnnouncementStageBehavior {
  /** Target DOM element id inside the destination route (e.g. 'cloud-pages-card'). */
  targetSectionId?: string
  /** Auto-scroll to `targetSectionId` on first arrival in this stage. */
  autoScroll: boolean
  /** Apply temporary spotlight highlight to `targetSectionId`. */
  highlightTarget: boolean
  /** Render the `New` badge on the feature surface. */
  showNewBadge: boolean
  /** Show a non-blocking coachmark popover anchored to `targetSectionId`. */
  showCoachmark: boolean
  /** Optional capability required specifically in this stage (deferred when absent). */
  requiresCapability?: AnnouncementCapability
}

export interface IFeatureAnnouncement {
  /** Stable unique ID (never reuse; bump suffix for re-announcements, e.g. 'picgo-pages-v1'). */
  id: string
  /** Sidebar nav item that receives the red dot. */
  targetNav: AnnouncementNavTarget
  /** Route path corresponding to `targetNav`. */
  targetRoute: string
  /** Minimum app semver (inclusive) required to show this announcement. */
  minAppVersion: string
  /** Optional upper semver bound (exclusive) if superseded in a later version. */
  maxAppVersion?: string
  /** Who is eligible overall. */
  audience: AnnouncementAudience
  /** Higher number wins if multiple announcements share the same `minAppVersion`. */
  priority: number
  /** How dot, badge, and coachmark clear. */
  dismissalRule: AnnouncementDismissalRule
  /** Per-stage presentation config (allows distinct logged-out vs logged-in UX). */
  stages: {
    loggedOut?: IAnnouncementStageBehavior
    loggedIn?: IAnnouncementStageBehavior
  }
  /** i18n keys for shared surfaces (tooltip, coachmark, screen reader). */
  copyKeys: {
    tooltipKey: ILocalesKey
    coachmarkTitleKey?: ILocalesKey
    coachmarkDescKey?: ILocalesKey
    srAnnouncementKey: ILocalesKey
  }
}

export function createEmptyAnnouncementUserState (): IAnnouncementUserState {
  return {
    stagesSeen: {},
    visitCountAfterSeen: 0,
    dismissedAt: null,
    dismissalReason: null,
    interactedAt: null,
    seenAppVersion: null,
    supersededBy: null,
    supersededAt: null
  }
}

export function createDefaultPicGoLocalState (): IPicGoLocalState {
  return {
    schemaVersion: PICGO_STATE_SCHEMA_VERSION,
    lastSeenAppVersion: null,
    firstSeenAt: null,
    announcements: {}
  }
}
