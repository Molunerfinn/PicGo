import type { RefObject } from 'react'
import { SparklesIcon, XIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle
} from '@/components/ui/popover'
import { usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion'
import { cn } from '@/lib/utils'

interface FeatureCoachmarkProps {
  open: boolean
  anchor: RefObject<HTMLElement | null>
  title: string
  description: string
  side?: 'top' | 'bottom' | 'left' | 'right'
  align?: 'start' | 'center' | 'end'
  onDismiss: () => void
}

/**
 * Non-modal onboarding coachmark built strictly on PicGo's shadcn `Popover` (`base-vega` / Base UI).
 * Never traps focus or blocks interaction outside the popover.
 */
export function FeatureCoachmark ({
  open,
  anchor,
  title,
  description,
  side = 'top',
  align = 'start',
  onDismiss
}: FeatureCoachmarkProps) {
  const { t } = useTranslation()
  const prefersReducedMotion = usePrefersReducedMotion()

  return (
    <Popover
      open={open}
      modal={false}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onDismiss()
      }}
    >
      <PopoverContent
        anchor={anchor}
        side={side}
        align={align}
        sideOffset={12}
        showArrow
        initialFocus={false}
        className={cn(
          'w-80 max-w-[calc(100vw-2rem)] gap-3 rounded-xl border border-primary/25 p-4 shadow-lg ring-primary/10',
          prefersReducedMotion
            ? 'duration-100 data-open:zoom-in-100 data-closed:zoom-out-100 data-[side=top]:slide-in-from-bottom-0 data-[side=bottom]:slide-in-from-top-0'
            : 'duration-200'
        )}
      >
        <PopoverHeader className="gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <SparklesIcon className="size-4 shrink-0 text-primary" aria-hidden="true" />
              <PopoverTitle className="truncate text-sm font-semibold text-foreground">
                {title}
              </PopoverTitle>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={t('FEATURE_ANNOUNCEMENT_DISMISS')}
              onClick={onDismiss}
              className="text-muted-foreground hover:text-foreground shrink-0"
            >
              <XIcon />
            </Button>
          </div>
          <PopoverDescription className="text-xs leading-5">
            {description}
          </PopoverDescription>
        </PopoverHeader>

        <div className="flex items-center justify-end gap-2 pt-0.5">
          <Button type="button" variant="default" size="sm" onClick={onDismiss}>
            {t('FEATURE_ANNOUNCEMENT_GOT_IT')}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
