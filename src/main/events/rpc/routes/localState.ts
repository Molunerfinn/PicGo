import logger from '@core/picgo/logger'
import { LOCAL_STATE_PATH } from '~/main/utils/env'
import { LocalStateManager } from '~/main/apis/app/state/localStateManager'
import { IRPCActionType } from '~/universal/types/enum'
import type { IPatchAnnouncementStatePayload } from '#/types/appState'
import { RPCRouter } from '../router'

const localStateManager = new LocalStateManager(LOCAL_STATE_PATH, {
  warn: (message) => logger.warn(message),
  error: (message) => logger.error(message)
})

const localStateRouter = new RPCRouter()

localStateRouter
  .add(IRPCActionType.GET_LOCAL_STATE, async () => {
    return await localStateManager.getState()
  })
  .add(IRPCActionType.PATCH_ANNOUNCEMENT_STATE, async (args) => {
    const [payload] = args as [IPatchAnnouncementStatePayload]
    return await localStateManager.patchAnnouncement(payload)
  })

export {
  localStateManager,
  localStateRouter
}
