import path from 'path'
import fs from 'fs-extra'
import writeFile from 'write-file-atomic'
import {
  AnnouncementDismissalReason,
  AnnouncementPatchAction,
  PICGO_STATE_SCHEMA_VERSION,
  createDefaultPicGoLocalState,
  createEmptyAnnouncementUserState,
  type IAnnouncementUserState,
  type IPatchAnnouncementStatePayload,
  type IPicGoLocalState
} from '#/types/appState'

interface LocalStateLogger {
  warn: (message: string) => void
  error: (message: string) => void
}

const defaultLogger: LocalStateLogger = {
  warn: (message) => console.warn(message),
  error: (message) => console.error(message)
}

function isPlainObject (value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function asNullableString (value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function asDismissalReason (value: unknown): AnnouncementDismissalReason | null {
  if (typeof value !== 'string') return null
  const valid = Object.values(AnnouncementDismissalReason).find((item) => item === value)
  return valid ?? null
}

function normalizeAnnouncementEntry (raw: unknown): IAnnouncementUserState {
  if (!isPlainObject(raw)) return createEmptyAnnouncementUserState()

  const rawStages = isPlainObject(raw.stagesSeen) ? raw.stagesSeen : {}
  const stagesSeen: IAnnouncementUserState['stagesSeen'] = {}
  if (typeof rawStages.loggedOut === 'string' && rawStages.loggedOut.length > 0) {
    stagesSeen.loggedOut = rawStages.loggedOut
  }
  if (typeof rawStages.loggedIn === 'string' && rawStages.loggedIn.length > 0) {
    stagesSeen.loggedIn = rawStages.loggedIn
  }

  const visitCountAfterSeen =
    typeof raw.visitCountAfterSeen === 'number' && Number.isFinite(raw.visitCountAfterSeen) && raw.visitCountAfterSeen >= 0
      ? Math.floor(raw.visitCountAfterSeen)
      : 0

  return {
    stagesSeen,
    visitCountAfterSeen,
    dismissedAt: asNullableString(raw.dismissedAt),
    dismissalReason: asDismissalReason(raw.dismissalReason),
    interactedAt: asNullableString(raw.interactedAt),
    seenAppVersion: asNullableString(raw.seenAppVersion),
    supersededBy: asNullableString(raw.supersededBy),
    supersededAt: asNullableString(raw.supersededAt)
  }
}

function normalizeLocalState (raw: unknown): IPicGoLocalState {
  if (!isPlainObject(raw)) {
    throw new Error('Local state root must be a JSON object')
  }

  const announcements: Record<string, IAnnouncementUserState> = {}
  if (isPlainObject(raw.announcements)) {
    for (const [id, entry] of Object.entries(raw.announcements)) {
      if (id.length > 0) {
        announcements[id] = normalizeAnnouncementEntry(entry)
      }
    }
  }

  return {
    schemaVersion: PICGO_STATE_SCHEMA_VERSION,
    lastSeenAppVersion: asNullableString(raw.lastSeenAppVersion),
    firstSeenAt: asNullableString(raw.firstSeenAt),
    announcements
  }
}

function cloneState (state: IPicGoLocalState): IPicGoLocalState {
  const announcements: Record<string, IAnnouncementUserState> = {}
  for (const [id, entry] of Object.entries(state.announcements)) {
    announcements[id] = {
      ...entry,
      stagesSeen: { ...entry.stagesSeen }
    }
  }
  return {
    ...state,
    announcements
  }
}

/**
 * Manages device-local UI state stored in `<userData>/picgo-state.json`.
 * Kept separate from `data.json` so ephemeral onboarding/seen flags are never synced
 * or conflicted by PicGo Cloud Configuration Sync.
 */
export class LocalStateManager {
  private readonly statePath: string
  private readonly logger: LocalStateLogger
  private cachedState: IPicGoLocalState | null = null
  private operationChain: Promise<unknown> = Promise.resolve()

  constructor (statePath: string, logger: LocalStateLogger = defaultLogger) {
    this.statePath = statePath
    this.logger = logger
  }

  private enqueue<T> (task: () => Promise<T>): Promise<T> {
    const next = this.operationChain.then(task, task)
    this.operationChain = next.then(() => undefined, () => undefined)
    return next
  }

  private async backupCorruptFile () {
    const backupPath = `${this.statePath}.bak`
    try {
      if (await fs.pathExists(this.statePath)) {
        await fs.copy(this.statePath, backupPath, { overwrite: true })
      }
    } catch (error) {
      this.logger.warn(`[LocalStateManager] Failed to back up corrupt state file: ${String(error)}`)
    }
  }

  private async loadFromDisk (): Promise<IPicGoLocalState> {
    try {
      const exists = await fs.pathExists(this.statePath)
      if (!exists) {
        return createDefaultPicGoLocalState()
      }
      const rawText = await fs.readFile(this.statePath, 'utf-8')
      if (!rawText.trim()) {
        return createDefaultPicGoLocalState()
      }
      const parsed: unknown = JSON.parse(rawText)
      return normalizeLocalState(parsed)
    } catch (error) {
      this.logger.warn(`[LocalStateManager] Corrupt or unreadable picgo-state.json, resetting in memory: ${String(error)}`)
      await this.backupCorruptFile()
      return createDefaultPicGoLocalState()
    }
  }

  private async persistToDisk (state: IPicGoLocalState): Promise<void> {
    try {
      await fs.ensureDir(path.dirname(this.statePath))
      await writeFile(this.statePath, JSON.stringify(state, null, 2), { encoding: 'utf-8' })
    } catch (error) {
      this.logger.error(`[LocalStateManager] Failed to persist picgo-state.json: ${String(error)}`)
    }
  }

  private async ensureLoaded (): Promise<IPicGoLocalState> {
    if (!this.cachedState) {
      this.cachedState = await this.loadFromDisk()
    }
    return this.cachedState
  }

  public async getState (): Promise<IPicGoLocalState> {
    return await this.enqueue(async () => {
      const state = await this.ensureLoaded()
      return cloneState(state)
    })
  }

  public async patchAnnouncement (
    payload: IPatchAnnouncementStatePayload,
    nowIso: string = new Date().toISOString()
  ): Promise<IPicGoLocalState> {
    return await this.enqueue(async () => {
      const state = cloneState(await this.ensureLoaded())
      let changed = false

      if (!state.firstSeenAt) {
        state.firstSeenAt = nowIso
        changed = true
      }

      switch (payload.action) {
        case AnnouncementPatchAction.MARK_STAGE_SEEN: {
          const entry = state.announcements[payload.id] ?? createEmptyAnnouncementUserState()
          if (!entry.stagesSeen[payload.stage]) {
            entry.stagesSeen[payload.stage] = nowIso
            changed = true
          }
          if (entry.seenAppVersion !== payload.appVersion) {
            entry.seenAppVersion = payload.appVersion
            changed = true
          }
          if (state.lastSeenAppVersion !== payload.appVersion) {
            state.lastSeenAppVersion = payload.appVersion
            changed = true
          }
          state.announcements[payload.id] = entry
          break
        }

        case AnnouncementPatchAction.INCREMENT_VISIT_AFTER_SEEN: {
          const entry = state.announcements[payload.id] ?? createEmptyAnnouncementUserState()
          entry.visitCountAfterSeen += 1
          state.announcements[payload.id] = entry
          changed = true
          break
        }

        case AnnouncementPatchAction.DISMISS: {
          const entry = state.announcements[payload.id] ?? createEmptyAnnouncementUserState()
          if (!entry.dismissedAt) {
            entry.dismissedAt = nowIso
            entry.dismissalReason = payload.reason
            changed = true
          }
          if (payload.interacted && !entry.interactedAt) {
            entry.interactedAt = nowIso
            changed = true
          }
          if (payload.appVersion && state.lastSeenAppVersion !== payload.appVersion) {
            state.lastSeenAppVersion = payload.appVersion
            changed = true
          }
          state.announcements[payload.id] = entry
          break
        }

        case AnnouncementPatchAction.MARK_SUPERSEDED: {
          if (state.lastSeenAppVersion !== payload.appVersion) {
            state.lastSeenAppVersion = payload.appVersion
            changed = true
          }
          for (const update of payload.updates) {
            const entry = state.announcements[update.id] ?? createEmptyAnnouncementUserState()
            if (entry.dismissedAt || entry.supersededBy) continue
            entry.supersededBy = update.supersededBy
            entry.supersededAt = nowIso
            state.announcements[update.id] = entry
            changed = true
          }
          break
        }

        case AnnouncementPatchAction.RESET_ALL: {
          if (Object.keys(state.announcements).length > 0) {
            state.announcements = {}
            changed = true
          }
          break
        }
      }

      this.cachedState = state
      if (changed) {
        await this.persistToDisk(state)
      }
      return cloneState(state)
    })
  }
}
