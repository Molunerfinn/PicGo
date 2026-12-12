import { useEffect } from 'react'
import pkg from 'root/package.json'
import {
  AnnouncementCapability,
  type AnnouncementNavTarget
} from '#/types/appState'
import { FEATURE_ANNOUNCEMENTS } from '#/announcements/registry'
import {
  findSupersededAnnouncementUpdates,
  selectActiveAnnouncement,
  type ActiveAnnouncementState
} from '#/announcements/evaluate'
import { usePicGoCloudUserInfo } from '@/queries/picgo-cloud'
import { usePicGoCloudPageAccessQuery } from '@/queries/picgo-cloud-page'
import { announcementStoreActions, useAnnouncementStore } from '@/store'

export function useActiveAnnouncement (): ActiveAnnouncementState | null {
  const localState = useAnnouncementStore.use.localState()
  const hasHydrated = useAnnouncementStore.use.hasHydrated()
  const { userInfo, isPaid, isFetched: isUserInfoFetched } = usePicGoCloudUserInfo()
  const cloudUser = userInfo?.user ?? null
  const { data: pageAccess } = usePicGoCloudPageAccessQuery(cloudUser)

  const appVersion = pkg.version
  const isAuthResolved = isUserInfoFetched || userInfo !== undefined
  const isLoggedIn = Boolean(cloudUser)

  // Reconcile older unseen announcements into `picgo-state.json` whenever a newer applicable announcement exists.
  useEffect(() => {
    if (!hasHydrated || !isAuthResolved) return
    const supersededUpdates = findSupersededAnnouncementUpdates(
      FEATURE_ANNOUNCEMENTS,
      localState,
      { appVersion, isLoggedIn }
    )
    if (supersededUpdates.length === 0) return

    async function persistSuperseded () {
      await announcementStoreActions.markSuperseded(supersededUpdates, appVersion)
    }
    persistSuperseded()
  }, [appVersion, hasHydrated, isAuthResolved, isLoggedIn, localState])

  if (!hasHydrated || !isAuthResolved) return null

  return selectActiveAnnouncement(FEATURE_ANNOUNCEMENTS, localState, {
    appVersion,
    isLoggedIn,
    capabilities: {
      [AnnouncementCapability.CLOUD_PAGES_AUTHORING]: pageAccess?.pageAuthoringEnabled,
      [AnnouncementCapability.CLOUD_PAID_PLAN]: isPaid
    }
  })
}

export function useNavAnnouncement (targetNav: AnnouncementNavTarget) {
  const active = useActiveAnnouncement()
  const matchesNav = active?.announcement.targetNav === targetNav

  return {
    active: matchesNav ? active : null,
    showDot: matchesNav ? active.showDot : false,
    tooltipKey: matchesNav && active.showDot ? active.announcement.copyKeys.tooltipKey : undefined
  }
}

export function useAnnouncementById (id: string): ActiveAnnouncementState | null {
  const active = useActiveAnnouncement()
  return active?.announcement.id === id ? active : null
}
