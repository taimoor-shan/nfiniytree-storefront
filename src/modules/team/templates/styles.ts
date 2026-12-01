/**
 * The look of the team pages, kept in one place so the business card and the
 * notices that stand in for it (a card that can't be loaded, no cards yet) are
 * cut from the same cloth. Class strings only: Tailwind finds them here
 * because it scans `src/modules`.
 */

/** The page: the card in the middle of the shop's paper background. */
export const pageShell =
  "flex min-h-dvh items-center justify-center bg-[radial-gradient(ellipse_at_5%_5%,theme(colors.canvas),theme(colors.surface-cream-strong)_68%,theme(colors.hairline-strong))] px-4 py-8"

/** The cream card itself. */
export const cardFrame =
  "w-full max-w-[440px] border border-hairline-strong bg-canvas px-5 pb-7 pt-8 text-center shadow-xl shadow-ink/5 min-[400px]:px-7"

export const eyebrow =
  "font-sans text-[13px] font-medium uppercase leading-[1.75] tracking-[0.16em] text-muted"

export const contactRow =
  "block break-words border-b border-hairline px-3 py-3.5 font-sans text-sm text-ink transition-colors hover:bg-surface-soft"

// Grows with the label instead of clipping it when the visitor's text is large.
export const actionButton =
  "h-auto min-h-12 w-full px-2.5 py-3 text-center text-[13px] leading-tight"
