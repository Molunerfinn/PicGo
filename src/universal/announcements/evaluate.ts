import semver from 'semver'
import {
  AnnouncementAudience,
  AnnouncementCapability,
  AnnouncementDismissalRule,
  AnnouncementStage,
  type IAnnouncementStageBehavior,
  type IFeatureAnnouncement,
  type IPicGoLocalState,
  type ISupersededAnnouncementUpdate
} from '#/types/appState'

export type AnnouncementCapabilities = Partial<Record<AnnouncementCapability, boolean | undefined>>

export interface AnnouncementEvaluationContext {
  appVersion: string
  isLoggedIn: boolean
  capabilities: AnnouncementCapabilities
}

export interface ActiveAnnouncementState {
  announcement: IFeatureAnnouncement
  stage: IAnnouncementStageBehavior
  stageKey: AnnouncementStage
  hasSeenStage: boolean
  showDot: boolean
  showNewBadge: boolean
  shouldScroll: boolean
  showHighlight: boolean
  showCoachmark: boolean
}

function normalizeSemver (version: string): string | null {
  const valid = semver.valid(version)
  if (valid) return valid
  const coerced = semver.coerce(version)
  return coerced ? coerced.version : null
}

/**
 * Sorts announcements newest-first by `minAppVersion` descending, then `priority` descending.
 */
export function compareAnnouncementsByRecency (
  a: IFeatureAnnouncement,
  b: IFeatureAnnouncement
): number {
  const versionA = normalizeSemver(a.minAppVersion)
  const versionB = normalizeSemver(b.minAppVersion)

  if (versionA && versionB) {
    const versionDiff = semver.compare(versionB, versionA)
    if (versionDiff !== 0) return versionDiff
  }

  if (b.priority !== a.priority) {
    return b.priority - a.priority
  }

  return 0
}

export function isAnnouncementVersionApplicable (
  announcement: IFeatureAnnouncement,
  appVersion: string
): boolean {
  const current = normalizeSemver(appVersion)
  const min = normalizeSemver(announcement.minAppVersion)
  if (!current || !min) return false
  if (!semver.gte(current, min)) return false

  if (announcement.maxAppVersion) {
    const max = normalizeSemver(announcement.maxAppVersion)
    if (max && !semver.lt(current, max)) return false
  }

  return true
}

export function isAnnouncementAudienceApplicable (
  announcement: IFeatureAnnouncement,
  isLoggedIn: boolean
): boolean {
  if (announcement.audience === AnnouncementAudience.ALL) return true
  if (announcement.audience === AnnouncementAudience.LOGGED_IN) return isLoggedIn
  return !isLoggedIn
}

export function getAnnouncementStageBehavior (
  announcement: IFeatureAnnouncement,
  isLoggedIn: boolean
): IAnnouncementStageBehavior | undefined {
  return isLoggedIn ? announcement.stages.loggedIn : announcement.stages.loggedOut
}

function getSortedVersionApplicableAnnouncements (
  registry: readonly IFeatureAnnouncement[],
  appVersion: string
): IFeatureAnnouncement[] {
  return registry
    .filter((item) => isAnnouncementVersionApplicable(item, appVersion))
    .sort(compareAnnouncementsByRecency)
}

function getSortedApplicableAnnouncements (
  registry: readonly IFeatureAnnouncement[],
  appVersion: string,
  isLoggedIn: boolean
): IFeatureAnnouncement[] {
  return getSortedVersionApplicableAnnouncements(registry, appVersion)
    .filter((item) => {
      return isAnnouncementAudienceApplicable(item, isLoggedIn) &&
        Boolean(getAnnouncementStageBehavior(item, isLoggedIn))
    })
}

/**
 * Returns older unseen/undismissed announcements that should be marked superseded in `picgo-state.json`
 * because a newer applicable announcement exists.
 */
export function findSupersededAnnouncementUpdates (
  registry: readonly IFeatureAnnouncement[],
  localState: IPicGoLocalState,
  context: Pick<AnnouncementEvaluationContext, 'appVersion' | 'isLoggedIn'>
): ISupersededAnnouncementUpdate[] {
  const versionApplicable = getSortedVersionApplicableAnnouncements(registry, context.appVersion)
  const applicable = versionApplicable.filter((item) => {
    return isAnnouncementAudienceApplicable(item, context.isLoggedIn) &&
      Boolean(getAnnouncementStageBehavior(item, context.isLoggedIn))
  })

  const newest = applicable[0]
  if (!newest) return []

  const newestIndex = versionApplicable.findIndex((item) => item.id === newest.id)
  const updates: ISupersededAnnouncementUpdate[] = []

  for (let i = newestIndex + 1; i < versionApplicable.length; i++) {
    const older = versionApplicable[i]
    const coveredByNewest =
      newest.audience === AnnouncementAudience.ALL ||
      older.audience === newest.audience ||
      isAnnouncementAudienceApplicable(older, context.isLoggedIn)

    if (!coveredByNewest) continue

    const entry = localState.announcements[older.id]
    if (entry?.dismissedAt || entry?.supersededBy) continue

    updates.push({
      id: older.id,
      supersededBy: newest.id
    })
  }

  return updates
}

/**
 * Selects and evaluates ONLY the newest applicable announcement for the current version & auth context.
 * Older announcements are never shown even before supersede persistence finishes.
 */
export function selectActiveAnnouncement (
  registry: readonly IFeatureAnnouncement[],
  localState: IPicGoLocalState,
  context: AnnouncementEvaluationContext
): ActiveAnnouncementState | null {
  const applicable = getSortedApplicableAnnouncements(
    registry,
    context.appVersion,
    context.isLoggedIn
  )
  const newest = applicable[0]
  if (!newest) return null

  const entry = localState.announcements[newest.id]
  if (entry?.dismissedAt || entry?.supersededBy) return null

  const stage = getAnnouncementStageBehavior(newest, context.isLoggedIn)
  if (!stage) return null

  // Option A: if the current stage requires a capability (e.g. Pages authoring), defer silently until true.
  if (stage.requiresCapability && context.capabilities[stage.requiresCapability] !== true) {
    return null
  }

  const stageKey = context.isLoggedIn ? AnnouncementStage.LOGGED_IN : AnnouncementStage.LOGGED_OUT
  const hasSeenStage = Boolean(entry?.stagesSeen?.[stageKey])
  const visitCountAfterSeen = entry?.visitCountAfterSeen ?? 0

  let showNewBadge = false
  if (stage.showNewBadge) {
    switch (newest.dismissalRule) {
      case AnnouncementDismissalRule.ALL_ON_FIRST_VISIT:
        showNewBadge = !hasSeenStage
        break
      case AnnouncementDismissalRule.DOT_ON_VISIT_BADGE_ON_DISMISS:
        showNewBadge = true
        break
      case AnnouncementDismissalRule.CLEAR_ON_DISMISS_OR_SECOND_VISIT:
        // Logged-out intro stays calmly visible until the user logs in & dismisses or a newer announcement supersedes it.
        showNewBadge = stageKey === AnnouncementStage.LOGGED_OUT
          ? true
          : (!hasSeenStage || visitCountAfterSeen < 1)
        break
    }
  }

  return {
    announcement: newest,
    stage,
    stageKey,
    hasSeenStage,
    showDot: !hasSeenStage,
    showNewBadge,
    shouldScroll: stage.autoScroll && !hasSeenStage,
    showHighlight: stage.highlightTarget && !hasSeenStage,
    showCoachmark: stage.showCoachmark && !hasSeenStage
  }
}
