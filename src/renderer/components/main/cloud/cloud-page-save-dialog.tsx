import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  CheckIcon,
  FolderOpenIcon,
  LoaderCircleIcon,
  RecycleIcon,
  XIcon
} from 'lucide-react'
import {
  IPicGoCloudPageChooseFileKind,
  IPicGoCloudPageErrorCode,
  IPicGoCloudPageFileKind,
  IPicGoCloudPageFileStatus,
  IPicGoCloudPageUploadStage,
  type IPicGoCloudPageInlineFile,
  type IPicGoCloudPageLocalFile
} from '#/types/cloudPage'
import { cloudPageAdapter } from '@/adapters/cloud-page'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useAppStore } from '@/store'
import { cloudPageStoreActions, useCloudPageStore } from '@/store/cloud-page'
import {
  canReplaceCloudDraft,
  canSaveAsNewPage,
  resolvePicGoCloudPageErrorMessage
} from '@/utils/cloud-page-error'
import { formatBytes } from '@/utils/format'
import { CloudPageErrorAlert, CloudPageWarningList } from './cloud-page-shared'
import { getFileName } from './cloud-page-utils'
import { notifyPageSaved } from './cloud-page-toasts'

function FieldRow ({ label, htmlFor, children }: { label: string, htmlFor?: string, children: ReactNode }) {
  return (
    <div className="grid gap-2 sm:grid-cols-[96px_minmax(0,1fr)] sm:items-center">
      <Label htmlFor={htmlFor} className="text-sm font-medium">{label}</Label>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

function FileStateBadge ({ file, stage }: { file: IPicGoCloudPageLocalFile, stage: IPicGoCloudPageUploadStage | undefined }) {
  const { t } = useTranslation()

  if (stage === IPicGoCloudPageUploadStage.UPLOADING) {
    return <LoaderCircleIcon aria-label={t('PICGO_CLOUD_PAGE_FILE_UPLOADING')} className="text-muted-foreground size-4 animate-spin" />
  }
  if (stage === IPicGoCloudPageUploadStage.UPLOADED) {
    return <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"><CheckIcon />{t('PICGO_CLOUD_PAGE_FILE_UPLOADED')}</Badge>
  }
  if (stage === IPicGoCloudPageUploadStage.CACHED) {
    return <Badge variant="secondary"><RecycleIcon />{t('PICGO_CLOUD_PAGE_FILE_CACHED')}</Badge>
  }
  if (stage === IPicGoCloudPageUploadStage.FAILED) {
    return <Badge variant="destructive"><XIcon />{t('PICGO_CLOUD_PAGE_FILE_FAILED')}</Badge>
  }
  if (file.status === IPicGoCloudPageFileStatus.MISSING) {
    return <Badge variant="destructive">{t('PICGO_CLOUD_PAGE_FILE_MISSING')}</Badge>
  }
  if (file.status === IPicGoCloudPageFileStatus.UNSUPPORTED) {
    return <Badge variant="outline">{t('PICGO_CLOUD_PAGE_FILE_UNSUPPORTED')}</Badge>
  }
  if (file.cachedUrl) {
    return <Badge variant="secondary">{t('PICGO_CLOUD_PAGE_FILE_CACHED')}</Badge>
  }
  return <Badge variant="outline">{t('PICGO_CLOUD_PAGE_FILE_WILL_UPLOAD')}</Badge>
}

function useFileKindLabel () {
  const { t } = useTranslation()
  return (kind: IPicGoCloudPageFileKind) => {
    switch (kind) {
      case IPicGoCloudPageFileKind.IMAGE:
        return t('PICGO_CLOUD_PAGE_KIND_IMAGE')
      case IPicGoCloudPageFileKind.VIDEO:
        return t('PICGO_CLOUD_PAGE_KIND_VIDEO')
      case IPicGoCloudPageFileKind.AUDIO:
        return t('PICGO_CLOUD_PAGE_KIND_AUDIO')
      default:
        return t('PICGO_CLOUD_PAGE_KIND_OTHER')
    }
  }
}

function InlineGroup ({ label, files }: { label: string, files: IPicGoCloudPageInlineFile[] }) {
  if (files.length === 0) return null
  return (
    <div className="space-y-1">
      <div className="text-muted-foreground text-xs font-medium">{label}</div>
      <ul className="space-y-0.5">
        {files.map(file => (
          <li key={file.displayPath} className="flex items-center justify-between gap-3 text-sm">
            <span className="min-w-0 truncate" title={file.displayPath}>{file.displayPath}</span>
            <span className="text-muted-foreground shrink-0 text-xs">{formatBytes(file.size)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function CloudPageSaveDialog () {
  const { t } = useTranslation()
  const dialog = useCloudPageStore.use.dialog()
  const picBeds = useAppStore.use.picBeds()
  const getKindLabel = useFileKindLabel()
  const { scan, isSaving, isScanning } = dialog

  const uploaderName = scan
    ? [picBeds.find(item => item.type === scan.uploader.type)?.name ?? scan.uploader.type, scan.uploader.configName]
      .filter(Boolean)
      .join(' · ')
    : ''
  const readyFiles = scan?.files.filter(file => file.status === IPicGoCloudPageFileStatus.READY) ?? []
  const approvedCount = readyFiles.filter(file => dialog.approvedFiles.includes(file.path)).length
  const inline = scan?.inline ?? null
  const inlineCount = inline
    ? inline.stylesheets.length + inline.scripts.length + inline.modules.length + inline.fonts.length + inline.dataFiles.length
    : 0
  const progress = dialog.currentProgress
  const error = dialog.saveError ?? dialog.scanError

  async function handleSave () {
    const result = await cloudPageStoreActions.submitSaveDialog()
    if (result) notifyPageSaved(t, result)
  }

  async function handleRecover (patch: { newPage?: boolean, replaceCloudDraft?: boolean }) {
    if (patch.newPage !== undefined) cloudPageStoreActions.setDialogNewPage(patch.newPage)
    if (patch.replaceCloudDraft !== undefined) cloudPageStoreActions.setDialogReplaceCloudDraft(patch.replaceCloudDraft)
    await handleSave()
  }

  async function handleChooseCover () {
    const result = await cloudPageAdapter.chooseFile(IPicGoCloudPageChooseFileKind.COVER)
    if (!result.success) {
      toast.error(result.error)
      return
    }
    if (!result.data) return
    cloudPageStoreActions.setDialogCover(result.data)
    await cloudPageStoreActions.scanDialogFile()
  }

  return (
    <Dialog
      open={dialog.open}
      onOpenChange={(open) => {
        if (!open) cloudPageStoreActions.closeSaveDialog()
      }}
    >
      <DialogContent
        showCloseButton={!isSaving}
        className="flex max-h-[calc(100vh-4rem)] w-[min(90vw,48rem)] max-w-[calc(100vw-2rem)] flex-col gap-0 p-0 sm:max-w-[min(90vw,48rem)]"
      >
        <DialogHeader className="border-b px-6 pt-6 pb-4">
          <DialogTitle>{t('PICGO_CLOUD_PAGE_SAVE_TITLE', { name: getFileName(dialog.path) })}</DialogTitle>
          <DialogDescription className="break-all">{dialog.path}</DialogDescription>
          {dialog.boundPage && !dialog.newPage
            ? <p className="text-sm">{t('PICGO_CLOUD_PAGE_LINKED_TO', { title: dialog.boundPage.title })}</p>
            : null}
        </DialogHeader>

        {/* The dialog only has a max height, so the viewport's `h-full` can't resolve; a flex column lets it shrink to the space left and scroll. */}
        <ScrollArea className="flex min-h-0 flex-1 flex-col">
          <div className="space-y-5 px-6 py-5">
            <div className="space-y-3">
              <FieldRow label={t('PICGO_CLOUD_PAGE_FIELD_TITLE')} htmlFor="picgo-cloud-page-title">
                <Input
                  id="picgo-cloud-page-title"
                  value={dialog.title}
                  placeholder={scan?.suggestedTitle ?? ''}
                  disabled={isSaving}
                  onChange={(event) => cloudPageStoreActions.setDialogTitle(event.target.value)}
                />
              </FieldRow>
              <FieldRow label={t('PICGO_CLOUD_PAGE_FIELD_COVER')} htmlFor="picgo-cloud-page-cover">
                <div className="flex items-center gap-2">
                  <Input
                    id="picgo-cloud-page-cover"
                    value={dialog.cover}
                    placeholder={t('PICGO_CLOUD_PAGE_FIELD_COVER_PLACEHOLDER')}
                    disabled={isSaving}
                    onChange={(event) => cloudPageStoreActions.setDialogCover(event.target.value)}
                    onBlur={async () => {
                      if (dialog.cover.trim() !== '' || scan?.files.some(file => file.isCover) || scan?.coverUrl) {
                        await cloudPageStoreActions.scanDialogFile()
                      }
                    }}
                  />
                  <Button variant="outline" size="sm" disabled={isSaving} onClick={handleChooseCover}>
                    <FolderOpenIcon />
                    {t('PICGO_CLOUD_PAGE_CHOOSE')}
                  </Button>
                </div>
              </FieldRow>
              <FieldRow label={t('PICGO_CLOUD_PAGE_FIELD_UPLOADER')}>
                <div className="text-sm">{uploaderName || '—'}</div>
              </FieldRow>
            </div>

            {isScanning && !scan
              ? (
                <div className="text-muted-foreground flex items-center gap-2 text-sm">
                  <LoaderCircleIcon className="size-4 animate-spin" />
                  {t('PICGO_CLOUD_PAGE_SCANNING')}
                </div>
              )
              : null}

            {scan
              ? (
                <section className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">
                      {t('PICGO_CLOUD_PAGE_FILES_TITLE', { n: approvedCount, total: scan.files.length })}
                    </h3>
                    {isScanning ? <LoaderCircleIcon className="text-muted-foreground size-4 animate-spin" /> : null}
                  </div>
                  {scan.files.length === 0
                    ? <p className="text-muted-foreground text-sm">{t('PICGO_CLOUD_PAGE_FILES_EMPTY')}</p>
                    : (
                      <ul className="divide-y rounded-lg border">
                        {scan.files.map((file) => {
                          const isReady = file.status === IPicGoCloudPageFileStatus.READY
                          const checkboxId = `picgo-cloud-page-file-${file.path}`
                          return (
                            <li key={file.path} className="flex items-center gap-3 px-3 py-2">
                              <Checkbox
                                id={checkboxId}
                                checked={isReady && dialog.approvedFiles.includes(file.path)}
                                disabled={!isReady || isSaving}
                                onCheckedChange={(checked) => cloudPageStoreActions.setFileApproved(file.path, checked === true)}
                              />
                              <label htmlFor={checkboxId} className="min-w-0 flex-1">
                                <div className="truncate text-sm" title={file.path}>{file.displayPath}</div>
                                <div className="text-muted-foreground flex flex-wrap gap-x-2 text-xs">
                                  <span>{getKindLabel(file.kind)}</span>
                                  {file.size !== null ? <span>{formatBytes(file.size)}</span> : null}
                                  {file.isCover ? <span>{t('PICGO_CLOUD_PAGE_FIELD_COVER')}</span> : null}
                                </div>
                              </label>
                              <FileStateBadge file={file} stage={dialog.fileStages[file.path]} />
                            </li>
                          )
                        })}
                      </ul>
                    )}
                </section>
              )
              : null}

            {inline && inlineCount > 0
              ? (
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold">{t('PICGO_CLOUD_PAGE_INLINE_TITLE', { n: inlineCount })}</h3>
                  <div className="space-y-3 rounded-lg border p-3">
                    <InlineGroup label={t('PICGO_CLOUD_PAGE_INLINE_STYLESHEETS')} files={inline.stylesheets} />
                    <InlineGroup label={t('PICGO_CLOUD_PAGE_INLINE_SCRIPTS')} files={inline.scripts} />
                    <InlineGroup label={t('PICGO_CLOUD_PAGE_INLINE_MODULES')} files={inline.modules} />
                    <InlineGroup label={t('PICGO_CLOUD_PAGE_INLINE_FONTS')} files={inline.fonts} />
                    <InlineGroup label={t('PICGO_CLOUD_PAGE_INLINE_DATA')} files={inline.dataFiles} />
                  </div>
                </section>
              )
              : null}

            {scan ? <CloudPageWarningList warnings={scan.warnings} /> : null}

            {error
              ? (
                <CloudPageErrorAlert message={resolvePicGoCloudPageErrorMessage(t, error)}>
                  {canReplaceCloudDraft(error.code)
                    ? (
                      <Button size="sm" variant="outline" disabled={isSaving || !scan} onClick={async () => await handleRecover({ replaceCloudDraft: true, newPage: false })}>
                        {t('PICGO_CLOUD_PAGE_REPLACE_CLOUD_DRAFT')}
                      </Button>
                    )
                    : null}
                  {canSaveAsNewPage(error.code)
                    ? (
                      <Button size="sm" variant="outline" disabled={isSaving || !scan} onClick={async () => await handleRecover({ newPage: true, replaceCloudDraft: false })}>
                        {t('PICGO_CLOUD_PAGE_SAVE_AS_NEW_PAGE')}
                      </Button>
                    )
                    : null}
                  {error.code === IPicGoCloudPageErrorCode.COUNT_LIMIT
                    ? (
                      <Button size="sm" variant="outline" onClick={() => cloudPageAdapter.openAllPages()}>
                        {t('PICGO_CLOUD_PAGE_VIEW_ALL')}
                      </Button>
                    )
                    : null}
                  {dialog.scanError
                    ? (
                      <Button size="sm" variant="outline" disabled={isScanning} onClick={async () => await cloudPageStoreActions.scanDialogFile()}>
                        {t('PICGO_CLOUD_RETRY')}
                      </Button>
                    )
                    : null}
                </CloudPageErrorAlert>
              )
              : null}
          </div>
        </ScrollArea>

        <DialogFooter className="items-center gap-3 border-t px-6 py-4 sm:justify-between">
          <div className="min-w-0 flex-1">
            {isSaving
              ? (
                <div className="space-y-1.5">
                  <div className="text-muted-foreground truncate text-xs">
                    {progress
                      ? t('PICGO_CLOUD_PAGE_PROGRESS', { index: progress.index, total: progress.total, file: progress.displayPath })
                      : t('PICGO_CLOUD_PAGE_SAVING')}
                  </div>
                  <div className="bg-secondary h-1.5 w-full overflow-hidden rounded-full">
                    <div
                      className="bg-primary h-full rounded-full transition-all duration-300 ease-out"
                      style={{ width: `${progress ? Math.round((progress.index / progress.total) * 100) : 0}%` }}
                    />
                  </div>
                </div>
              )
              : dialog.boundPage
                ? (
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={dialog.newPage}
                      onCheckedChange={(checked) => cloudPageStoreActions.setDialogNewPage(checked === true)}
                    />
                    {t('PICGO_CLOUD_PAGE_SAVE_AS_NEW_PAGE')}
                  </label>
                )
                : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="outline" disabled={isSaving} onClick={() => cloudPageStoreActions.closeSaveDialog()}>
              {t('CANCEL')}
            </Button>
            <Button disabled={!scan || isScanning || isSaving} onClick={handleSave}>
              {isSaving ? <LoaderCircleIcon className="animate-spin" /> : null}
              {t('PICGO_CLOUD_PAGE_SAVE_CONFIRM')}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
