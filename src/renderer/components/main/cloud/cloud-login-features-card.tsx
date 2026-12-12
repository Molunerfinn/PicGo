import { useEffect, useRef, useState, type ReactNode } from 'react'
import { GlobeIcon, HardDriveUploadIcon, ImageIcon, RefreshCwIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import pkg from 'root/package.json'
import { AnnouncementStage } from '#/types/appState'
import { PICGO_PAGES_ANNOUNCEMENT_ID } from '#/announcements/registry'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { useAnnouncementById } from '@/hooks/use-feature-announcements'
import { cn } from '@/lib/utils'
import { announcementStoreActions } from '@/store'
import { CloudCardShell } from './cloud-card-shell'

function LoginFeatureItem ({
  icon,
  title,
  description,
  badge
}: {
  icon: ReactNode
  title: string
  description: string
  badge?: ReactNode
}) {
  return (
    <div className="flex items-start gap-4">
      <div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
        {icon}
      </div>

      <div className="min-w-0 space-y-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <h3 className="truncate text-base font-semibold text-foreground">
            {title}
          </h3>
          {badge ?? null}
        </div>
        <p className="text-sm leading-6 text-muted-foreground">
          {description}
        </p>
      </div>
    </div>
  )
}

export function CloudLoginFeaturesCard () {
  const { t } = useTranslation()
  const pagesAnnouncement = useAnnouncementById(PICGO_PAGES_ANNOUNCEMENT_ID)
  const isPagesAnnouncementActive =
    pagesAnnouncement?.stageKey === AnnouncementStage.LOGGED_OUT &&
    pagesAnnouncement.showNewBadge
  const markedSeenRef = useRef(false)
  const [playEntranceGlow, setPlayEntranceGlow] = useState(false)

  useEffect(() => {
    if (markedSeenRef.current) return
    if (
      pagesAnnouncement?.stageKey !== AnnouncementStage.LOGGED_OUT ||
      pagesAnnouncement.hasSeenStage
    ) {
      return
    }

    markedSeenRef.current = true
    const shouldPlayGlow = pagesAnnouncement.showHighlight

    async function persistLoggedOutSeen () {
      await announcementStoreActions.markStageSeen(
        PICGO_PAGES_ANNOUNCEMENT_ID,
        AnnouncementStage.LOGGED_OUT,
        pkg.version
      )
      if (shouldPlayGlow) {
        setPlayEntranceGlow(true)
      }
    }
    persistLoggedOutSeen()
  }, [pagesAnnouncement])

  const pagesFeatureItem = (
    <LoginFeatureItem
      icon={<GlobeIcon className="size-5" />}
      title={t('PICGO_CLOUD_PAGE_LOGIN_FEATURE_TITLE')}
      description={t('PICGO_CLOUD_PAGE_LOGIN_FEATURE_DESC')}
      badge={isPagesAnnouncementActive
        ? (
          <Badge variant="accent" className="text-[11px] font-semibold tracking-wide">
            {t('FEATURE_ANNOUNCEMENT_BADGE_NEW')}
          </Badge>
        )
        : undefined}
    />
  )

  return (
    <CloudCardShell className="flex h-full flex-col gap-4 px-5 py-5">
      <div>
        <h2 className="text-lg font-semibold text-foreground">
          {t('PICGO_CLOUD_LOGIN_FEATURES_TITLE')}
        </h2>
      </div>

      <Separator />

      <div className="space-y-4">
        {isPagesAnnouncementActive
          ? (
            <Card
              id="cloud-login-feature-pages"
              size="sm"
              className={cn(
                '-mx-1 gap-0 border border-primary/25 bg-primary/[0.045] px-3 py-3 shadow-none dark:border-primary/30 dark:bg-primary/[0.08]',
                playEntranceGlow ? 'announcement-row-glow' : ''
              )}
            >
              <CardContent className="px-0">
                {pagesFeatureItem}
              </CardContent>
            </Card>
          )
          : (
            <div id="cloud-login-feature-pages">
              {pagesFeatureItem}
            </div>
          )}

        <Separator />

        <LoginFeatureItem
          icon={<ImageIcon className="size-5" />}
          title={t('PICGO_CLOUD_OFFICIAL_IMAGE_HOST_TITLE')}
          description={t('PICGO_CLOUD_OFFICIAL_IMAGE_HOST_DESC')}
        />

        <Separator />

        <LoginFeatureItem
          icon={<RefreshCwIcon className="size-5" />}
          title={t('PICGO_CLOUD_CONFIG_SYNC_TITLE')}
          description={t('PICGO_CLOUD_CONFIG_SYNC_CARD_DESC')}
        />

        <Separator />

        <LoginFeatureItem
          icon={<HardDriveUploadIcon className="size-5" />}
          title={t('PICGO_CLOUD_AUTO_IMPORT_LABEL')}
          description={t('PICGO_CLOUD_AUTO_IMPORT_DESC')}
          badge={(
            <Badge
              variant="secondary"
              className="h-5 bg-amber-50 px-2 text-[11px] text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
            >
              {t('PICGO_CLOUD_PAID_PLAN_BADGE')}
            </Badge>
          )}
        />
      </div>
    </CloudCardShell>
  )
}
