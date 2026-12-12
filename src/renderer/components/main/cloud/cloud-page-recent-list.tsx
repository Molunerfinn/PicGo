import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  CodeIcon,
  EyeIcon,
  EyeOffIcon,
  FileTextIcon,
  LoaderCircleIcon,
  RefreshCwIcon,
  SendIcon,
  XIcon
} from 'lucide-react'
import {
  IPicGoCloudPageSourceType,
  type IPicGoCloudPageRecentFile
} from '#/types/cloudPage'
import { cloudPageAdapter } from '@/adapters/cloud-page'
import { Button } from '@/components/ui/button'
import { usePicGoCloudPageStatusQuery } from '@/queries/picgo-cloud-page'
import {
  CloudPageBusyAction,
  CloudPageConfirmAction,
  CloudPageSyncOutcome,
  cloudPageStoreActions,
  useCloudPageStore
} from '@/store/cloud-page'
import {
  resolvePicGoCloudPageErrorMessage,
  toPicGoCloudPageError
} from '@/utils/cloud-page-error'
import { CloudPageStatusBadges, IconActionButton } from './cloud-page-shared'
import { canPublishPage, getFileName } from './cloud-page-utils'
import { notifyPageSaved } from './cloud-page-toasts'

function CloudPageRecentRow ({ entry }: { entry: IPicGoCloudPageRecentFile }) {
  const { t } = useTranslation()
  const busyAction = useCloudPageStore.use.busyPaths()[entry.path]
  const { data: status, error, isLoading } = usePicGoCloudPageStatusQuery(entry.path)
  const page = status?.page
  const title = page?.title || entry.title || getFileName(entry.path)
  const isBusy = Boolean(busyAction)
  const SourceIcon = entry.sourceType === IPicGoCloudPageSourceType.HTML ? CodeIcon : FileTextIcon

  async function handleSync () {
    const result = await cloudPageStoreActions.syncRecentPage(entry)
    if (result.outcome === CloudPageSyncOutcome.SAVED) {
      notifyPageSaved(t, result.result)
    } else if (result.outcome === CloudPageSyncOutcome.FAILED) {
      toast.error(resolvePicGoCloudPageErrorMessage(t, result.error))
    }
  }

  async function handleRemove () {
    try {
      await cloudPageStoreActions.removeRecentPage(entry)
    } catch (removeError) {
      console.error(removeError)
      toast.error(String(removeError))
    }
  }

  return (
    <li className="flex items-center gap-3 py-3">
      <div className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
        <SourceIcon className="size-4" />
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="truncate text-sm font-medium" title={title}>{title}</span>
          {page
            ? <CloudPageStatusBadges page={page} localChanged={status?.localChanged} draftChanged={status?.draftChanged} />
            : isLoading
              ? <LoaderCircleIcon className="text-muted-foreground size-3.5 animate-spin" />
              : null}
        </div>
        <div className="text-muted-foreground truncate text-xs" title={entry.path}>
          {error ? resolvePicGoCloudPageErrorMessage(t, toPicGoCloudPageError(error)) : entry.path}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <IconActionButton label={t('PICGO_CLOUD_PAGE_SYNC')}>
          <Button size="icon-sm" variant="ghost" aria-label={t('PICGO_CLOUD_PAGE_SYNC')} disabled={isBusy} onClick={handleSync}>
            {busyAction === CloudPageBusyAction.SCAN || busyAction === CloudPageBusyAction.SAVE
              ? <LoaderCircleIcon className="animate-spin" />
              : <RefreshCwIcon />}
          </Button>
        </IconActionButton>
        {page?.previewUrl
          ? (
            <IconActionButton label={t('PICGO_CLOUD_PAGE_PREVIEW')}>
              <Button size="icon-sm" variant="ghost" aria-label={t('PICGO_CLOUD_PAGE_PREVIEW')} onClick={() => cloudPageAdapter.openURL(page.previewUrl ?? '')}>
                <EyeIcon />
              </Button>
            </IconActionButton>
          )
          : null}
        {page && canPublishPage(page)
          ? (
            <IconActionButton label={t('PICGO_CLOUD_PAGE_PUBLISH')}>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={t('PICGO_CLOUD_PAGE_PUBLISH')}
                disabled={isBusy}
                onClick={() => cloudPageStoreActions.openConfirm(CloudPageConfirmAction.PUBLISH, entry.path, title)}
              >
                {busyAction === CloudPageBusyAction.PUBLISH ? <LoaderCircleIcon className="animate-spin" /> : <SendIcon />}
              </Button>
            </IconActionButton>
          )
          : null}
        {page?.online
          ? (
            <IconActionButton label={t('PICGO_CLOUD_PAGE_WITHDRAW')}>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={t('PICGO_CLOUD_PAGE_WITHDRAW')}
                disabled={isBusy}
                onClick={() => cloudPageStoreActions.openConfirm(CloudPageConfirmAction.WITHDRAW, entry.path, title)}
              >
                {busyAction === CloudPageBusyAction.WITHDRAW ? <LoaderCircleIcon className="animate-spin" /> : <EyeOffIcon />}
              </Button>
            </IconActionButton>
          )
          : null}
        <IconActionButton label={t('PICGO_CLOUD_PAGE_REMOVE_FROM_LIST')}>
          <Button size="icon-sm" variant="ghost" aria-label={t('PICGO_CLOUD_PAGE_REMOVE_FROM_LIST')} disabled={isBusy} onClick={handleRemove}>
            <XIcon />
          </Button>
        </IconActionButton>
      </div>
    </li>
  )
}

export function CloudPageRecentList ({ entries }: { entries: IPicGoCloudPageRecentFile[] }) {
  const { t } = useTranslation()

  return (
    <section className="space-y-1">
      <h3 className="text-sm font-semibold">{t('PICGO_CLOUD_PAGE_RECENT_TITLE')}</h3>
      {entries.length === 0
        ? <p className="text-muted-foreground py-3 text-sm">{t('PICGO_CLOUD_PAGE_RECENT_EMPTY')}</p>
        : (
          <ul className="divide-y">
            {entries.map(entry => <CloudPageRecentRow key={`${entry.userId}:${entry.path}`} entry={entry} />)}
          </ul>
        )}
    </section>
  )
}
