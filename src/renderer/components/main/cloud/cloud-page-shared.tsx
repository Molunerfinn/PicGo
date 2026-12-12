import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CircleAlertIcon, TriangleAlertIcon } from 'lucide-react'
import {
  IPicGoCloudPageStatus,
  type IPicGoCloudPageInfo,
  type IPicGoCloudPageWarning
} from '#/types/cloudPage'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

export function CloudPageStatusBadges ({
  page,
  localChanged = null,
  draftChanged = false
}: {
  page: IPicGoCloudPageInfo
  localChanged?: boolean | null
  draftChanged?: boolean
}) {
  const { t } = useTranslation()

  const status = (() => {
    switch (page.status) {
      case IPicGoCloudPageStatus.ONLINE:
        return { label: t('PICGO_CLOUD_PAGE_STATUS_ONLINE'), className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' }
      case IPicGoCloudPageStatus.OFFLINE:
        return { label: t('PICGO_CLOUD_PAGE_STATUS_OFFLINE'), className: 'bg-muted text-muted-foreground' }
      case IPicGoCloudPageStatus.TAKEN_DOWN:
        return { label: t('PICGO_CLOUD_PAGE_STATUS_TAKEN_DOWN'), className: 'bg-destructive/10 text-destructive' }
      default:
        return { label: t('PICGO_CLOUD_PAGE_STATUS_DRAFT'), className: 'bg-secondary text-secondary-foreground' }
    }
  })()

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Badge className={status.className}>{status.label}</Badge>
      {page.online && page.hasUnpublishedChanges
        ? <Badge variant="outline">{t('PICGO_CLOUD_PAGE_STATUS_UNPUBLISHED_CHANGES')}</Badge>
        : null}
      {localChanged === true
        ? <Badge variant="outline">{t('PICGO_CLOUD_PAGE_STATUS_LOCAL_CHANGES')}</Badge>
        : null}
      {draftChanged
        ? <Badge variant="outline">{t('PICGO_CLOUD_PAGE_STATUS_EDITED_IN_CLOUD')}</Badge>
        : null}
    </span>
  )
}

export function CloudPageWarningList ({ warnings, className }: { warnings: IPicGoCloudPageWarning[], className?: string }) {
  const { t } = useTranslation()
  if (warnings.length === 0) return null

  return (
    <div className={cn('space-y-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm', className)}>
      <div className="flex items-center gap-2 font-medium text-amber-700 dark:text-amber-400">
        <TriangleAlertIcon className="size-4 shrink-0" />
        {t('PICGO_CLOUD_PAGE_WARNINGS', { n: warnings.length })}
      </div>
      <ul className="space-y-1.5">
        {warnings.map((warning, index) => (
          <li key={`${warning.code}-${warning.file ?? ''}-${warning.line ?? 0}-${index}`} className="min-w-0">
            <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-xs">
              <code>{warning.code}</code>
              {warning.file
                ? <span className="break-all">{warning.line ? `${warning.file}:${warning.line}` : warning.file}</span>
                : null}
            </div>
            <div className="break-words">{warning.message}</div>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function CloudPageErrorAlert ({ message, children }: { message: string, children?: ReactNode }) {
  return (
    <div role="alert" className="border-destructive/30 bg-destructive/5 text-destructive flex items-start gap-3 rounded-lg border px-4 py-3 text-sm">
      <CircleAlertIcon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="break-words">{message}</div>
        {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
      </div>
    </div>
  )
}

export function IconActionButton ({
  label,
  children
}: {
  label: string
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {children}
      </TooltipTrigger>
      <TooltipContent>
        <p>{label}</p>
      </TooltipContent>
    </Tooltip>
  )
}
