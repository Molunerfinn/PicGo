import { ChevronDownIcon, DatabaseIcon } from "lucide-react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { providerStoreActions } from "@/store"
import { ProviderManagementLink } from "../providers/provider-management-link"

export interface UploaderSwitcherConfigItem {
  id: string
  name: string
}

export interface UploaderSwitcherProviderItem {
  id: string
  name: string
  configs: UploaderSwitcherConfigItem[]
  managementUrl?: string
}

export interface UploaderSwitcherValue {
  providerId: string
  providerName: string
  configId: string
  configName: string
  managementUrl?: string
}

interface UploaderSwitcherProps {
  current: UploaderSwitcherValue
  providers: UploaderSwitcherProviderItem[]
  disabled?: boolean
}

export function UploaderSwitcher({
  current,
  providers,
  disabled,
}: UploaderSwitcherProps) {
  const { t } = useTranslation()

  const handleSelect = async (providerId: string, configId?: string) => {
    try {
      await providerStoreActions.selectDashboardProviderConfig(
        providerId,
        configId
      )
    } catch (error) {
      const message =
        error instanceof Error && error.message.trim().length > 0
          ? error.message
          : t("OPERATION_FAILED")

      toast.error(message)
    }
  }

  return (
    <div className="flex items-center gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            className="group h-10 cursor-pointer bg-card/80 px-4 backdrop-blur transition-all hover:border-primary/30"
            disabled={disabled}
          >
            {/* 刻意不加 animate-pulse：2s infinite 会让主窗口空闲时也持续产出合成帧，把周围几层 backdrop-blur 一起钉在满帧率上重算，GPU 进程无法进入空闲。静态圆点表意相同。 */}
            <span className="size-2 rounded-full bg-green-500" />
            <span className="text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
              {current.providerName}
              <span className="mx-1 font-normal text-muted-foreground">/</span>
              {current.configName}
            </span>
            <ChevronDownIcon className="size-3.5 text-muted-foreground transition-colors group-hover:text-primary" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" className="w-64 rounded-xl">
          <DropdownMenuLabel className="uppercase tracking-wider">
            {t("UPLOADER_SWITCHER_SELECT_PROVIDER")}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {providers.map((provider) =>
            provider.configs.length <= 1 ? (
              <DropdownMenuItem
                key={provider.id}
                className="rounded-md"
                onSelect={async () => {
                  await handleSelect(
                    provider.id,
                    provider.configs[0]?.id
                  )
                }}
              >
                <DatabaseIcon className="text-muted-foreground" />
                <span className="flex-1">{provider.name}</span>
                <ProviderManagementLink url={provider.managementUrl} providerName={provider.name} />
              </DropdownMenuItem>
            ) : (
              <DropdownMenuSub key={provider.id}>
                <DropdownMenuSubTrigger className="rounded-md">
                  <DatabaseIcon className="text-muted-foreground" />
                  <span className="flex-1">{provider.name}</span>
                  <ProviderManagementLink url={provider.managementUrl} providerName={provider.name} />
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="min-w-40">
                  <DropdownMenuLabel>{t("UPLOADER_SWITCHER_CONFIG")}</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {provider.configs.map((config) => (
                    <DropdownMenuItem
                      key={`${provider.id}:${config.id}`}
                      onSelect={async () => {
                        await handleSelect(provider.id, config.id)
                      }}
                    >
                      {config.name}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            )
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <ProviderManagementLink
        url={current.managementUrl}
        providerName={current.providerName}
        disabled={disabled}
        className="h-10 w-10 rounded-full border border-input bg-card/80 backdrop-blur hover:bg-accent"
      />
    </div>
  )
}
