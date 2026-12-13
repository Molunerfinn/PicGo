import os from 'os'
import path from 'path'
import fs from 'fs-extra'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AnnouncementDismissalReason,
  AnnouncementPatchAction,
  AnnouncementStage,
  PICGO_STATE_SCHEMA_VERSION
} from '#/types/appState'
import { LocalStateManager } from '~/main/apis/app/state/localStateManager'

describe('LocalStateManager (picgo-state.json)', () => {
  let tempDir: string
  let statePath: string

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'picgo-local-state-'))
    statePath = path.join(tempDir, 'picgo-state.json')
  })

  afterEach(async () => {
    await fs.remove(tempDir)
  })

  it('returns default empty state when picgo-state.json does not exist', async () => {
    const manager = new LocalStateManager(statePath)
    const state = await manager.getState()

    expect(state).toEqual({
      schemaVersion: PICGO_STATE_SCHEMA_VERSION,
      lastSeenAppVersion: null,
      firstSeenAt: null,
      announcements: {}
    })
    expect(await fs.pathExists(statePath)).toBe(false)
  })

  it('persists stage seen, visits, dismissal, supersede, and reset across manager restarts', async () => {
    const manager = new LocalStateManager(statePath)

    await manager.patchAnnouncement({
      action: AnnouncementPatchAction.MARK_STAGE_SEEN,
      id: 'picgo-pages-v1',
      stage: AnnouncementStage.LOGGED_OUT,
      appVersion: '3.0.5'
    }, '2026-04-15T08:00:00.000Z')

    await manager.patchAnnouncement({
      action: AnnouncementPatchAction.MARK_STAGE_SEEN,
      id: 'picgo-pages-v1',
      stage: AnnouncementStage.LOGGED_IN,
      appVersion: '3.0.5'
    }, '2026-04-15T08:05:00.000Z')

    await manager.patchAnnouncement({
      action: AnnouncementPatchAction.INCREMENT_VISIT_AFTER_SEEN,
      id: 'picgo-pages-v1'
    }, '2026-04-15T08:06:00.000Z')

    await manager.patchAnnouncement({
      action: AnnouncementPatchAction.DISMISS,
      id: 'picgo-pages-v1',
      reason: AnnouncementDismissalReason.USER_INTERACTION,
      interacted: true,
      appVersion: '3.0.5'
    }, '2026-04-15T08:07:00.000Z')

    await manager.patchAnnouncement({
      action: AnnouncementPatchAction.MARK_SUPERSEDED,
      appVersion: '3.2.0',
      updates: [
        // Already dismissed -> must stay untouched (not overwritten with supersededBy).
        { id: 'picgo-pages-v1', supersededBy: 'future-v1' },
        // Unseen -> must be recorded as superseded.
        { id: 'older-unseen-v1', supersededBy: 'future-v1' }
      ]
    }, '2026-06-01T10:00:00.000Z')

    // Re-read from disk in a brand-new manager instance.
    const reloaded = new LocalStateManager(statePath)
    const state = await reloaded.getState()

    expect(state.schemaVersion).toBe(PICGO_STATE_SCHEMA_VERSION)
    expect(state.lastSeenAppVersion).toBe('3.2.0')
    expect(state.firstSeenAt).toBe('2026-04-15T08:00:00.000Z')
    expect(state.announcements['picgo-pages-v1']).toEqual({
      stagesSeen: {
        loggedOut: '2026-04-15T08:00:00.000Z',
        loggedIn: '2026-04-15T08:05:00.000Z'
      },
      visitCountAfterSeen: 1,
      dismissedAt: '2026-04-15T08:07:00.000Z',
      dismissalReason: AnnouncementDismissalReason.USER_INTERACTION,
      interactedAt: '2026-04-15T08:07:00.000Z',
      seenAppVersion: '3.0.5',
      supersededBy: null,
      supersededAt: null
    })
    expect(state.announcements['older-unseen-v1']).toEqual({
      stagesSeen: {},
      visitCountAfterSeen: 0,
      dismissedAt: null,
      dismissalReason: null,
      interactedAt: null,
      seenAppVersion: null,
      supersededBy: 'future-v1',
      supersededAt: '2026-06-01T10:00:00.000Z'
    })

    await reloaded.patchAnnouncement({ action: AnnouncementPatchAction.RESET_ALL })
    const afterReset = await new LocalStateManager(statePath).getState()
    expect(afterReset.announcements).toEqual({})
  })

  it('backs up corrupt picgo-state.json, falls back cleanly, and recovers on subsequent writes', async () => {
    await fs.writeFile(statePath, '{ broken json !!!', 'utf-8')
    const warn = vi.fn()
    const error = vi.fn()
    const manager = new LocalStateManager(statePath, { warn, error })

    const state = await manager.getState()
    expect(state.announcements).toEqual({})
    expect(warn).toHaveBeenCalledTimes(1)
    expect(await fs.pathExists(`${statePath}.bak`)).toBe(true)
    expect(await fs.readFile(`${statePath}.bak`, 'utf-8')).toBe('{ broken json !!!')

    await manager.patchAnnouncement({
      action: AnnouncementPatchAction.MARK_STAGE_SEEN,
      id: 'picgo-pages-v1',
      stage: AnnouncementStage.LOGGED_OUT,
      appVersion: '3.0.5'
    }, '2026-04-15T09:00:00.000Z')

    const recovered = await new LocalStateManager(statePath).getState()
    expect(recovered.announcements['picgo-pages-v1']?.stagesSeen.loggedOut).toBe('2026-04-15T09:00:00.000Z')
  })

  it('handles non-object JSON root as corrupt and serializes concurrent patches', async () => {
    await fs.writeFile(statePath, '["not-an-object"]', 'utf-8')
    const warn = vi.fn()
    const manager = new LocalStateManager(statePath, { warn, error: vi.fn() })

    const initial = await manager.getState()
    expect(initial.announcements).toEqual({})
    expect(warn).toHaveBeenCalled()

    await Promise.all([
      manager.patchAnnouncement({
        action: AnnouncementPatchAction.MARK_STAGE_SEEN,
        id: 'a',
        stage: AnnouncementStage.LOGGED_OUT,
        appVersion: '3.0.5'
      }, '2026-04-15T09:00:00.000Z'),
      manager.patchAnnouncement({
        action: AnnouncementPatchAction.MARK_STAGE_SEEN,
        id: 'b',
        stage: AnnouncementStage.LOGGED_IN,
        appVersion: '3.0.5'
      }, '2026-04-15T09:01:00.000Z')
    ])

    const finalState = await new LocalStateManager(statePath).getState()
    expect(finalState.announcements.a?.stagesSeen.loggedOut).toBe('2026-04-15T09:00:00.000Z')
    expect(finalState.announcements.b?.stagesSeen.loggedIn).toBe('2026-04-15T09:01:00.000Z')
  })
})
