import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  CodeIcon,
  CopyIcon,
  ExternalLinkIcon,
  EyeIcon,
  EyeOffIcon,
  FilePenLineIcon,
  FileTextIcon,
  LoaderCircleIcon,
  RefreshCwIcon,
  SendIcon
} from 'lucide-react'
import {
  IPicGoCloudPageChooseFileKind,
  IPicGoCloudPageErrorCode,
  IPicGoCloudPageSourceType,
  type IPicGoCloudPageSummary
} from '#/types/cloudPage'
import {
  cloudPageAdapter,
  getPicGoCloudPagePortalUrl,
  getPicGoCloudPagePreviewUrl
} from '@/adapters/cloud-page'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { usePicGoCloudPageListQuery } from '@/queries/picgo-cloud-page'
import {
  CloudPageBindOutcome,
  CloudPageBusyAction,
  CloudPageConfirmAction,
  cloudPageStoreActions,
  useCloudPageStore
} from '@/store/cloud-page'
import {
  resolvePicGoCloudPageErrorMessage,
  toPicGoCloudPageError
} from '@/utils/cloud-page-error'
import { DEFAULT_DATE_TIME_FORMAT } from '@/utils/consts'
import { formatDate } from '@/utils/format'
import { CloudPageStatusBadges, IconActionButton } from './cloud-page-shared'
import { canPublishPage } from './cloud-page-utils'

const PAGE_ACTION_BUTTON_CLASSNAME = 'text-muted-foreground hover:text-primary'

function CloudPageRow ({ page }: { page: IPicGoCloudPageSummary }) {
  const { t } = useTranslation()
  const busyAction = useCloudPageStore.use.busyPageIds()[page.id]
  const isBusy = Boolean(busyAction)
  const isHtml = page.sourceType === IPicGoCloudPageSourceType.HTML
  const SourceIcon = isHtml ? CodeIcon : FileTextIcon
  const updatedAt = formatDate(page.updatedAt, DEFAULT_DATE_TIME_FORMAT)
  const publicUrl = page.online ? page.publicUrl : null

  async function handleCopyPublicUrl (url: string) {
    try {
      await cloudPageAdapter.copyText(url)
      toast.success(t('COPY_LINK_SUCCEED'))
    } catch (error) {
      console.error(error)
      toast.error(String(error))
    }
  }

  async function handleUpdateFromFile () {
    const chosen = await cloudPageAdapter.chooseFile(IPicGoCloudPageChooseFileKind.SOURCE)
    if (!chosen.success) {
      toast.error(chosen.error)
      return
    }
    const filePath = chosen.data
    if (!filePath) return

    const result = await cloudPageStoreActions.bindFileToPage(filePath, page)
    if (result.outcome !== CloudPageBindOutcome.FAILED) return
    if (result.error.code === IPicGoCloudPageErrorCode.SOURCE_TYPE_MISMATCH) {
      toast.error(resolvePicGoCloudPageErrorMessage(t, result.error), {
        action: {
          label: t('PICGO_CLOUD_PAGE_SAVE_AS_NEW_PAGE'),
          onClick: async () => {
            await cloudPageStoreActions.openSaveDialog(filePath, { newPage: true, boundPage: null })
          }
        }
      })
      return
    }
    toast.error(resolvePicGoCloudPageErrorMessage(t, result.error))
  }

  return (
    <li className="flex items-center gap-3 py-3">
      <div className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
        <SourceIcon className="size-4" />
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="truncate text-sm font-medium" title={page.title}>{page.title}</span>
          <Badge variant="outline">{isHtml ? t('PICGO_CLOUD_PAGE_TYPE_HTML') : t('PICGO_CLOUD_PAGE_TYPE_MARKDOWN')}</Badge>
          <CloudPageStatusBadges page={page} />
        </div>
        {updatedAt
          ? <div className="text-muted-foreground text-xs">{t('PICGO_CLOUD_PAGE_UPDATED_AT', { time: updatedAt })}</div>
          : null}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <IconActionButton label={t('PICGO_CLOUD_PAGE_PREVIEW')}>
          <Button size="icon-sm" variant="ghost" className={PAGE_ACTION_BUTTON_CLASSNAME} aria-label={t('PICGO_CLOUD_PAGE_PREVIEW')} onClick={() => cloudPageAdapter.openURL(getPicGoCloudPagePreviewUrl(page.id))}>
            <EyeIcon />
          </Button>
        </IconActionButton>
        <IconActionButton label={t('PICGO_CLOUD_PAGE_OPEN_IN_CLOUD')}>
          <Button size="icon-sm" variant="ghost" className={PAGE_ACTION_BUTTON_CLASSNAME} aria-label={t('PICGO_CLOUD_PAGE_OPEN_IN_CLOUD')} onClick={() => cloudPageAdapter.openURL(getPicGoCloudPagePortalUrl(page.id))}>
            <ExternalLinkIcon />
          </Button>
        </IconActionButton>
        {publicUrl
          ? (
            <IconActionButton label={t('PICGO_CLOUD_PAGE_COPY_PUBLIC_URL')}>
              <Button size="icon-sm" variant="ghost" className={PAGE_ACTION_BUTTON_CLASSNAME} aria-label={t('PICGO_CLOUD_PAGE_COPY_PUBLIC_URL')} onClick={async () => await handleCopyPublicUrl(publicUrl)}>
                <CopyIcon />
              </Button>
            </IconActionButton>
          )
          : null}
        {canPublishPage(page)
          ? (
            <IconActionButton label={t('PICGO_CLOUD_PAGE_PUBLISH')}>
              <Button
                size="icon-sm"
                variant="ghost"
                className={PAGE_ACTION_BUTTON_CLASSNAME}
                aria-label={t('PICGO_CLOUD_PAGE_PUBLISH')}
                disabled={isBusy}
                onClick={() => cloudPageStoreActions.openPageConfirm(CloudPageConfirmAction.PUBLISH, page)}
              >
                {busyAction === CloudPageBusyAction.PUBLISH ? <LoaderCircleIcon className="animate-spin" /> : <SendIcon />}
              </Button>
            </IconActionButton>
          )
          : null}
        {page.online
          ? (
            <IconActionButton label={t('PICGO_CLOUD_PAGE_WITHDRAW')}>
              <Button
                size="icon-sm"
                variant="ghost"
                className={PAGE_ACTION_BUTTON_CLASSNAME}
                aria-label={t('PICGO_CLOUD_PAGE_WITHDRAW')}
                disabled={isBusy}
                onClick={() => cloudPageStoreActions.openPageConfirm(CloudPageConfirmAction.WITHDRAW, page)}
              >
                {busyAction === CloudPageBusyAction.WITHDRAW ? <LoaderCircleIcon className="animate-spin" /> : <EyeOffIcon />}
              </Button>
            </IconActionButton>
          )
          : null}
        <IconActionButton label={t('PICGO_CLOUD_PAGE_UPDATE_FROM_FILE')}>
          <Button size="icon-sm" variant="ghost" className={PAGE_ACTION_BUTTON_CLASSNAME} aria-label={t('PICGO_CLOUD_PAGE_UPDATE_FROM_FILE')} disabled={isBusy} onClick={handleUpdateFromFile}>
            {busyAction === CloudPageBusyAction.BIND ? <LoaderCircleIcon className="animate-spin" /> : <FilePenLineIcon />}
          </Button>
        </IconActionButton>
      </div>
    </li>
  )
}

