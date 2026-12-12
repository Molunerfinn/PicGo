import type {
  IPatchAnnouncementStatePayload,
  IPicGoLocalState
} from '#/types/appState'
import { IRPCActionType } from '#/types/enum'
import { invokeRPC } from '@/utils/dataSender'

export const announcementsAdapter = {
  async getLocalState () {
    return await invokeRPC<IPicGoLocalState>(IRPCActionType.GET_LOCAL_STATE)
  },
  async patchAnnouncementState (payload: IPatchAnnouncementStatePayload) {
    return await invokeRPC<IPicGoLocalState>(IRPCActionType.PATCH_ANNOUNCEMENT_STATE, payload)
  }
}
