import type { TFunction } from 'i18next'
import { toast } from 'sonner'
import type { IPicGoCloudPageSaveResult } from '#/types/cloudPage'

export function notifyPageSaved (t: TFunction, result: IPicGoCloudPageSaveResult) {
  if (result.failed.length > 0) {
    toast.warning(t('PICGO_CLOUD_PAGE_SAVED_WITH_FAILURES', { n: result.failed.length }))
    return
  }
  if (result.unchanged) {
    toast(t('PICGO_CLOUD_PAGE_UNCHANGED'))
    return
  }
  toast.success(t('PICGO_CLOUD_PAGE_SAVED'))
}
