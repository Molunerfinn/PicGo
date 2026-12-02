import { DownloadIcon, LoaderCircleIcon } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { pluginStoreActions, useAppStore, usePluginStore } from "@/store"
import { resolveTryInstallPluginName } from "./utils"

interface PluginTryInstallButtonProps {
  /** Called with the package name after the install succeeded and the search was cleared. */
  onInstalled?: (fullName: string) => void
  className?: string
}

/**
 * Lets users install the plugin a search most likely refers to when npm search returns nothing, because npm's search index can lag behind newly published packages. Renders nothing unless the current, non-empty query has finished searching with no results.
 */
export function PluginTryInstallButton({ onInstalled, className }: PluginTryInstallButtonProps) {
  const { t } = useTranslation()
  const searchValue = usePluginStore.use.searchValue()
  const lastSearchedQuery = usePluginStore.use.lastSearchedQuery()
  const searchResults = usePluginStore.use.searchResults()
  const isSearching = usePluginStore.use.isSearching()
  const isMutatingByPlugin = usePluginStore.use.isMutatingByPlugin()
  const pluginsInstalled = useAppStore.use.pluginsInstalled()

  const normalizedQuery = searchValue.trim()
  const packageName = resolveTryInstallPluginName(normalizedQuery)
  // Results only belong to the current query once its debounced search has finished.
  const hasEmptySearchResult =
    !isSearching && lastSearchedQuery === normalizedQuery && searchResults.length === 0
  const isInstalled = pluginsInstalled.some((plugin) => plugin.fullName === packageName)

  if (!packageName || !hasEmptySearchResult || isInstalled) {
    return null
  }

  const isInstalling = Boolean(isMutatingByPlugin[packageName])

  const handleInstall = async () => {
    try {
      await pluginStoreActions.installPlugin(packageName)
    } catch (error) {
      // The main process already shows the install failure notification.
      console.error(
        `[plugins] try install failed: ${error instanceof Error ? error.message : t("PLUGIN_INSTALL_FAILED")}`
      )
      return
    }

    // Go back to the installed list, which now contains the new plugin.
    pluginStoreActions.setSearchValue("")
    onInstalled?.(packageName)
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isInstalling}
          className={cn("h-auto max-w-full whitespace-normal break-words py-1.5", className)}
          onClick={handleInstall}
        >
          {isInstalling ? (
            <LoaderCircleIcon className="size-4 animate-spin" />
          ) : (
            <DownloadIcon className="size-4" />
          )}
          <span>{t("PLUGIN_TRY_INSTALL", { name: packageName })}</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{t("PLUGIN_TRY_INSTALL_TIP", { name: packageName })}</TooltipContent>
    </Tooltip>
  )
}
