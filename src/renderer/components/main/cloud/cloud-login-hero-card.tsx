import {
  ArrowUpRightIcon,
  CircleAlertIcon,
  CloudIcon,
  LoaderCircleIcon
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'

interface CloudLoginHeroCardProps {
  isLoginInProgress: boolean
  isUserInfoLoading?: boolean
  errorMessage?: string | null
  hasAgreedToTermsAndPrivacy: boolean
  onLogin: () => Promise<void>
  onCancelLogin: () => Promise<void>
  onAgreementChange: (checked: boolean) => void
  onOpenTerms: () => void
  onOpenPrivacy: () => void
  onOpenPricing?: () => void
}

export function CloudLoginHeroCard ({
  isLoginInProgress,
  isUserInfoLoading = false,
  errorMessage = null,
  hasAgreedToTermsAndPrivacy,
  onLogin,
  onCancelLogin,
  onAgreementChange,
  onOpenTerms,
  onOpenPrivacy,
  onOpenPricing
}: CloudLoginHeroCardProps) {
  const { t } = useTranslation()

  return (
    <section className="relative flex flex-col justify-between overflow-hidden px-6 py-6 lg:py-8 lg:ps-6 lg:pe-8">
      <div className="relative flex flex-1 items-center justify-center py-4 lg:justify-end lg:py-6">
        <div className="flex w-full max-w-sm flex-col gap-7">
          {errorMessage
            ? (
              <div
                role="alert"
                className="border-destructive/30 bg-destructive/5 text-destructive flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs leading-5"
              >
                <CircleAlertIcon className="mt-0.5 size-4 shrink-0" />
                <div className="min-w-0">
                  <div className="font-medium">{t('PICGO_CLOUD_ERROR_TITLE')}</div>
                  <div className="break-words">{errorMessage}</div>
                </div>
              </div>
            )
            : null}

          <div className="space-y-3">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
              <span className="size-1.5 rounded-full bg-primary shadow-[0_0_8px_color-mix(in_oklab,var(--primary)_80%,transparent)]" />
              {t('PICGO_CLOUD_LOGIN_EYEBROW')}
            </div>

            <h2 className="text-[28px] leading-tight font-semibold tracking-tight text-foreground">
              {t('PICGO_CLOUD_LOGIN_PANEL_TITLE')}
            </h2>

            <p className="text-sm leading-6 text-muted-foreground">
              {t('PICGO_CLOUD_LOGIN_PANEL_DESC')}
            </p>
          </div>

          <div className="space-y-3">
            <Button
              size="lg"
              className="h-10 w-full shadow-xs"
              disabled={isLoginInProgress || !hasAgreedToTermsAndPrivacy}
              onClick={async () => {
                await onLogin()
              }}
            >
              {isLoginInProgress
                ? <LoaderCircleIcon className="size-4 animate-spin" />
                : <CloudIcon className="size-4" />}
              {t('PICGO_CLOUD_LOGIN')}
            </Button>

            {isLoginInProgress
              ? (
                <Button
                  variant="outline"
                  size="lg"
                  className="h-10 w-full"
                  onClick={async () => {
                    await onCancelLogin()
                  }}
                >
                  {t('PICGO_CLOUD_CANCEL_LOGIN')}
                </Button>
              )
              : null}

            {isLoginInProgress
              ? (
                <p className="text-muted-foreground text-xs leading-5">
                  {t('PICGO_CLOUD_LOGIN_IN_PROGRESS')}
                </p>
              )
              : isUserInfoLoading
                ? (
                  <div className="text-muted-foreground flex items-center gap-2 text-xs">
                    <LoaderCircleIcon className="size-3.5 animate-spin" />
                    {t('PICGO_CLOUD_LOADING')}
                  </div>
                )
                : null}
          </div>

          <div className="flex items-start gap-2.5 text-start">
            <Checkbox
              id="picgo-cloud-login-consent"
              checked={hasAgreedToTermsAndPrivacy}
              onCheckedChange={(checked) => {
                onAgreementChange(Boolean(checked))
              }}
              disabled={isLoginInProgress}
              className="mt-0.5"
            />
            <div className="text-xs leading-5 text-muted-foreground">
              <Label
                htmlFor="picgo-cloud-login-consent"
                className="inline cursor-pointer text-xs font-normal leading-5 text-muted-foreground"
              >
                {t('PICGO_CLOUD_AGREE_PREFIX')}
              </Label>
              {' '}
              <button
                type="button"
                className="cursor-pointer font-medium text-primary underline-offset-4 hover:underline"
                onClick={onOpenTerms}
              >
                {t('PICGO_CLOUD_TERMS_OF_SERVICE')}
              </button>
              <span className="text-muted-foreground/60"> · </span>
              <button
                type="button"
                className="cursor-pointer font-medium text-primary underline-offset-4 hover:underline"
                onClick={onOpenPrivacy}
              >
                {t('PICGO_CLOUD_PRIVACY_POLICY')}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="relative mx-auto flex w-full max-w-sm flex-wrap items-center justify-between gap-2 pt-4 text-xs text-muted-foreground lg:me-0 lg:ms-auto">
        <span className="font-mono text-[11px]">{t('PICGO_CLOUD_BRAND_NAME')}</span>
        {onOpenPricing
          ? (
            <button
              type="button"
              onClick={onOpenPricing}
              className="group inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
            >
              {t('PICGO_CLOUD_LOGIN_VIEW_PRICING')}
              <ArrowUpRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transform-none" />
            </button>
          )
          : null}
      </div>
    </section>
  )
}
