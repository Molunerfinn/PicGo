import { useState, type MouseEvent } from 'react'
import { useDebounce } from 'ahooks'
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
  PICGO_CLOUD_PAGE_LIST_LIMIT,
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
import { SearchInput } from '@/components/common/search-input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious
} from '@/components/ui/pagination'
import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'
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
import { canPublishPage, getVisiblePageNumbers } from './cloud-page-utils'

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

/** The account's pages, read from PicGo Cloud one numbered page at a time. */
export function CloudPageList ({ user }: { user: string }) {
  const { t } = useTranslation()
  const [searchInput, setSearchInput] = useState('')
  const search = useDebounce(searchInput.trim(), { wait: 300 })
  // The page number belongs to one search; a new search starts again from page 1.
  const [pageState, setPageState] = useState({ search: '', page: 1 })
  const requestedPage = pageState.search === search ? pageState.page : 1
  const { data, error, isLoading, isFetching, refetch } = usePicGoCloudPageListQuery(user, requestedPage, search)
  const pages = data?.items ?? []
  const usage = data
    ? data.pageLimit === null
      ? data.total.toLocaleString()
      : `${data.total.toLocaleString()} / ${data.pageLimit.toLocaleString()}`
    : null
  // `null` when an older PicGo Cloud did not count search matches: the pager then only steps back and forward.
  const totalPages = typeof data?.matchedTotal === 'number' && Number.isFinite(data.matchedTotal)
    ? Math.max(1, Math.ceil(data.matchedTotal / PICGO_CLOUD_PAGE_LIST_LIMIT))
    : null
  // Deleting or withdrawing elsewhere can shrink the list below the page being viewed.
  const currentPage = totalPages === null ? requestedPage : Math.min(requestedPage, totalPages)
  if (currentPage !== requestedPage && !isFetching) setPageState({ search, page: currentPage })
  const canGoNext = totalPages === null ? Boolean(data?.hasMore) : currentPage < totalPages
  const showPager = totalPages === null ? currentPage > 1 || canGoNext : totalPages > 1
  const showSearch = searchInput !== '' || (data?.total ?? 0) > 0

  function goToPage (event: MouseEvent<HTMLAnchorElement>, page: number) {
    event.preventDefault()
    if (page < 1 || page === currentPage || (totalPages !== null && page > totalPages) || (totalPages === null && page > currentPage && !canGoNext)) return
    setPageState({ search, page })
  }

  return (
    <section className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h3 className="text-sm font-semibold">{t('PICGO_CLOUD_PAGE_LIST_TITLE')}</h3>
          {usage ? <span className="text-muted-foreground text-xs tabular-nums">{usage}</span> : null}
        </div>
        <div className="flex min-w-0 items-center gap-1">
          {showSearch
            ? (
              <SearchInput
                value={searchInput}
                onValueChange={setSearchInput}
                placeholder={t('PICGO_CLOUD_PAGE_SEARCH_PLACEHOLDER')}
                ariaLabel={t('PICGO_CLOUD_PAGE_SEARCH_PLACEHOLDER')}
                clearLabel={t('PICGO_CLOUD_PAGE_SEARCH_CLEAR')}
                className="h-8 w-56"
              />
            )
            : null}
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
            ? <p className="text-muted-foreground py-3 text-sm">{search ? t('PICGO_CLOUD_PAGE_SEARCH_EMPTY') : t('PICGO_CLOUD_PAGE_LIST_EMPTY')}</p>
            : (
              <ScrollArea className="[&>[data-slot=scroll-area-viewport]]:max-h-96">
                <ul className={cn('divide-y transition-opacity', isFetching && 'opacity-60')}>
                  {pages.map(page => <CloudPageRow key={page.id} page={page} />)}
                </ul>
              </ScrollArea>
            )}

      {showPager
        ? (
          <Pagination className="pt-2">
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious
                  href="#"
                  text={t('PICGO_CLOUD_PAGE_PREVIOUS')}
                  aria-label={t('PICGO_CLOUD_PAGE_PREVIOUS')}
                  aria-disabled={currentPage <= 1}
                  className={cn(currentPage <= 1 && 'pointer-events-none opacity-50')}
                  onClick={(event) => goToPage(event, currentPage - 1)}
                />
              </PaginationItem>
              {(totalPages === null ? [currentPage] : getVisiblePageNumbers(currentPage, totalPages)).map((page, index) => (
                <PaginationItem key={page === 'ellipsis' ? `ellipsis-${index}` : page}>
                  {page === 'ellipsis'
                    ? <PaginationEllipsis />
                    : (
                      <PaginationLink href="#" isActive={page === currentPage} onClick={(event) => goToPage(event, page)}>
                        {page}
                      </PaginationLink>
                    )}
                </PaginationItem>
              ))}
              <PaginationItem>
                <PaginationNext
                  href="#"
                  text={t('PICGO_CLOUD_PAGE_NEXT')}
                  aria-label={t('PICGO_CLOUD_PAGE_NEXT')}
                  aria-disabled={!canGoNext}
                  className={cn(!canGoNext && 'pointer-events-none opacity-50')}
                  onClick={(event) => goToPage(event, currentPage + 1)}
                />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        )
        : null}
    </section>
  )
}
