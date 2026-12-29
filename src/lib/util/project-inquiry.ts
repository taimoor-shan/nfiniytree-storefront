/**
 * Project inquiries: the "Request a consultation" button on a product page and
 * the homepage's project band open the contact page as a project inquiry
 * (`/contact?topic=project&product=<name>`). The contact form then asks the
 * few things a quote needs (company, phone, delivery country, number of
 * pieces, timing) and folds them into the message, because the backend's
 * `POST /store/contact` takes name, email, subject and message only.
 */

export const PROJECT_TOPIC = "project"

/** Longest product name taken from the address; anything longer is cut. */
const MAX_PRODUCT = 120
/** Longest value of one extra field put into the message. */
const MAX_FIELD = 200

export type InquiryContext = {
  /** The contact page was opened as a project inquiry */
  project: boolean
  /** The product the visitor came from, as shown on its page */
  product: string | null
}

const clean = (value: string, max: number) =>
  value
    // control characters (newlines included) would let a link forge lines
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim()

const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value

/** Reads `topic` and `product` from the contact page's query. */
export function parseInquiry(
  params: Record<string, string | string[] | undefined> | undefined
): InquiryContext {
  const topic = first(params?.topic)
  const rawProduct = first(params?.product)
  const product = rawProduct ? clean(rawProduct, MAX_PRODUCT) : ""
  return {
    project: topic === PROJECT_TOPIC,
    product: product || null,
  }
}

/** The contact page's address for a project inquiry, from a product or not. */
export function projectInquiryHref(product?: string | null): string {
  const query = new URLSearchParams({ topic: PROJECT_TOPIC })
  const name = product ? clean(product, MAX_PRODUCT) : ""
  if (name) query.set("product", name)
  return `/contact?${query.toString()}`
}

export type ProjectDetails = {
  company?: string | null
  phone?: string | null
  country?: string | null
  quantity?: string | null
  timeline?: string | null
}

export type ProjectLabels = {
  company: string
  phone: string
  country: string
  quantity: string
  timeline: string
}

/**
 * The message the shop receives: the filled extra fields, one per line, then
 * the visitor's own text. Empty fields are left out; with none filled the
 * message is the visitor's text as it is.
 */
export function composeProjectMessage(
  message: string,
  details: ProjectDetails,
  labels: ProjectLabels
): string {
  const lines = (Object.keys(labels) as (keyof ProjectLabels)[])
    .map((key) => {
      const value = clean(details[key] ?? "", MAX_FIELD)
      return value ? `${labels[key]}: ${value}` : null
    })
    .filter((line): line is string => !!line)
  const text = message.trim()
  if (!lines.length) return text
  return text ? `${lines.join("\n")}\n\n${text}` : lines.join("\n")
}
