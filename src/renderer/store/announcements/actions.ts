import {
  AnnouncementDismissalReason,
  AnnouncementPatchAction,
  AnnouncementStage,
  createEmptyAnnouncementUserState,
  type IPatchAnnouncementStatePayload,
  type IPicGoLocalState,
  type ISupersededAnnouncementUpdate
} from '#/types/appState'
import { announcementsAdapter } from '@/adapters/announcements'
import { useAnnouncementStoreBase } from './store'

let hydratePromise: Promise<void> | null = null

function applyLocalState (nextState: IPicGoLocalState) {
  useAnnouncementStoreBase.setState((draft) => {
    draft.localState = nextState
    draft.hasHydrated = true
  })
}

async function persistPatch (payload: IPatchAnnouncementStatePayload) {
  try {
    const result = await announcementsAdapter.patchAnnouncementState(payload)
    if (result.success && result.data) {
      applyLocalState(result.data)
    }
  } catch (error) {
    console.warn('[announcements] Failed to persist announcement state', error)
  }
}

export const announcementStoreActions = {
  async ensureHydrated () {
    if (useAnnouncementStoreBase.getState().hasHydrated) return
    if (hydratePromise) {
      await hydratePromise
      return
    }

    hydratePromise = (async () => {
      try {
        const result = await announcementsAdapter.getLocalState()
        if (result.success && result.data) {
          applyLocalState(result.data)
          return
        }
      } catch (error) {
        console.warn('[announcements] Failed to hydrate local state', error)
      } finally {
        useAnnouncementStoreBase.setState((draft) => {
          draft.hasHydrated = true
        })
        hydratePromise = null
      }
    })()

    await hydratePromise
  },

  async markStageSeen (id: string, stage: AnnouncementStage, appVersion: string) {
    const nowIso = new Date().toISOString()
    useAnnouncementStoreBase.setState((draft) => {
      const entry = draft.localState.announcements[id] ?? createEmptyAnnouncementUserState()
      if (!entry.stagesSeen[stage]) {
        entry.stagesSeen[stage] = nowIso
      }
      entry.seenAppVersion = appVersion
      draft.localState.announcements[id] = entry
      draft.localState.lastSeenAppVersion = appVersion
      if (!draft.localState.firstSeenAt) {
        draft.localState.firstSeenAt = nowIso
      }
    })

    await persistPatch({
      action: AnnouncementPatchAction.MARK_STAGE_SEEN,
      id,
      stage,
      appVersion
    })
  },

  async incrementVisitAfterSeen (id: string) {
    useAnnouncementStoreBase.setState((draft) => {
      const entry = draft.localState.announcements[id] ?? createEmptyAnnouncementUserState()
      entry.visitCountAfterSeen += 1
      draft.localState.announcements[id] = entry
    })

    await persistPatch({
      action: AnnouncementPatchAction.INCREMENT_VISIT_AFTER_SEEN,
      id
    })
  },

  async dismiss (
    id: string,
    reason: AnnouncementDismissalReason,
    options?: { interacted?: boolean, appVersion?: string }
  ) {
    const nowIso = new Date().toISOString()
    useAnnouncementStoreBase.setState((draft) => {
      const entry = draft.localState.announcements[id] ?? createEmptyAnnouncementUserState()
      if (!entry.dismissedAt) {
        entry.dismissedAt = nowIso
        entry.dismissalReason = reason
      }
      if (options?.interacted && !entry.interactedAt) {
        entry.interactedAt = nowIso
      }
      draft.localState.announcements[id] = entry
      if (options?.appVersion) {
        draft.localState.lastSeenAppVersion = options.appVersion
      }
    })

    await persistPatch({
      action: AnnouncementPatchAction.DISMISS,
      id,
      reason,
      interacted: options?.interacted,
      appVersion: options?.appVersion
    })
  },

  async markSuperseded (updates: ISupersededAnnouncementUpdate[], appVersion: string) {
    if (updates.length === 0) return
    const nowIso = new Date().toISOString()
    useAnnouncementStoreBase.setState((draft) => {
      draft.localState.lastSeenAppVersion = appVersion
      for (const update of updates) {
        const entry = draft.localState.announcements[update.id] ?? createEmptyAnnouncementUserState()
        if (entry.dismissedAt || entry.supersededBy) continue
        entry.supersededBy = update.supersededBy
        entry.supersededAt = nowIso
        draft.localState.announcements[update.id] = entry
      }
    })

    await persistPatch({
      action: AnnouncementPatchAction.MARK_SUPERSEDED,
      updates,
      appVersion
    })
  },

  async resetAll () {
    useAnnouncementStoreBase.setState((draft) => {
      draft.localState.announcements = {}
    })

    await persistPatch({
      action: AnnouncementPatchAction.RESET_ALL
    })
  }
}
