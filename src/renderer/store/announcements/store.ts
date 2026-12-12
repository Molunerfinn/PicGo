import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import {
  createDefaultPicGoLocalState,
  type IPicGoLocalState
} from '#/types/appState'
import { createSelectors } from '@/store/create-selectors'

export interface AnnouncementStoreState {
  localState: IPicGoLocalState
  hasHydrated: boolean
}

export const initialAnnouncementStoreState: AnnouncementStoreState = {
  localState: createDefaultPicGoLocalState(),
  hasHydrated: false
}

export const useAnnouncementStoreBase = create<AnnouncementStoreState>()(
  immer(() => initialAnnouncementStoreState)
)

export const useAnnouncementStore = createSelectors(useAnnouncementStoreBase)
