import { getNextPluginLogoUrl } from "~/universal/utils/pluginLogo"
import { pluginDefaultLogoUrl } from "./utils"

type PluginLogoProps = {
  src: string
  alt: string
  className?: string
}

/**
 * A plugin logo that tries the next logo file name (`logo.webp` → `logo.png` → …) when one fails
 * to load, then falls back to the default PicGo logo.
 */
export function PluginLogo({ src, alt, className }: PluginLogoProps) {
  return (
    <img
      // Remount on a new source so a fallback from the previous plugin does not stick.
      key={src}
      src={src.trim() || pluginDefaultLogoUrl}
      alt={alt}
      className={className}
      onError={(event) => {
        const image = event.currentTarget
        const next = getNextPluginLogoUrl(image.src)
        if (next) {
          image.src = next
          return
        }
        if (image.src !== pluginDefaultLogoUrl) {
          image.src = pluginDefaultLogoUrl
        }
      }}
    />
  )
}
