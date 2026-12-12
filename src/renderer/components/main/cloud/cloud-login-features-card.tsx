import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  FileUpIcon,
  GlobeIcon,
  HardDriveUploadIcon,
  ImageIcon,
  Link2Icon,
  RefreshCwIcon,
  ShieldCheckIcon
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import pkg from 'root/package.json'
import { AnnouncementStage } from '#/types/appState'
import { PICGO_PAGES_ANNOUNCEMENT_ID } from '#/announcements/registry'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { useAnnouncementById } from '@/hooks/use-feature-announcements'
import { cn } from '@/lib/utils'
import { announcementStoreActions, useAnnouncementStore } from '@/store'

enum CloudFeatureBadgeTone {
  NEW = 'new',
  PAID = 'paid',
  FREE = 'free',
  QUOTA = 'quota'
}

interface CloudLoginFeatureItemData {
  id: string
  domId?: string
  icon: ReactNode
  title: string
  description: string
  badgeText?: string
  badgeTone?: CloudFeatureBadgeTone
  highlighted?: boolean
  playGlow?: boolean
}

function renderFeatureBadge (text: string, tone: CloudFeatureBadgeTone) {
  if (tone === CloudFeatureBadgeTone.NEW) {
    return (
      <Badge variant="accent" className="text-[11px] font-semibold tracking-wide">
        {text}
      </Badge>
    )
  }

  if (tone === CloudFeatureBadgeTone.PAID) {
    return (
      <Badge
        variant="secondary"
        className="h-5 bg-amber-50 px-2 text-[11px] text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
      >
        {text}
      </Badge>
    )
  }

  if (tone === CloudFeatureBadgeTone.QUOTA) {
    return (
      <Badge variant="outline" className="h-5 px-2 text-[11px] text-muted-foreground">
        {text}
      </Badge>
    )
  }

  return (
    <Badge variant="secondary" className="h-5 px-2 text-[11px] text-muted-foreground">
      {text}
    </Badge>
  )
}

function FeatureMarqueeCard ({
  item,
  isClone
}: {
  item: CloudLoginFeatureItemData
  isClone: boolean
}) {
  return (
    <li className="pb-3">
      <Card
        id={!isClone ? item.domId : undefined}
        size="sm"
        className={cn(
          'gap-0 border py-3 shadow-xs backdrop-blur-xs transition-colors',
          item.highlighted
            ? 'border-primary/30 bg-primary/[0.055] dark:border-primary/35 dark:bg-primary/[0.11]'
            : 'border-border/70 bg-card/95',
          !isClone && item.playGlow ? 'announcement-row-glow' : ''
        )}
      >
        <CardContent className="px-3.5 group-data-[size=sm]/card:px-3.5">
          <div className="flex items-start gap-3">
            <div className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
              {item.icon}
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <h3 className="truncate text-sm font-semibold text-foreground">
                  {item.title}
                </h3>
                {item.badgeText && item.badgeTone
                  ? renderFeatureBadge(item.badgeText, item.badgeTone)
                  : null}
              </div>
              <p className="text-xs leading-5 text-muted-foreground">
                {item.description}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </li>
  )
}

