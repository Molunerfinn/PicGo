import type {
  IPicGoCloudPageAccess,
  IPicGoCloudPageByIdResult,
  IPicGoCloudPageChooseFileKind,
  IPicGoCloudPageListQuery,
  IPicGoCloudPageListResult,
  IPicGoCloudPagePublishByIdOptions,
  IPicGoCloudPagePublicationResult,
  IPicGoCloudPagePublishOptions,
  IPicGoCloudPageSaveOptions,
  IPicGoCloudPageSaveResult,
  IPicGoCloudPageScanOptions,
  IPicGoCloudPageScanResult,
  IPicGoCloudPageStatusResult,
  IPicGoCloudPageWithdrawByIdOptions
} from '#/types/cloudPage'
import { IRPCActionType } from '#/types/enum'
import { clipboard } from '@/utils/bridge'
import { invokeRPC, openURL } from '@/utils/dataSender'
import { PICGO_CLOUD_URL } from './cloud'

export const PICGO_CLOUD_PAGES_URL = `${PICGO_CLOUD_URL}/pages`

/** The page in the PicGo Cloud portal (the editor for Markdown pages). */
export function getPicGoCloudPagePortalUrl (pageId: string) {
  return `${PICGO_CLOUD_PAGES_URL}/${encodeURIComponent(pageId)}`
}

/** Owner-only preview of the page draft. */
export function getPicGoCloudPagePreviewUrl (pageId: string) {
  return `${getPicGoCloudPagePortalUrl(pageId)}/preview`
}

export const cloudPageAdapter = {
  async getAccess () {
    return await invokeRPC<IPicGoCloudPageAccess>(IRPCActionType.PICGO_CLOUD_PAGE_GET_ACCESS)
  },
  async chooseFile (kind: IPicGoCloudPageChooseFileKind) {
    return await invokeRPC<string | null>(IRPCActionType.PICGO_CLOUD_PAGE_CHOOSE_FILE, kind)
  },
  async scan (filePath: string, options: IPicGoCloudPageScanOptions = {}) {
    return await invokeRPC<IPicGoCloudPageScanResult>(IRPCActionType.PICGO_CLOUD_PAGE_SCAN, filePath, options)
  },
  async save (filePath: string, options: IPicGoCloudPageSaveOptions) {
    return await invokeRPC<IPicGoCloudPageSaveResult>(IRPCActionType.PICGO_CLOUD_PAGE_SAVE, filePath, options)
  },
  async getStatus (filePath: string) {
    return await invokeRPC<IPicGoCloudPageStatusResult>(IRPCActionType.PICGO_CLOUD_PAGE_GET_STATUS, filePath)
  },
  async publish (filePath: string, options: IPicGoCloudPagePublishOptions = {}) {
    return await invokeRPC<IPicGoCloudPagePublicationResult>(IRPCActionType.PICGO_CLOUD_PAGE_PUBLISH, filePath, options)
  },
  async withdraw (filePath: string) {
    return await invokeRPC<IPicGoCloudPagePublicationResult>(IRPCActionType.PICGO_CLOUD_PAGE_WITHDRAW, filePath)
  },
  async list (query: IPicGoCloudPageListQuery = {}) {
    return await invokeRPC<IPicGoCloudPageListResult>(IRPCActionType.PICGO_CLOUD_PAGE_LIST, query)
  },
  async bind (filePath: string, pageId: string) {
    return await invokeRPC<IPicGoCloudPageStatusResult>(IRPCActionType.PICGO_CLOUD_PAGE_BIND, filePath, pageId)
  },
  async publishById (pageId: string, options: IPicGoCloudPagePublishByIdOptions = {}) {
    return await invokeRPC<IPicGoCloudPageByIdResult>(IRPCActionType.PICGO_CLOUD_PAGE_PUBLISH_BY_ID, pageId, options)
  },
  async withdrawById (pageId: string, options: IPicGoCloudPageWithdrawByIdOptions = {}) {
    return await invokeRPC<IPicGoCloudPageByIdResult>(IRPCActionType.PICGO_CLOUD_PAGE_WITHDRAW_BY_ID, pageId, options)
  },
  async showInFolder (filePath: string) {
    return await invokeRPC<void>(IRPCActionType.SHOW_ITEM_IN_FOLDER, filePath)
  },
  async copyText (text: string) {
    await clipboard.writeText(text)
  },
  openURL (url: string) {
    openURL(url)
  },
  openAllPages () {
    openURL(PICGO_CLOUD_PAGES_URL)
  }
}
