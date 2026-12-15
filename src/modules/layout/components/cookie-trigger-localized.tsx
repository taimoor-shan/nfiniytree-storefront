"use client"

import { useTranslation } from "@lib/i18n/client"
import {
  CookieTrigger,
  defaultCookieConsentCopy,
} from "@/components/cookie-consent"

/**
 * Localized footer trigger that reopens the cookie settings dialog.
 *
 * Always shown, styled like the footer's other legal links: the privacy
 * policy promises a "Cookie-Einstellungen" link on every page, and the upstream
 * OpenConsent trigger rendered nothing until the banner had been answered.
 * Before an answer it opens the same settings dialog the banner's
 * "Settings" button opens.
 */
export function CookieTriggerLocalized({ className }: { className?: string }) {
  const { t } = useTranslation()

  return (
    <CookieTrigger
      alwaysVisible
      className={className}
      copy={{
        ...defaultCookieConsentCopy,
        trigger: t("cookie.trigger", defaultCookieConsentCopy.trigger),
        triggerLabel: t(
          "cookie.triggerLabel",
          defaultCookieConsentCopy.triggerLabel
        ),
      }}
    />
  )
}