/** The account's pages, read from PicGo Cloud. */
export function CloudPageList ({ user }: { user: string }) {
  const { t } = useTranslation()
  const {
    data,
    error,
    isLoading,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch
  } = usePicGoCloudPageListQuery(user)
  const pages = data?.pages.flatMap(batch => batch.items) ?? []
  const latestBatch = data?.pages.at(-1)
  const usage = latestBatch
    ? latestBatch.pageLimit === null
      ? latestBatch.total.toLocaleString()
      : `${latestBatch.total.toLocaleString()} / ${latestBatch.pageLimit.toLocaleString()}`
    : null

  return (
    <section className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h3 className="text-sm font-semibold">{t('PICGO_CLOUD_PAGE_LIST_TITLE')}</h3>
          {usage ? <span className="text-muted-foreground text-xs tabular-nums">{usage}</span> : null}
        </div>
        <IconActionButton label={t('PICGO_CLOUD_PAGE_REFRESH')}>
          <Button
            size="icon-sm"
            variant="ghost"
            className={PAGE_ACTION_BUTTON_CLASSNAME}
            aria-label={t('PICGO_CLOUD_PAGE_REFRESH')}
            disabled={isFetching}
            onClick={() => { refetch().catch(() => {}) }}
          >
            <RefreshCwIcon className={isFetching ? 'animate-spin' : undefined} />
          </Button>
        </IconActionButton>
      </div>

      {isLoading
        ? (
          <div className="text-muted-foreground flex items-center gap-2 py-3 text-sm">
            <LoaderCircleIcon className="size-4 animate-spin" />
            {t('PICGO_CLOUD_LOADING')}
          </div>
        )
        : error && pages.length === 0
          ? (
            <div className="flex flex-wrap items-center gap-2 py-3 text-sm">
              <span className="text-muted-foreground">{resolvePicGoCloudPageErrorMessage(t, toPicGoCloudPageError(error))}</span>
              <Button size="xs" variant="link" className="h-auto px-0 text-xs" disabled={isFetching} onClick={() => { refetch().catch(() => {}) }}>
                {t('PICGO_CLOUD_RETRY')}
              </Button>
            </div>
          )
          : pages.length === 0
            ? <p className="text-muted-foreground py-3 text-sm">{t('PICGO_CLOUD_PAGE_LIST_EMPTY')}</p>
            : (
              <ScrollArea className="[&>[data-slot=scroll-area-viewport]]:max-h-96">
                <ul className="divide-y">
                  {pages.map(page => <CloudPageRow key={page.id} page={page} />)}
                </ul>
                {hasNextPage
                  ? (
                    <div className="flex justify-center py-2">
                      <Button size="sm" variant="outline" disabled={isFetchingNextPage} onClick={() => { fetchNextPage().catch(() => {}) }}>
                        {isFetchingNextPage ? <LoaderCircleIcon className="animate-spin" /> : null}
                        {t('PICGO_CLOUD_PAGE_LOAD_MORE')}
                      </Button>
                    </div>
                  )
                  : null}
              </ScrollArea>
            )}
    </section>
  )
}
