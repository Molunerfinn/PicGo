import * as React from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { ANNOUNCEMENT_TOOLTIP_DELAY_MS } from "@/utils/consts"

export function SidebarNavButton({
  icon,
  label,
  active,
  badge,
  trailing,
  showDot,
  dotSrLabel,
  tooltipBadge,
  tooltipDescription,
  onClick,
  collapsed,
}: {
  icon: React.ReactNode
  label: string
  active?: boolean
  badge?: string
  /** 右侧附加元素（如皇冠图标），collapsed 时不渲染。badge 优先级高于 trailing。 */
  trailing?: React.ReactNode
  /** 未读新功能红点，展开时紧跟标签后，折叠时位于图标右上角，与 trailing 互不冲突。 */
  showDot?: boolean
  dotSrLabel?: string
  tooltipBadge?: string
  tooltipDescription?: string
  onClick?: () => void
  collapsed?: boolean
}) {
  const isActive = active === true
  const hasDot = showDot === true

  const button = (
    <Button
      variant="ghost"
      className={cn(
        "group/sidebar-item h-10 w-full rounded-md transition-all duration-300 cursor-pointer justify-start",
        "focus-visible:ring-0 focus-visible:border-transparent",
        "focus-visible:bg-(--app-sidebar-item-hover-bg)",
        isActive
          ? "bg-(--app-sidebar-item-active-bg) text-(--app-sidebar-item-active-color) hover:bg-(--app-sidebar-item-active-bg) hover:text-(--app-sidebar-item-active-color)"
          : "text-muted-foreground hover:bg-(--app-sidebar-item-hover-bg) hover:text-(--app-sidebar-item-active-color)",
        collapsed ? "px-0 ps-3" : "px-3"
      )}
      onClick={onClick}
      aria-current={isActive ? "page" : undefined}
      data-active={isActive ? "true" : "false"}
    >
      <span
        className={cn(
          "relative flex items-center justify-center transition-all duration-300",
          collapsed ? "me-0" : "me-3"
        )}
      >
        {icon}
        {collapsed && hasDot ? (
          <span
            aria-hidden="true"
            data-slot="announcement-dot"
            className="pointer-events-none absolute -top-0.5 -end-0.5 inline-flex items-center justify-center"
          >
            <span className="announcement-dot-ripple pointer-events-none absolute inset-0 rounded-full bg-(--app-announcement-dot)/60" />
            <Badge variant="dot" className="announcement-dot-enter ring-2 ring-sidebar" />
          </span>
        ) : null}
      </span>
      <span
        className={cn(
          "flex min-w-0 items-center text-start transition-all duration-300 ease-in-out whitespace-nowrap overflow-hidden",
          collapsed ? "w-0 opacity-0" : "flex-1 w-auto opacity-100",
          isActive ? "font-semibold" : "font-medium"
        )}
      >
        <span className="truncate">{label}</span>
        {!collapsed && hasDot ? (
          <span
            aria-hidden="true"
            data-slot="announcement-dot"
            className="relative ms-1.5 inline-flex shrink-0 items-center justify-center"
          >
            <span className="announcement-dot-ripple pointer-events-none absolute inset-0 rounded-full bg-(--app-announcement-dot)/60" />
            <Badge variant="dot" className="announcement-dot-enter" />
          </span>
        ) : null}
        {hasDot && dotSrLabel ? (
          <span className="sr-only">, {dotSrLabel}</span>
        ) : null}
      </span>
      {!collapsed && badge ? (
        <Badge
          variant="secondary"
          className={cn(
            "h-5 rounded-full px-2 text-[10px] font-semibold",
            isActive
              ? "bg-(--app-sidebar-item-active-bg) text-(--app-sidebar-item-active-color)"
              : "bg-muted text-muted-foreground"
          )}
        >
          {badge}
        </Badge>
      ) : null}
      {!collapsed && !badge && trailing ? (
        <span className="ms-auto inline-flex shrink-0 items-center">{trailing}</span>
      ) : null}
    </Button>
  )

  if (!collapsed) {
    if (!hasDot || !tooltipDescription) {
      return button
    }

    return (
      <Tooltip delayDuration={ANNOUNCEMENT_TOOLTIP_DELAY_MS}>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent side="inline-end" align="center" sideOffset={8}>
          {tooltipDescription}
        </TooltipContent>
      </Tooltip>
    )
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent
        side="inline-end"
        align="center"
        sideOffset={8}
        className={hasDot && tooltipDescription ? "flex flex-col gap-1 py-2" : undefined}
      >
        <div className="flex items-center gap-1.5">
          <span>{label}</span>
          {hasDot && tooltipBadge ? (
            <Badge
              variant="accent"
              className="h-4 border-primary/40 bg-primary/25 px-1.5 text-[10px] font-semibold text-background"
            >
              {tooltipBadge}
            </Badge>
          ) : null}
        </div>
        {hasDot && tooltipDescription ? (
          <span className="text-[11px] opacity-80">{tooltipDescription}</span>
        ) : null}
      </TooltipContent>
    </Tooltip>
  )
}
