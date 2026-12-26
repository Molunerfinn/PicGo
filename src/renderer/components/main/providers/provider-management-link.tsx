import { ExternalLinkIcon } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { openURL } from "@/utils/dataSender"

interface ProviderManagementLinkProps {
  url: string | undefined
  providerName: string
  disabled?: boolean
  className?: string
}

/**
 * Icon button next to a provider title that opens the provider's browser
 * management page. Renders nothing when the provider has no known
 * management page. Clicks are stopped so embedding it inside a selectable
 * row (switcher menu item, sidebar button) does not trigger that row.
 */
export function ProviderManagementLink({
  url,
  providerName,
  disabled,
  className,
}: ProviderManagementLinkProps) {
  const { t } = useTranslation()

  if (!url) return null

  const label = t("PROVIDER_OPEN_MANAGEMENT_PAGE", { providerName })

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      className={cn("shrink-0 text-muted-foreground hover:text-primary", className)}
      disabled={disabled}
      title={label}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation()
        event.preventDefault()
        openURL(url)
      }}
      onPointerDown={(event) => {
        event.stopPropagation()
      }}
    >
      <ExternalLinkIcon className="size-3.5" />
    </Button>
  )
}
