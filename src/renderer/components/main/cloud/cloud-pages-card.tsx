import { useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ExternalLinkIcon, FileUpIcon, GlobeIcon, LoaderCircleIcon } from 'lucide-react'
import { IPicGoCloudPageChooseFileKind } from '#/types/cloudPage'
import { IRPCActionType } from '#/types/enum'
import { isPicGoCloudPageSourceFile } from '#/utils/cloudPage'
import { cloudPageAdapter } from '@/adapters/cloud-page'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { useIPCOn } from '@/hooks/useIPC'
import { cn } from '@/lib/utils'
import { usePicGoCloudPageAccessQuery } from '@/queries/picgo-cloud-page'
import { settingsStoreActions, useAppStore } from '@/store'
import { cloudPageStoreActions, useCloudPageStore } from '@/store/cloud-page'
import { getFilePath } from '@/utils/common'
import { CloudCardShell } from './cloud-card-shell'
import { CloudPageConfirmDialog } from './cloud-page-confirm-dialog'
import { CloudPageRecentList } from './cloud-page-recent-list'
import { CloudPageResult } from './cloud-page-result'
import { CloudPageSaveDialog } from './cloud-page-save-dialog'

/**
 * PicGo Pages: save a local Markdown or HTML file as a PicGo Cloud page. Shown only to accounts that can author pages.
 */
export function CloudPagesCard ({ user }: { user: string }) {
  const { data: access } = usePicGoCloudPageAccessQuery(user)

  if (!access?.pageAuthoringEnabled) return null

  return <CloudPagesCardBody userId={access.userId} />
}

function CloudPagesCardBody ({ userId }: { userId: string }) {
  const { t } = useTranslation()
  const appConfig = useAppStore.use.appConfig()
  const dialog = useCloudPageStore.use.dialog()
  const [isDragging, setIsDragging] = useState(false)
  const [isLocalCopyUpdating, setIsLocalCopyUpdating] = useState(false)

  const pageLocalCopy = appConfig?.settings.picgoCloud.pageLocalCopy ?? true
  const recentPages = (appConfig?.settings.picgoCloud.recentPages ?? []).filter(entry => entry.userId === userId)
  const isDialogBusy = dialog.open && (dialog.isScanning || dialog.isSaving)
  const hasSavedBefore = recentPages.some(entry => entry.path === dialog.path || entry.path === dialog.scan?.path)

  useIPCOn(IRPCActionType.PICGO_CLOUD_PAGE_UPLOAD_PROGRESS, cloudPageStoreActions.applyUploadProgress)

  async function openFile (filePath: string) {
    if (!isPicGoCloudPageSourceFile(filePath)) {
      toast.error(t('PICGO_CLOUD_PAGE_ERROR_UNSUPPORTED_SOURCE'))
      return
    }
    const entry = recentPages.find(item => item.path === filePath)
    await cloudPageStoreActions.openSaveDialog(filePath, { title: entry?.customTitle, cover: entry?.cover })
  }

  async function handleChooseFile () {
    const result = await cloudPageAdapter.chooseFile(IPicGoCloudPageChooseFileKind.SOURCE)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    if (result.data) await openFile(result.data)
  }

  async function handleDrop (event: DragEvent<HTMLElement>) {
    event.preventDefault()
    setIsDragging(false)
    if (isDialogBusy) return
    const file = event.dataTransfer.files.item(0)
    if (!file) return
    const filePath = getFilePath(file)
    if (!filePath) return
    await openFile(filePath)
  }

  async function handleLocalCopyChange (checked: boolean) {
    setIsLocalCopyUpdating(true)
    try {
      await settingsStoreActions.saveSettingsConfig('settings.picgoCloud.pageLocalCopy', checked)
    } catch (error) {
      console.error(error)
      toast.error(String(error))
    } finally {
      setIsLocalCopyUpdating(false)
    }
  }

  return (
    <>
      <CloudCardShell
        className={cn('flex flex-col gap-5 transition-colors', isDragging ? 'border-primary bg-primary/5' : '')}
        onDragOver={(event) => {
          event.preventDefault()
          if (!isDragging) setIsDragging(true)
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
          setIsDragging(false)
        }}
        onDrop={handleDrop}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
              <GlobeIcon className="size-5" />
            </div>
            <h2 className="text-lg font-semibold text-foreground">{t('PICGO_CLOUD_PAGE_TITLE')}</h2>
          </div>
          <Button size="sm" variant="ghost" onClick={() => cloudPageAdapter.openAllPages()}>
            {t('PICGO_CLOUD_PAGE_VIEW_ALL')}
            <ExternalLinkIcon />
          </Button>
        </div>

        <div
          className={cn(
            'flex flex-wrap items-center justify-between gap-4 rounded-lg border border-dashed px-4 py-5',
            isDragging ? 'border-primary' : 'border-border'
          )}
        >
          <div className="text-muted-foreground flex min-w-0 items-center gap-3 text-sm">
            <FileUpIcon className="size-5 shrink-0" />
            <span>{t('PICGO_CLOUD_PAGE_DROP_HINT')}</span>
          </div>
          <Button size="sm" disabled={isDialogBusy} onClick={handleChooseFile}>
            {isDialogBusy ? <LoaderCircleIcon className="animate-spin" /> : null}
            {t('PICGO_CLOUD_PAGE_CHOOSE_FILE')}
          </Button>
        </div>

        <div className="flex items-center justify-between gap-4 text-sm">
          <span id="picgo-cloud-page-local-copy">{t('PICGO_CLOUD_PAGE_LOCAL_COPY_SWITCH')}</span>
          <Switch
            checked={pageLocalCopy}
            disabled={isLocalCopyUpdating}
            aria-labelledby="picgo-cloud-page-local-copy"
            onCheckedChange={handleLocalCopyChange}
          />
        </div>

        <CloudPageResult />

        <Separator />

        <CloudPageRecentList entries={recentPages} />
      </CloudCardShell>

      <CloudPageSaveDialog hasSavedBefore={hasSavedBefore} />
      <CloudPageConfirmDialog recentPages={recentPages} />
    </>
  )
}
