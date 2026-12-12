import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { LoaderCircleIcon } from 'lucide-react'
import { IPicGoCloudPageErrorCode } from '#/types/cloudPage'
import { cloudPageAdapter, getPicGoCloudPagePortalUrl } from '@/adapters/cloud-page'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  CloudPageConfirmAction,
  cloudPageStoreActions,
  useCloudPageStore
} from '@/store/cloud-page'
import { resolvePicGoCloudPageErrorMessage } from '@/utils/cloud-page-error'
import { CloudPageErrorAlert } from './cloud-page-shared'

export function CloudPageConfirmDialog () {
  const { t } = useTranslation()
  const confirm = useCloudPageStore.use.confirm()
  const isPublish = confirm.action === CloudPageConfirmAction.PUBLISH
  const isFileMode = confirm.path !== ''
  const error = confirm.error
  const isConflict = error?.code === IPicGoCloudPageErrorCode.DRAFT_CONFLICT
    || error?.code === IPicGoCloudPageErrorCode.PUBLICATION_CONFLICT
  // By page id the expected versions came from the list, which is refreshed after a conflict: start again from there.
  const isStaleListConflict = !isFileMode && isConflict

  async function handleRun (ignoreLocalChanges = false) {
    const page = await cloudPageStoreActions.runConfirm({ ignoreLocalChanges })
    if (!page) return
    if (isPublish) {
      toast.success(t('PICGO_CLOUD_PAGE_PUBLISHED'))
    } else {
      toast.success(t('PICGO_CLOUD_PAGE_WITHDRAWN'))
    }
  }

  async function handleOpenSaveDialog (replaceCloudDraft: boolean) {
    const filePath = confirm.path
    cloudPageStoreActions.closeConfirm()
    await cloudPageStoreActions.openSaveDialog(filePath, { replaceCloudDraft })
  }

  const retryable = error?.code === IPicGoCloudPageErrorCode.OPERATION_PENDING
    || (isFileMode && error?.code === IPicGoCloudPageErrorCode.PUBLICATION_CONFLICT)
    || error?.code === IPicGoCloudPageErrorCode.BUSY
    || error?.code === IPicGoCloudPageErrorCode.LOCKED

  return (
    <AlertDialog
      open={confirm.open}
      onOpenChange={(open) => {
        if (!open) cloudPageStoreActions.closeConfirm()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {isPublish
              ? t('PICGO_CLOUD_PAGE_PUBLISH_CONFIRM_TITLE', { title: confirm.title })
              : t('PICGO_CLOUD_PAGE_WITHDRAW_CONFIRM_TITLE', { title: confirm.title })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {isPublish ? t('PICGO_CLOUD_PAGE_PUBLISH_CONFIRM_DESC') : t('PICGO_CLOUD_PAGE_WITHDRAW_CONFIRM_DESC')}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {error
          ? (
            <CloudPageErrorAlert
              message={isStaleListConflict ? t('PICGO_CLOUD_PAGE_ERROR_PAGE_CHANGED') : resolvePicGoCloudPageErrorMessage(t, error)}
            >
              {isFileMode && error.code === IPicGoCloudPageErrorCode.LOCAL_CHANGED
                ? (
                  <>
                    <Button size="sm" variant="outline" disabled={confirm.isRunning} onClick={async () => await handleOpenSaveDialog(false)}>
                      {t('PICGO_CLOUD_PAGE_SYNC_FIRST')}
                    </Button>
                    <Button size="sm" variant="outline" disabled={confirm.isRunning} onClick={async () => await handleRun(true)}>
                      {t('PICGO_CLOUD_PAGE_PUBLISH_SAVED_VERSION')}
                    </Button>
                  </>
                )
                : null}
              {error.code === IPicGoCloudPageErrorCode.DRAFT_CONFLICT
                ? (
                  <Button size="sm" variant="outline" onClick={() => cloudPageAdapter.openURL(getPicGoCloudPagePortalUrl(confirm.pageId))}>
                    {t('PICGO_CLOUD_PAGE_OPEN_IN_CLOUD')}
                  </Button>
                )
                : null}
              {isFileMode && error.code === IPicGoCloudPageErrorCode.DRAFT_CONFLICT
                ? (
                  <Button size="sm" variant="outline" disabled={confirm.isRunning} onClick={async () => await handleOpenSaveDialog(true)}>
                    {t('PICGO_CLOUD_PAGE_REPLACE_CLOUD_DRAFT')}
                  </Button>
                )
                : null}
            </CloudPageErrorAlert>
          )
          : null}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={confirm.isRunning}>{t('CANCEL')}</AlertDialogCancel>
          <Button
            variant={isPublish ? 'default' : 'destructive'}
            disabled={confirm.isRunning || isStaleListConflict}
            onClick={async (event) => {
              event.preventDefault()
              await handleRun()
            }}
          >
            {confirm.isRunning ? <LoaderCircleIcon className="animate-spin" /> : null}
            {retryable
              ? t('PICGO_CLOUD_RETRY')
              : isPublish ? t('PICGO_CLOUD_PAGE_PUBLISH') : t('PICGO_CLOUD_PAGE_WITHDRAW')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
