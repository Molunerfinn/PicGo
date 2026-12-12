export const DESKTOP_HISTORY_PANEL_BREAKPOINT = 1280
export const DEFAULT_DATE_TIME_FORMAT = 'YYYY-MM-DD HH:mm:ss'
export const DEFAULT_DATE_FORMAT = 'YYYY-MM-DD'
export const PICGO_GUI_GALLERY_MASONRY_COLUMN_COUNT_KEY = 'PICGO_GUI_GALLERY_MASONRY_COLUMN_COUNT'
export const PICGO_GUI_GALLERY_VIEW_MODE_KEY = 'PICGO_GUI_GALLERY_VIEW_MODE'
export const GALLERY_MASONRY_COLUMN_COUNT_DEFAULT = 4
export const GALLERY_MASONRY_COLUMN_COUNT_MIN = 1
export const GALLERY_MASONRY_COLUMN_COUNT_MAX = 10
export const PICGO_GUI_GALLERY_ALBUM_SOURCE_KEY = 'PICGO_GUI_GALLERY_ALBUM_SOURCE'
export const CLOUD_ALBUM_PAGE_SIZE = 50
export const GALLERY_CLOUD_LOAD_MORE_THRESHOLD = 200
export const PICGO_GUI_LIFECYCLE_BANNER_DISMISSED_PHASE_KEY = 'PICGO_GUI_LIFECYCLE_BANNER_DISMISSED_PHASE'
/** 渲染端静态资源：PicGo Cloud 图片在 frozen/pending_cleanup 时使用的占位 SVG 文件名 */
export const PICGO_CLOUD_IMAGE_UNAVAILABLE_SVG_FILENAME = 'cloud-image-account-frozen-backend.svg'
/** 渲染端静态资源：图片加载失败时（非 PicGo Cloud lifecycle 原因）使用的占位 SVG 文件名 */
export const PREVIEW_UNAVAILABLE_SVG_FILENAME = 'cloud-image-unavailable.svg'
/** Package name prefix shared by every PicGo plugin on npm */
export const PICGO_PLUGIN_NAME_PREFIX = 'picgo-plugin-'
/** Longest package name the npm registry accepts */
export const NPM_PACKAGE_NAME_MAX_LENGTH = 214
/** jsDelivr npm root; plugin files live under `<this><fullName>[@<version>]/` */
export const PLUGIN_CDN_NPM_BASE_URL = 'https://cdn.jsdelivr.net/npm/'
/** Protocols a clicked link in a plugin README may open in the system browser / mail client */
export const PLUGIN_README_OPENABLE_PROTOCOLS: readonly string[] = ['http:', 'https:', 'mailto:']
/** Language codes whose UI is written right-to-left; the document `dir` follows this list. */
export const RTL_LANGUAGE_CODES: readonly string[] = ['ar', 'fa', 'he', 'ur']

// PicGo Pages: how long the page authoring access stays fresh before it is fetched again.
export const PICGO_CLOUD_PAGE_ACCESS_STALE_TIME_MS = 5 * 60 * 1000

// Feature announcements & onboarding timings
export const ANNOUNCEMENT_SCROLL_SETTLE_DELAY_MS = 120
export const ANNOUNCEMENT_SCROLL_FALLBACK_TIMEOUT_MS = 650
export const ANNOUNCEMENT_COACHMARK_REVEAL_DELAY_MS = 150
export const ANNOUNCEMENT_CARD_HIGHLIGHT_HOLD_MS = 2400
export const ANNOUNCEMENT_TOOLTIP_DELAY_MS = 500
