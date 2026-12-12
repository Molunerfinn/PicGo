
type IRPCResult<T> =
  | { success: true, data: T }
  | { success: false, error: string, code?: string }

type IGetUploaderConfigListArgs = [type: string]
type IDeleteUploaderConfigArgs = [type: string, configName: string]
type ISelectUploaderConfigArgs = [type: string, configName: string]
type IUpdateUploaderConfigArgs = [type: string, configId: string, config: IStringKeyMap]
type ICopyUploaderConfigArgs = [type: string, configName: string, newConfigName: string]
type IGetLatestVersionArgs = [isCheckBetaVersion: boolean]
type IGetWindowStateArgs = []
type IToolboxCheckArgs = [type: import('./enum').IToolboxItemType]
type IOpenFileArgs = [filePath: string]
type ICopyTextArgs = [text: string]
type IShowItemInFolderArgs = [filePath: string]
type IShowDockIconArgs = [visible: boolean]
type IShowMenubarIconArgs = [visible: boolean]
type IShowNotificationArgs = [title: string, body: string, id?: string]
type IGetAlbumMenuListArgs = [selectedList: IAlbumItem[]]

/** Response of `GET_INSTALLED_PLUGIN_README` */
interface IInstalledPluginReadme {
  /** README markdown, or '' when the package has none */
  content: string
  /** `file://` URL of the plugin package folder, ending with `/`; '' when no plugin name was given */
  baseUrl: string
}

interface IRPCServer {
  start: () => void
  stop: () => void
  use: (routes: IRPCRoutes) => void
}

type IRPCRoutes = Map<import('./enum').IRPCActionType, IRPCHandler<any>>

type IRPCHandler<T> = (args: any[], event: import('electron').IpcMainEvent | import('electron').IpcMainInvokeEvent) => Promise<T>

interface IRPCRouter {
  add<T>(action: import('./enum').IRPCActionType, handler: IRPCHandler<T>): IRPCRouter
  routes: () => IRPCRoutes
}

type IToolboxChecker<T = any> = (event: import('electron').IpcMainEvent | import('electron').IpcMainInvokeEvent) => Promise<T>

type IToolboxCheckerMap<T extends import('./enum').IToolboxItemType> = {
  [type in T]: IToolboxChecker
}

type IToolboxFixMap<T extends import('./enum').IToolboxItemType> = {
  [type in T]: IToolboxChecker<IToolboxCheckRes>
}

type IToolboxCheckRes = {
  type: import('./enum').IToolboxItemType
  status: import('./enum').IToolboxItemCheckStatus,
  msg?: string
  value?: any
}
