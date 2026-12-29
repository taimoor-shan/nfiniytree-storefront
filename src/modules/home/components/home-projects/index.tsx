import { getLocale } from "@lib/data/locale-actions"
import { getDictionary } from "@lib/i18n/dictionaries"
import { projectInquiryHref } from "@lib/util/project-inquiry"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

/**
 * The homepage's offer to business buyers: hotels, offices, restaurants and
 * interior designers who furnish a whole space rarely buy a tree with one
 * click; they ask first. This band says what the shop does for them and opens
 * the contact page as a project inquiry (`@lib/util/project-inquiry`), with a
 * phone number beside it for those who would rather call.
 */
export default async function HomeProjects() {
  const locale = (await getLocale()) || "en"
  const dict = await getDictionary(locale)
  const points = [
    dict["homeProjects.point1"],
    dict["homeProjects.point2"],
    dict["homeProjects.point3"],
  ]

  return (
    <section
      aria-labelledby="home-projects-title"
      className="content-container pb-12 small:pb-24"
      data-testid="home-projects"
    >
      <div className="flex flex-col gap-8 rounded-lg border border-hairline bg-surface-card p-8 small:flex-row small:items-center small:justify-between small:p-12">
        <div className="flex max-w-2xl flex-col gap-y-4">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-primary-text">
            {dict["homeProjects.eyebrow"]}
          </p>
          <h2
            id="home-projects-title"
            className="font-display text-2xl text-ink sm:text-3xl"
          >
            {dict["homeProjects.title"]}
          </h2>
          <p className="text-base text-body">{dict["homeProjects.text"]}</p>
          <ul className="flex flex-col gap-y-2 text-base text-body">
            {points.map((point) => (
              <li key={point} className="flex gap-x-2">
                <span aria-hidden="true" className="text-primary-text">
                  ✓
                </span>
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex shrink-0 flex-col items-start gap-y-3 small:items-center">
          <LocalizedClientLink
            href={projectInquiryHref()}
            className="btn-primary"
            data-testid="home-projects-cta"
          >
            {dict["homeProjects.cta"]}
          </LocalizedClientLink>
          <a
            href="tel:+36202534505"
            className="text-sm text-body underline underline-offset-4 hover:text-ink"
          >
            {dict["homeProjects.call"]} +36 20 253 4505
          </a>
        </div>
      </div>
    </section>
  )
}
