import { IpcMainEvent, IpcMainInvokeEvent } from 'electron'
import { trustedIpcMain } from '~/main/utils/ipcSecurity'
import { IRPCActionType } from '~/universal/types/enum'
import { RPC_ACTIONS } from '#/events/constants'
import { configRouter } from './routes/config'
import { versionRouter } from './routes/version'
import { toolboxRouter } from './routes/toolbox'
import { systemRouter } from './routes/system'
import { albumToolboxRouter } from './routes/albumToolbox'
import { cloudRouter } from './routes/cloud'
import { cloudPageRouter } from './routes/cloudPage'
import { pluginsRouter } from './routes/plugins'
import { localStateRouter } from './routes/localState'
import { fail, isIRPCResult, ok } from './utils'

class RPCServer implements IRPCServer {
  private routes: IRPCRoutes = new Map()

  private rpcEventHandler = async (event: IpcMainEvent, action: IRPCActionType, args: any[], callbackId?: string) => {
    try {
      const handler = this.routes.get(action)
      if (!handler) {
        return this.sendBack(event, action, null, callbackId)
      }
      const res = await handler?.(args, event)
      this.sendBack(event, action, res, callbackId)
    } catch (e) {
      this.sendBack(event, action, null, callbackId)
    }
  }

  private rpcInvokeHandler = async (_event: IpcMainInvokeEvent, action: IRPCActionType, args: any[] = []) => {
    const handler = this.routes.get(action)
    if (!handler) {
      return fail(new Error(`RPC action not supported: ${action}`))
    }
    try {
      const res = await handler(args, _event)
      // For invoke-based RPC, normalize the return value to IRPCResult.
      return isIRPCResult(res) ? res : ok(res)
    } catch (e) {
      return fail(e)
    }
  }

  /**
   * if sendback data is null, then it means that the action is not supported or error occurs
   * if there is no callbackId, then do not send back
   */
  private sendBack (event: IpcMainEvent, action: IRPCActionType, data: any, callbackId?: string) {
    if (callbackId) {
      event.sender.send(RPC_ACTIONS, data, action, callbackId)
    }
  }

  start () {
    trustedIpcMain.on(RPC_ACTIONS, this.rpcEventHandler)
    trustedIpcMain.handle(RPC_ACTIONS, this.rpcInvokeHandler)
  }

  use (routes: IRPCRoutes) {
    for (const [action, handler] of routes) {
      this.routes.set(action, handler)
    }
  }

  stop () {
    trustedIpcMain.removeListener(RPC_ACTIONS, this.rpcEventHandler)
    trustedIpcMain.removeHandler(RPC_ACTIONS)
  }
}

const rpcServer = new RPCServer()

rpcServer.use(configRouter.routes())
rpcServer.use(versionRouter.routes())
rpcServer.use(toolboxRouter.routes())
rpcServer.use(systemRouter.routes())
rpcServer.use(albumToolboxRouter.routes())
rpcServer.use(cloudRouter.routes())
rpcServer.use(cloudPageRouter.routes())
rpcServer.use(pluginsRouter.routes())
rpcServer.use(localStateRouter.routes())

export {
  rpcServer
}
