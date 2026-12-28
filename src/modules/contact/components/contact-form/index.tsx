"use client"

import { Button, Heading, Text } from "@medusajs/ui"
import Input from "@modules/common/components/input"
import Textarea from "@modules/common/components/textarea"
import TurnstileWidget from "@modules/common/components/turnstile-widget"
import { useEffect, useRef, useState } from "react"
import { sdk } from "@lib/config"
import { useTranslation } from "@lib/i18n/client"
import { trackEvent } from "@lib/analytics/ga4"
import {
  composeProjectMessage,
  InquiryContext,
} from "@lib/util/project-inquiry"

/**
 * The contact form. Opened as a project inquiry (`?topic=project`, from a
 * product's "Request a consultation" button or the homepage's project band)
 * it starts with the subject filled in and asks the few things a quote needs;
 * those go into the message, since `POST /store/contact` takes name, email,
 * subject and message only.
 */
export default function ContactForm({
  inquiry = { project: false, product: null },
}: {
  inquiry?: InquiryContext
}) {
  const { t } = useTranslation()
  const project = inquiry.project
  const defaultSubject = project
    ? inquiry.product
      ? `${t("contact.project.subject")}: ${inquiry.product}`
      : t("contact.project.subject")
    : undefined
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle")
  const [errorMessage, setErrorMessage] = useState("")
  const successPanelRef = useRef<HTMLDivElement>(null)

  // Submitting swaps the form out for a confirmation panel. Without moving
  // focus, a keyboard/screen-reader user is left on a button that no longer
  // exists and never hears that the message was sent.
  useEffect(() => {
    if (status === "success") {
      successPanelRef.current?.focus()
    }
  }, [status])

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setStatus("loading")
    setErrorMessage("")

    const formData = new FormData(e.currentTarget)
    const field = (name: string) => String(formData.get(name) ?? "")
    const message = project
      ? composeProjectMessage(
          field("message"),
          {
            company: field("company"),
            phone: field("phone"),
            country: field("country"),
            quantity: field("quantity"),
            timeline: field("timeline"),
          },
          {
            company: t("contact.project.company"),
            phone: t("contact.project.phone"),
            country: t("contact.project.country"),
            quantity: t("contact.project.quantity"),
            timeline: t("contact.project.timeline"),
          }
        )
      : field("message")
    const data = {
      name: field("name"),
      email: field("email"),
      subject: field("subject"),
      message,
    }
    // The widget puts the visitor's Turnstile token in the form. It travels as
    // a header so the backend can check it before it validates the message.
    const turnstileToken = formData.get("cf-turnstile-response")

    try {
      // Use standard fetch here because custom /store/contact route might not be in the generated SDK typings yet
      // but we use the SDK's fetch method to include the publishable API key
      await sdk.client.fetch("/store/contact", {
        method: "POST",
        body: data,
        headers: turnstileToken
          ? { "x-turnstile-token": String(turnstileToken) }
          : undefined,
      })

      setStatus("success")
      // A lead for GA4 (mark `generate_lead` as a key event in GA's admin)
      trackEvent("generate_lead", {
        lead_type: project ? "project_inquiry" : "contact",
      })
      ;(e.target as HTMLFormElement).reset()
    } catch (err: any) {
      console.error("Contact form error:", err)
      setStatus("error")
      // err.message from the SDK FetchError is either the response body's `message`
      // field or the HTTP statusText — both are user-safe to display.
      // If the backend returned a Zod validation error array, stringify it.
      const message =
        err.status === 403
          ? // Only the backend's Turnstile check answers 403 on this route.
            t("turnstile.failed")
          : Array.isArray(err.message)
            ? err.message.map((m: any) => m.message || m).join(", ")
            : err.message
      setErrorMessage(message || t("contact.form.error"))
    }
  }

  if (status === "success") {
    return (
      <div
        role="status"
        ref={successPanelRef}
        tabIndex={-1}
        className="flex flex-col gap-y-4 p-8 border border-hairline rounded-lg bg-surface-card text-center outline-none"
      >
        <Heading level="h2" className="text-xl">
          {t("contact.form.success")}
        </Heading>
        <Text className="text-body">
          {t("contact.form.successText")}
        </Text>
        <Button
          variant="secondary"
          onClick={() => setStatus("idle")}
          className="mt-4 w-fit mx-auto"
        >
          {t("contact.form.sendAnother")}
        </Button>
      </div>
    )
  }

  return (
    // This form uses the storefront's common Input/Textarea components — the
    // same ones as checkout — which wire label, `required`, error and helper
    // text together and only ever paint an error border through the `error`
    // prop. They never react to the eager `:invalid` CSS pseudo-class, so a
    // fresh form shows neutral fields. Native `required`/type validation is
    // left enabled and announced by the browser when the user submits.
    <form onSubmit={handleSubmit} className="flex flex-col gap-y-6">
      {project && (
        <Text className="text-body">{t("contact.project.intro")}</Text>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label={t("contact.form.name")}
          name="name"
          autoComplete="name"
          required
          data-testid="contact-name-input"
        />

        <Input
          label={t("contact.form.email")}
          name="email"
          type="email"
          autoComplete="email"
          title={t("common.emailNotValid")}
          required
          data-testid="contact-email-input"
        />
      </div>

      {project && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label={t("contact.project.company")}
            name="company"
            autoComplete="organization"
            data-testid="contact-company-input"
          />
          <Input
            label={t("contact.project.phone")}
            name="phone"
            type="tel"
            autoComplete="tel"
            data-testid="contact-phone-input"
          />
          <Input
            label={t("contact.project.country")}
            name="country"
            autoComplete="country-name"
            data-testid="contact-country-input"
          />
          <Input
            label={t("contact.project.quantity")}
            name="quantity"
            inputMode="numeric"
            data-testid="contact-quantity-input"
          />
          <Input
            label={t("contact.project.timeline")}
            name="timeline"
            data-testid="contact-timeline-input"
          />
        </div>
      )}

      <Input
        label={t("contact.form.subject")}
        name="subject"
        defaultValue={defaultSubject}
        required
        data-testid="contact-subject-input"
      />

      <Textarea
        label={t("contact.form.message")}
        name="message"
        required
        rows={6}
        helperText={
          project
            ? t("contact.project.messageHint")
            : t("contact.form.messagePlaceholder")
        }
        data-testid="contact-message-input"
      />

      <TurnstileWidget />

      {status === "error" && (
        <Text role="alert" className="text-error text-sm">
          {errorMessage}
        </Text>
      )}

      <Button
        type="submit"
        size="large"
        isLoading={status === "loading"}
        className="w-full sm:w-auto"
      >
        {t("contact.form.submit")}
      </Button>
    </form>
  )
}
