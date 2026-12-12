import { useEffect, useRef, useState, type DragEvent, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ExternalLinkIcon, FileUpIcon, GlobeIcon, HelpCircleIcon, LoaderCircleIcon } from 'lucide-react'
import pkg from 'root/package.json'
import { AnnouncementDismissalReason, AnnouncementStage } from '#/types/appState'
import { PICGO_PAGES_ANNOUNCEMENT_ID } from '#/announcements/registry'
import { IPicGoCloudPageChooseFileKind } from '#/types/cloudPage'
import { IRPCActionType } from '#/types/enum'
import { isPicGoCloudPageSourceFile } from '#/utils/cloudPage'
import { cloudPageAdapter } from '@/adapters/cloud-page'
import { FeatureCoachmark } from '@/components/common/feature-coachmark'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useAnnouncementById } from '@/hooks/use-feature-announcements'
import { useIPCOn } from '@/hooks/useIPC'
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion'
import { cn } from '@/lib/utils'
import { usePicGoCloudPageAccessQuery } from '@/queries/picgo-cloud-page'
import { announcementStoreActions, settingsStoreActions, useAppStore, useCloudStore } from '@/store'
import { cloudPageStoreActions, useCloudPageStore } from '@/store/cloud-page'
import { getFilePath } from '@/utils/common'
import {
  ANNOUNCEMENT_CARD_HIGHLIGHT_HOLD_MS,
  ANNOUNCEMENT_COACHMARK_REVEAL_DELAY_MS,
  ANNOUNCEMENT_SCROLL_FALLBACK_TIMEOUT_MS,
  ANNOUNCEMENT_SCROLL_SETTLE_DELAY_MS
} from '@/utils/consts'
import { CloudCardShell } from './cloud-card-shell'
import { CloudPageConfirmDialog } from './cloud-page-confirm-dialog'
import { CloudPageList } from './cloud-page-list'
import { CloudPageResult } from './cloud-page-result'
import { CloudPageSaveDialog } from './cloud-page-save-dialog'

