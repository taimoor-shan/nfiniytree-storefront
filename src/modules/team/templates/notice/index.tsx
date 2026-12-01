import type { ReactNode } from "react"

import TeamBadge from "../badge"
import { cardFrame, pageShell } from "../styles"

type Props = {
  title: string
  /** The message, usually one or two paragraphs. */
  children: ReactNode
}

/**
 * A message in the business card's own shell and frame: a card that can't be
 * loaded right now, or no cards to list yet. The team pages answer in German
 * and in their own look rather than with a bare error page, because a visitor
 * reaches them from a printed QR code and should still see whose page it is.
 */
export default function TeamNotice({ title, children }: Props) {
  return (
    <main id="main" className={pageShell}>
      <article className={cardFrame}>
        <TeamBadge />

        <h1 className="my-2 text-[1.75rem] leading-[1.2] min-[360px]:text-[2rem]">
          {title}
        </h1>

        <hr className="mx-auto my-6 h-px w-14 border-0 bg-hairline-strong" />

        <div className="grid gap-3 font-sans text-sm leading-relaxed text-ink">
          {children}
        </div>
      </article>
    </main>
  )
}