export function CloudLoginFeaturesCard () {
  const { t } = useTranslation()
  const localState = useAnnouncementStore.use.localState()
  const pagesAnnouncement = useAnnouncementById(PICGO_PAGES_ANNOUNCEMENT_ID)
  const isPagesSuperseded = Boolean(localState.announcements[PICGO_PAGES_ANNOUNCEMENT_ID]?.supersededBy)
  const isPagesAnnouncementActive =
    pagesAnnouncement?.stageKey === AnnouncementStage.LOGGED_OUT &&
    pagesAnnouncement.showNewBadge
  const showPagesNewBadge = !isPagesSuperseded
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

  const features: CloudLoginFeatureItemData[] = [
    {
      id: 'picgo-pages',
      domId: 'cloud-login-feature-pages',
      icon: <GlobeIcon className="size-4.5" />,
      title: t('PICGO_CLOUD_PAGE_LOGIN_FEATURE_TITLE'),
      description: t('PICGO_CLOUD_PAGE_LOGIN_FEATURE_DESC'),
      badgeText: showPagesNewBadge
        ? t('FEATURE_ANNOUNCEMENT_BADGE_NEW')
        : t('PICGO_CLOUD_FREE_BADGE'),
      badgeTone: showPagesNewBadge
        ? CloudFeatureBadgeTone.NEW
        : CloudFeatureBadgeTone.FREE,
      highlighted: showPagesNewBadge,
      playGlow: isPagesAnnouncementActive && playEntranceGlow
    },
    {
      id: 'official-image-host',
      icon: <ImageIcon className="size-4.5" />,
      title: t('PICGO_CLOUD_OFFICIAL_IMAGE_HOST_TITLE'),
      description: t('PICGO_CLOUD_OFFICIAL_IMAGE_HOST_DESC'),
      badgeText: t('PICGO_CLOUD_FEATURE_HOSTING_QUOTA_BADGE'),
      badgeTone: CloudFeatureBadgeTone.QUOTA
    },
    {
      id: 'config-sync',
      icon: <RefreshCwIcon className="size-4.5" />,
      title: t('PICGO_CLOUD_CONFIG_SYNC_TITLE'),
      description: t('PICGO_CLOUD_CONFIG_SYNC_CARD_DESC'),
      badgeText: t('PICGO_CLOUD_FREE_BADGE'),
      badgeTone: CloudFeatureBadgeTone.FREE
    },
    {
      id: 'e2ee',
      icon: <ShieldCheckIcon className="size-4.5" />,
      title: t('PICGO_CLOUD_FEATURE_E2EE_TITLE'),
      description: t('PICGO_CLOUD_FEATURE_E2EE_DESC'),
      badgeText: t('PICGO_CLOUD_FREE_BADGE'),
      badgeTone: CloudFeatureBadgeTone.FREE
    },
    {
      id: 'custom-domain',
      icon: <Link2Icon className="size-4.5" />,
      title: t('PICGO_CLOUD_FEATURE_CUSTOM_DOMAIN_TITLE'),
      description: t('PICGO_CLOUD_FEATURE_CUSTOM_DOMAIN_DESC'),
      badgeText: t('PICGO_CLOUD_PAID_PLAN_BADGE'),
      badgeTone: CloudFeatureBadgeTone.PAID
    },
    {
      id: 'auto-import',
      icon: <HardDriveUploadIcon className="size-4.5" />,
      title: t('PICGO_CLOUD_AUTO_IMPORT_LABEL'),
      description: t('PICGO_CLOUD_AUTO_IMPORT_DESC'),
      badgeText: t('PICGO_CLOUD_PAID_PLAN_BADGE'),
      badgeTone: CloudFeatureBadgeTone.PAID
    },
    {
      id: 'large-file',
      icon: <FileUpIcon className="size-4.5" />,
      title: t('PICGO_CLOUD_FEATURE_LARGE_FILE_TITLE'),
      description: t('PICGO_CLOUD_FEATURE_LARGE_FILE_DESC'),
      badgeText: t('PICGO_CLOUD_PAID_PLAN_BADGE'),
      badgeTone: CloudFeatureBadgeTone.PAID
    }
  ]

  return (
    <aside
      aria-label={t('PICGO_CLOUD_LOGIN_FEATURES_TITLE')}
      className="relative isolate flex min-h-0 flex-col overflow-hidden border-t border-border/50 lg:border-t-0 lg:border-s"
    >
      {/* Subtle fading dot grid inspired by NocoBase Studio's auth split layout */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(color-mix(in_oklab,var(--foreground)_12%,transparent)_1px,transparent_1px)] [background-size:16px_16px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
      />

      <header className="relative mx-auto w-full max-w-md shrink-0 space-y-2.5 px-6 pt-7 pb-4 lg:mx-0 lg:ps-8 lg:pe-6 lg:pt-8">
        <Badge variant="outline" className="gap-1.5 bg-background/80 backdrop-blur-xs">
          <span className="relative flex size-1.5" aria-hidden="true">
            <span className="absolute inset-0 animate-ping rounded-full bg-primary opacity-60 motion-reduce:animate-none" />
            <span className="relative size-1.5 rounded-full bg-primary" />
          </span>
          {t('PICGO_CLOUD_LOGIN_FEATURES_TITLE')}
        </Badge>
        <h2 className="text-lg leading-snug font-semibold tracking-tight text-foreground">
          {t('PICGO_CLOUD_LOGIN_FEATURES_HEADING')}
        </h2>
        <p className="text-xs leading-5 text-muted-foreground">
          {t('PICGO_CLOUD_LOGIN_FEATURES_SUBTITLE')}
        </p>
      </header>

      <div className="group/marquee relative h-[340px] overflow-hidden px-6 pb-6 [mask-image:linear-gradient(to_bottom,transparent,black_14%,black_86%,transparent)] motion-reduce:overflow-y-auto motion-reduce:[mask-image:none] lg:h-auto lg:min-h-0 lg:flex-1 lg:ps-8 lg:pe-6">
        {/* Two identical copies scroll upward by 50% (one copy's height) for a seamless infinite loop; pauses on hover/focus. */}
        <div className="cloud-features-marquee group-hover/marquee:[animation-play-state:paused] focus-within:[animation-play-state:paused]">
          {[0, 1].map((copy) => {
            const isClone = copy === 1
            return (
              <ul
                key={copy}
                aria-hidden={isClone ? true : undefined}
                data-marquee-copy={isClone ? 'clone' : 'primary'}
                className={cn(
                  'mx-auto w-full max-w-md lg:mx-0',
                  isClone ? 'motion-reduce:hidden' : ''
                )}
              >
                {features.map((item) => (
                  <FeatureMarqueeCard
                    key={`${copy}-${item.id}`}
                    item={item}
                    isClone={isClone}
                  />
                ))}
              </ul>
            )
          })}
        </div>
      </div>
    </aside>
  )
}
