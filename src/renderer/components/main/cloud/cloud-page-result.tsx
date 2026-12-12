import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  CopyIcon,
  ExternalLinkIcon,
  EyeIcon,
  EyeOffIcon,
  FolderOpenIcon,
  PencilLineIcon,
  SendIcon,
  XIcon
} from 'lucide-react'
import { cloudPageAdapter } from '@/adapters/cloud-page'
import { Button } from '@/components/ui/button'
import {
  CloudPageConfirmAction,
  cloudPageStoreActions,
  useCloudPageStore
} from '@/store/cloud-page'
import { CloudPageStatusBadges, CloudPageWarningList } from './cloud-page-shared'
import { canPublishPage, getFileName, getPageEditorUrl } from './cloud-page-utils'

function Stat ({ label, value, danger = false }: { label: string, value: number, danger?: boolean }) {
  return (
    <div className="bg-muted/40 rounded-lg px-3 py-2">
      <div className={danger && value > 0 ? 'text-destructive text-lg font-semibold' : 'text-lg font-semibold'}>{value}</div>
      <div className="text-muted-foreground text-xs">{label}</div>
    </div>
  )
}

export function CloudPageResult ({ user }: { user: string }) {
  const { t } = useTranslation()
  const lastResult = useCloudPageStore.use.lastResult()
  const resultUser = useCloudPageStore.use.resultUser()
  const busyPaths = useCloudPageStore.use.busyPaths()
  const busyPageIds = useCloudPageStore.use.busyPageIds()

  if (!lastResult || resultUser !== user) return null

  const { page, save, path: filePath } = lastResult
  const isBusy = Boolean(busyPaths[filePath] ?? busyPageIds[page.id])
  const editorUrl = getPageEditorUrl(page)
  const publicUrl = page.online ? page.publicUrl : null

  async function handleCopy (url: string) {
    try {
      await cloudPageAdapter.copyText(url)
      toast.success(t('COPY_LINK_SUCCEED'))
    } catch (error) {
      console.error(error)
      toast.error(String(error))
    }
  }

  async function handleShowInFolder (localCopyPath: string) {
    const result = await cloudPageAdapter.showInFolder(localCopyPath)
    if (!result.success) toast.error(result.error)
  }

  return (
    <section aria-label={t('PICGO_CLOUD_PAGE_RESULT_TITLE')} className="space-y-4 rounded-lg border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="truncate font-semibold" title={page.title}>{page.title || getFileName(filePath)}</div>
          <CloudPageStatusBadges page={page} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {page.previewUrl
            ? (
              <Button size="sm" variant="outline" onClick={() => cloudPageAdapter.openURL(page.previewUrl ?? '')}>
                <EyeIcon />
                {t('PICGO_CLOUD_PAGE_PREVIEW')}
              </Button>
            )
            : null}
          {editorUrl
            ? (
              <Button size="sm" variant="outline" onClick={() => cloudPageAdapter.openURL(editorUrl)}>
                <PencilLineIcon />
                {t('PICGO_CLOUD_PAGE_EDIT_IN_CLOUD')}
              </Button>
            )
            : null}
          {page.online
            ? (
              <Button
                size="sm"
                variant="outline"
                disabled={isBusy}
                onClick={() => cloudPageStoreActions.openFileConfirm(CloudPageConfirmAction.WITHDRAW, filePath, page)}
              >
                <EyeOffIcon />
                {t('PICGO_CLOUD_PAGE_WITHDRAW')}
              </Button>
            )
            : null}
          {canPublishPage(page)
            ? (
              <Button
                size="sm"
                disabled={isBusy}
                onClick={() => cloudPageStoreActions.openFileConfirm(CloudPageConfirmAction.PUBLISH, filePath, page)}
              >
                <SendIcon />
                {t('PICGO_CLOUD_PAGE_PUBLISH')}
              </Button>
            )
            : null}
          <Button
            size="icon-sm"
            variant="ghost"
            className="text-muted-foreground hover:text-foreground"
            aria-label={t('PICGO_CLOUD_PAGE_RESULT_DISMISS')}
            title={t('PICGO_CLOUD_PAGE_RESULT_DISMISS')}
            onClick={cloudPageStoreActions.dismissLastResult}
          >
            <XIcon />
          </Button>
        </div>
      </div>

      {publicUrl
        ? (
          <div className="bg-muted/40 flex items-center gap-2 rounded-lg px-3 py-2">
            <span className="text-muted-foreground shrink-0 text-xs">{t('PICGO_CLOUD_PAGE_PUBLIC_URL')}</span>
            <span className="min-w-0 flex-1 truncate text-sm" title={publicUrl}>{publicUrl}</span>
            <Button size="icon-sm" variant="ghost" aria-label={t('COPY')} onClick={async () => await handleCopy(publicUrl)}>
              <CopyIcon />
            </Button>
            <Button size="icon-sm" variant="ghost" aria-label={t('PICGO_CLOUD_PAGE_OPEN')} onClick={() => cloudPageAdapter.openURL(publicUrl)}>
              <ExternalLinkIcon />
            </Button>
          </div>
        )
        : null}

      {save
        ? (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label={t('PICGO_CLOUD_PAGE_COUNT_UPLOADED')} value={save.uploaded.length} />
              <Stat label={t('PICGO_CLOUD_PAGE_COUNT_CACHED')} value={save.cached.length} />
              <Stat label={t('PICGO_CLOUD_PAGE_COUNT_FAILED')} value={save.failed.length} danger />
              <Stat label={t('PICGO_CLOUD_PAGE_COUNT_MISSING')} value={save.missing.length} danger />
            </div>

            {save.failed.length > 0 || save.missing.length > 0
              ? (
                <ul className="space-y-1 text-sm">
                  {save.failed.map(file => (
                    <li key={`failed-${file.path}`} className="break-words">
                      <span className="font-medium">{file.displayPath}</span>
                      <span className="text-muted-foreground"> — {file.reason}</span>
                    </li>
                  ))}
                  {save.missing.map(file => (
                    <li key={`missing-${file.path}`} className="break-words">
                      <span className="font-medium">{file.displayPath}</span>
                      <span className="text-muted-foreground"> — {t('PICGO_CLOUD_PAGE_FILE_MISSING')}</span>
                    </li>
                  ))}
                </ul>
              )
              : null}

            {save.localCopyPath
              ? (
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-muted-foreground shrink-0 text-xs">{t('PICGO_CLOUD_PAGE_LOCAL_COPY')}</span>
                  <span className="min-w-0 flex-1 truncate" title={save.localCopyPath}>{save.localCopyPath}</span>
                  <Button size="sm" variant="ghost" onClick={async () => await handleShowInFolder(save.localCopyPath ?? '')}>
                    <FolderOpenIcon />
                    {t('PICGO_CLOUD_PAGE_SHOW_IN_FOLDER')}
                  </Button>
                </div>
              )
              : null}

            <CloudPageWarningList warnings={save.warnings} />
          </>
        )
        : null}
    </section>
  )
}