const MANUAL_SCROLL_KEYS = new Set(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '])

/**
 * PicGo Pages: save a local Markdown or HTML file as a PicGo Cloud page. Shown only to accounts that can author pages.
 */
export function CloudPagesCard ({
  user,
  scrollContainerRef
}: {
  user: string
  scrollContainerRef?: RefObject<HTMLDivElement | null>
}) {
  const { data: access } = usePicGoCloudPageAccessQuery(user)

  if (!access?.pageAuthoringEnabled) return null

  return <CloudPagesCardBody user={user} scrollContainerRef={scrollContainerRef} />
}

function CloudPagesCardBody ({
  user,
  scrollContainerRef
}: {
  user: string
  scrollContainerRef?: RefObject<HTMLDivElement | null>
}) {
  const { t } = useTranslation()
  const appConfig = useAppStore.use.appConfig()
  const dialog = useCloudPageStore.use.dialog()
  const confirm = useCloudPageStore.use.confirm()
  const isConflictDialogOpen = useCloudStore.use.isConflictDialogOpen()
  const isEnableE2EConfirmOpen = useCloudStore.use.isEnableE2EConfirmOpen()
  const isRestartPromptOpen = useCloudStore.use.isRestartPromptOpen()
  const pagesAnnouncement = useAnnouncementById(PICGO_PAGES_ANNOUNCEMENT_ID)
  const prefersReducedMotion = usePrefersReducedMotion()
  const cardRef = useRef<HTMLElement | null>(null)
  const headerAnchorRef = useRef<HTMLDivElement | null>(null)
  const arrivedThisMountRef = useRef(false)
  const visitIncrementedRef = useRef(false)
  const [isDragging, setIsDragging] = useState(false)
  const [isLocalCopyUpdating, setIsLocalCopyUpdating] = useState(false)
  const [highlightMode, setHighlightMode] = useState<'off' | 'held' | 'timed'>('off')
  const [isCoachmarkPending, setIsCoachmarkPending] = useState(false)
  const [isCoachmarkOpen, setIsCoachmarkOpen] = useState(false)
  const [srAnnouncement, setSrAnnouncement] = useState('')
  const isHighlighted = highlightMode !== 'off'

  const pageLocalCopy = appConfig?.settings.picgoCloud.pageLocalCopy ?? true
  const isDialogBusy = dialog.open && (dialog.isScanning || dialog.isSaving)
  const hasOpenModal =
    dialog.open ||
    confirm.open ||
    isConflictDialogOpen ||
    isEnableE2EConfirmOpen ||
    isRestartPromptOpen
  const isLoggedInAnnouncement = pagesAnnouncement?.stageKey === AnnouncementStage.LOGGED_IN
  const hasSeenLoggedInStage = isLoggedInAnnouncement && pagesAnnouncement.hasSeenStage
  const isArrivalPending = isLoggedInAnnouncement && !pagesAnnouncement.hasSeenStage
  const arrivalShouldScroll = isArrivalPending && pagesAnnouncement.shouldScroll
  const arrivalShouldHighlight = isArrivalPending && pagesAnnouncement.showHighlight
  const arrivalShouldShowCoachmark = isArrivalPending && pagesAnnouncement.showCoachmark
  const showNewBadge = (isLoggedInAnnouncement && pagesAnnouncement.showNewBadge) || isCoachmarkOpen

  useIPCOn(IRPCActionType.PICGO_CLOUD_PAGE_UPLOAD_PROGRESS, cloudPageStoreActions.applyUploadProgress)

  async function dismissOnboarding (reason: AnnouncementDismissalReason, interacted = false) {
    setIsCoachmarkPending(false)
    setIsCoachmarkOpen(false)
    setHighlightMode('off')
    await announcementStoreActions.dismiss(PICGO_PAGES_ANNOUNCEMENT_ID, reason, {
      interacted,
      appVersion: pkg.version
    })
  }

  function handleInteractionDismiss () {
    if (!isCoachmarkOpen && !isHighlighted && !showNewBadge) return
    dismissOnboarding(AnnouncementDismissalReason.USER_INTERACTION, true)
  }

  // Track second visit after seen so `CLEAR_ON_DISMISS_OR_SECOND_VISIT` retires the `New` badge cleanly.
  // The visit that performed the arrival marks the stage seen itself, so it must not count as a second visit.
  useEffect(() => {
    if (visitIncrementedRef.current || arrivedThisMountRef.current) return
    if (!hasSeenLoggedInStage) return
    visitIncrementedRef.current = true
    announcementStoreActions.incrementVisitAfterSeen(PICGO_PAGES_ANNOUNCEMENT_ID)
  }, [hasSeenLoggedInStage])

  // First logged-in arrival: settle layout -> auto-scroll (abortable) -> mark seen + highlight + coachmark.
  // Every run fully tears itself down, so StrictMode's double invoke and re-renders simply restart it until the stage is seen.
  // The reveal that follows (coachmark delay, highlight hold) lives in the state-driven effects below, so it survives this
  // effect being cleaned up once the stage is marked seen.
  useEffect(() => {
    if (!isArrivalPending) return
    const cardEl = cardRef.current
    if (!cardEl) return

    const shouldScroll = arrivalShouldScroll
    const shouldHighlight = arrivalShouldHighlight
    const shouldShowCoachmark = arrivalShouldShowCoachmark
    const scrollContainer = scrollContainerRef?.current ?? null

    let disposed = false
    let manuallyScrolled = false
    let visibilityHandled = false
    let settleTimer: number | null = null
    let fallbackTimer: number | null = null
    let rafId: number | null = null
    let observer: IntersectionObserver | null = null

    const onManualScroll = () => {
      manuallyScrolled = true
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (MANUAL_SCROLL_KEYS.has(event.key)) {
        manuallyScrolled = true
      }
    }

    const detachScrollGuards = () => {
      if (!scrollContainer) return
      scrollContainer.removeEventListener('wheel', onManualScroll)
      scrollContainer.removeEventListener('touchstart', onManualScroll)
      scrollContainer.removeEventListener('pointerdown', onManualScroll)
      window.removeEventListener('keydown', onKeyDown)
    }

    if (scrollContainer && shouldScroll) {
      scrollContainer.addEventListener('wheel', onManualScroll, { passive: true })
      scrollContainer.addEventListener('touchstart', onManualScroll, { passive: true })
      scrollContainer.addEventListener('pointerdown', onManualScroll, { passive: true })
      window.addEventListener('keydown', onKeyDown)
    }

    const handleCardVisible = () => {
      if (disposed || visibilityHandled) return
      visibilityHandled = true
      observer?.disconnect()
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer)
        fallbackTimer = null
      }

      arrivedThisMountRef.current = true
      if (shouldHighlight) {
        setHighlightMode(shouldShowCoachmark ? 'held' : 'timed')
      }
      if (shouldShowCoachmark) {
        setIsCoachmarkPending(true)
      }
      setSrAnnouncement(t('PICGO_CLOUD_PAGE_ARRIVAL_SR_ANNOUNCEMENT'))
      announcementStoreActions.markStageSeen(
        PICGO_PAGES_ANNOUNCEMENT_ID,
        AnnouncementStage.LOGGED_IN,
        pkg.version
      )
    }

    settleTimer = window.setTimeout(() => {
      if (disposed) return
      rafId = window.requestAnimationFrame(() => {
        if (disposed) return
        detachScrollGuards()

        if (shouldScroll && !manuallyScrolled && typeof cardEl.scrollIntoView === 'function') {
          const containerHeight = scrollContainer?.clientHeight ?? window.innerHeight
          const cardHeight = cardEl.getBoundingClientRect().height
          const block: ScrollLogicalPosition =
            containerHeight > 0 && cardHeight > 0 && cardHeight <= containerHeight * 0.72
              ? 'center'
              : 'start'
          cardEl.scrollIntoView({
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
            block
          })
        }

        if (typeof IntersectionObserver === 'function') {
          observer = new IntersectionObserver(
            (entries) => {
              if (entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.5)) {
                handleCardVisible()
              }
            },
            {
              root: scrollContainer,
              threshold: [0.5]
            }
          )
          observer.observe(cardEl)
        }

        fallbackTimer = window.setTimeout(
          handleCardVisible,
          ANNOUNCEMENT_SCROLL_FALLBACK_TIMEOUT_MS
        )
      })
    }, ANNOUNCEMENT_SCROLL_SETTLE_DELAY_MS)

    return () => {
      disposed = true
      detachScrollGuards()
      observer?.disconnect()
      if (settleTimer !== null) window.clearTimeout(settleTimer)
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer)
      if (rafId !== null) window.cancelAnimationFrame(rafId)
    }
  }, [
    isArrivalPending,
    arrivalShouldScroll,
    arrivalShouldHighlight,
    arrivalShouldShowCoachmark,
    prefersReducedMotion,
    scrollContainerRef,
    t
  ])

  useEffect(() => {
    if (!isCoachmarkPending) return
    const timer = window.setTimeout(() => {
      setIsCoachmarkPending(false)
      setIsCoachmarkOpen(true)
    }, ANNOUNCEMENT_COACHMARK_REVEAL_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [isCoachmarkPending])

  useEffect(() => {
    if (highlightMode !== 'timed') return
    const timer = window.setTimeout(() => {
      setHighlightMode('off')
    }, ANNOUNCEMENT_CARD_HIGHLIGHT_HOLD_MS)
    return () => window.clearTimeout(timer)
  }, [highlightMode])

  async function openFile (filePath: string) {
    if (!isPicGoCloudPageSourceFile(filePath)) {
      toast.error(t('PICGO_CLOUD_PAGE_ERROR_UNSUPPORTED_SOURCE'))
      return
    }
    await cloudPageStoreActions.openSaveDialog(filePath)
  }

  async function handleChooseFile () {
    handleInteractionDismiss()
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
    handleInteractionDismiss()
    if (isDialogBusy) return
    const file = event.dataTransfer.files.item(0)
    if (!file) return
    const filePath = getFilePath(file)
    if (!filePath) return
    await openFile(filePath)
  }

  async function handleLocalCopyChange (checked: boolean) {
    handleInteractionDismiss()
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

  const showSpotlight = isHighlighted && !isDragging

  return (
    <>
      <CloudCardShell
        id="cloud-pages-card"
        ref={cardRef}
        data-highlighted={showSpotlight ? 'true' : undefined}
        className={cn(
          'scroll-mt-6 flex flex-col gap-5 transition-[border-color,box-shadow,background-color] duration-500',
          isDragging
            ? 'border-primary bg-primary/5'
            : showSpotlight
              ? 'border-primary/60 ring-2 ring-primary/35 shadow-[0_0_0_4px_color-mix(in_oklab,var(--primary)_10%,transparent)]'
              : ''
        )}
        onDragOver={(event) => {
          event.preventDefault()
          if (!isDragging) {
            setIsDragging(true)
            handleInteractionDismiss()
          }
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
          setIsDragging(false)
        }}
        onDrop={handleDrop}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div ref={headerAnchorRef} className="flex items-center gap-3">
            <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
              <GlobeIcon className="size-5" />
            </div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-foreground">{t('PICGO_CLOUD_PAGE_TITLE')}</h2>
              {showNewBadge
                ? (
                  <Badge variant="accent" className="text-[11px] font-semibold tracking-wide">
                    {t('FEATURE_ANNOUNCEMENT_BADGE_NEW')}
                  </Badge>
                )
                : null}
            </div>
          </div>
          <Button
            size="sm"
            variant="ghost"
            className="text-muted-foreground hover:text-primary"
            onClick={() => {
              handleInteractionDismiss()
              cloudPageAdapter.openAllPages()
            }}
          >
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
          <div className="flex min-w-0 items-center gap-1.5">
            <span id="picgo-cloud-page-local-copy" className="text-muted-foreground">{t('PICGO_CLOUD_PAGE_LOCAL_COPY_SWITCH')}</span>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={t('PICGO_CLOUD_PAGE_LOCAL_COPY_HELP')}
                  className="text-muted-foreground hover:text-foreground inline-flex size-5 shrink-0 items-center justify-center rounded-sm transition-colors"
                >
                  <HelpCircleIcon className="size-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="max-w-80 space-y-2">
                <p>{t('PICGO_CLOUD_PAGE_LOCAL_COPY_HELP')}</p>
                <ul className="space-y-1">
                  <li>{t('PICGO_CLOUD_PAGE_LOCAL_COPY_HELP_MARKDOWN')}</li>
                  <li>{t('PICGO_CLOUD_PAGE_LOCAL_COPY_HELP_HTML')}</li>
                </ul>
              </TooltipContent>
            </Tooltip>
          </div>
          <Switch
            checked={pageLocalCopy}
            disabled={isLocalCopyUpdating}
            aria-labelledby="picgo-cloud-page-local-copy"
            onCheckedChange={handleLocalCopyChange}
          />
        </div>

        <CloudPageResult />

        <Separator />

        <CloudPageList user={user} />
      </CloudCardShell>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {srAnnouncement}
      </div>

      <FeatureCoachmark
        open={isCoachmarkOpen && !hasOpenModal && !isDragging}
        anchor={headerAnchorRef}
        title={t('PICGO_CLOUD_PAGE_COACHMARK_TITLE')}
        description={t('PICGO_CLOUD_PAGE_COACHMARK_DESC')}
        onDismiss={() => {
          dismissOnboarding(AnnouncementDismissalReason.EXPLICIT_DISMISS)
        }}
      />

      <CloudPageSaveDialog />
      <CloudPageConfirmDialog />
    </>
  )
}
