"use client"

import { Container } from "@medusajs/ui"
import Image from "next/image"
import { useState, useEffect, useCallback, useMemo, useRef } from "react"
import { ChevronLeft, ChevronRight, Play } from "lucide-react"
import { useTranslation } from "@/lib/i18n"
import { normalizeImageUrl } from "@lib/util/image-url"
import {
  buildGallerySlides,
  type GalleryImage,
  type ProductVideo,
} from "@lib/util/product-video"
import { HERO_IMAGE_QUALITY, HERO_IMAGE_SIZES } from "./hero-image"

type ImageGalleryProps = {
  /** The pictures to show, the one to open on first. */
  images: GalleryImage[]
  /**
   * The picture of the shopper's choice. When it changes (the shopper picked
   * another variant), the gallery moves to it; the first render opens on the
   * first picture of the choice the page opens on (the first picture when
   * there is none).
   */
  focusImageId?: string
  /**
   * Changes with every choice the shopper makes. Two variants can share their
   * first picture, so the focus id alone would not show that the shopper chose
   * again after browsing elsewhere in the gallery.
   */
  focusKey?: string
  /**
   * Product name, used to build meaningful alt text. Without it the gallery can
   * only say "product image".
   */
  productTitle?: string
  /**
   * Added after the name in the alt text: height and chosen options, starting
   * with ", " (", 220 cm tall, Gold"). Empty when there is nothing to add.
   */
  productDetails?: string
  /**
   * The product's video. It is one more item of the gallery, after the second
   * image: a still image with a play button until it is played, then the video
   * itself in place of the big image.
   */
  video?: ProductVideo
  /**
   * Keeps the thumbnail column's place when there is a single item to show, so
   * the big picture is as wide as it is for the product's other choices. A
   * product whose plants have a different number of pictures would otherwise
   * widen the big picture under the shopper's eyes on the way from three
   * pictures to one.
   */
  reserveThumbnails?: boolean
}

const ImageGallery = ({
  images,
  focusImageId,
  focusKey,
  productTitle,
  productDetails,
  video,
  reserveThumbnails = false,
}: ImageGalleryProps) => {
  const { t } = useTranslation()
  // Opens on the picture of the choice the page opens on: the first picture,
  // unless that variant cannot be bought and another one is preselected.
  const [activeIndex, setActiveIndex] = useState(() => {
    if (!focusImageId) return 0
    const at = buildGallerySlides(images ?? [], video).findIndex(
      (slide) => slide.id === focusImageId
    )
    return at === -1 ? 0 : at
  })
  const [playing, setPlaying] = useState(false)
  const [videoFailed, setVideoFailed] = useState(false)
  const touchStartX = useRef(0)
  const touchEndX = useRef(0)
  const thumbnailStrip = useRef<HTMLDivElement>(null)

  const slides = useMemo(
    () => buildGallerySlides(images ?? [], video),
    [images, video]
  )
  // What the gallery holds. A refresh of the page hands over the same images as
  // a new array; going by what is in it keeps the shopper on the image (or the
  // video) they were looking at.
  const contents = slides.map((slide) => slide.id).join("|")

  // Other pictures to show (the shopper chose another plant): start again at
  // the first. Done while rendering rather than in an effect, which would let
  // one frame show the new pictures at the old position (the third of three,
  // say) before jumping back. React redoes this render at once, before
  // anything is painted.
  const [shownContents, setShownContents] = useState(contents)
  if (shownContents !== contents) {
    setShownContents(contents)
    setActiveIndex(0)
    setPlaying(false)
    setVideoFailed(false)
  }

  // The shopper chose another variant: move to its first picture. Done while
  // rendering, like the reset above, so no frame shows the old picture first.
  const focusState = `${focusKey ?? ""}|${focusImageId ?? ""}`
  const [shownFocus, setShownFocus] = useState(focusState)
  if (shownFocus !== focusState) {
    setShownFocus(focusState)
    const target = focusImageId
      ? slides.findIndex((slide) => slide.id === focusImageId)
      : -1
    if (target !== -1 && target !== activeIndex) {
      setActiveIndex(target)
      setPlaying(false)
      setVideoFailed(false)
    }
  }

  // The thumbnails of a long set can be scrolled; a new set shows its first.
  useEffect(() => {
    if (thumbnailStrip.current) thumbnailStrip.current.scrollTop = 0
  }, [contents])

  // Keep the active thumbnail in sight in a long strip (after a choice moved
  // the gallery, or the arrows did). Only the strip scrolls, never the page.
  useEffect(() => {
    const strip = thumbnailStrip.current
    const thumb = strip?.querySelectorAll("button")[activeIndex]
    if (!strip || !thumb) return
    const area = strip.getBoundingClientRect()
    const box = thumb.getBoundingClientRect()
    if (box.top < area.top) strip.scrollTop -= area.top - box.top
    else if (box.bottom > area.bottom) strip.scrollTop += box.bottom - area.bottom
  }, [activeIndex])

  // The player only exists while the video plays, so moving to another item
  // stops it, and coming back shows the still image and the play button again.
  useEffect(() => {
    setPlaying(false)
    setVideoFailed(false)
  }, [activeIndex, contents])

  // Starts the video as soon as its player exists, inside the shopper's press
  // of the play button (a phone may refuse to start a video with sound
  // otherwise), and gives the player the keyboard focus the play button had
  // before it went away.
  const startPlayer = useCallback((player: HTMLVideoElement | null) => {
    if (!player) return
    player.focus({ preventScroll: true })
    player.play().catch(() => {
      // Refused: the controls are showing and the shopper can press play there.
    })
  }, [])

  const goTo = useCallback(
    (index: number) => {
      setActiveIndex(Math.max(0, Math.min(index, slides.length - 1)))
    },
    [slides.length]
  )

  const goNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % slides.length)
  }, [slides.length])

  const goPrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length)
  }, [slides.length])

  if (slides.length === 0) {
    return null
  }

  const activeSlide = slides[activeIndex] ?? slides[0]
  const videoPlaying = activeSlide.kind === "video" && playing
  const stageUrl =
    activeSlide.kind === "image" ? activeSlide.url : activeSlide.poster
  const name = productTitle?.trim() || t("product.productImage")

  // A swipe along the video's own controls (scrubbing, volume) is not a swipe
  // of the gallery.
  const onTouchStart = (e: React.TouchEvent) => {
    if (videoPlaying) return
    touchStartX.current = e.touches[0].clientX
    // A tap sends no move event; without this it would be measured against the
    // end of the last swipe, and tapping the play button would turn the page.
    touchEndX.current = touchStartX.current
  }

  const onTouchMove = (e: React.TouchEvent) => {
    if (videoPlaying) return
    touchEndX.current = e.touches[0].clientX
  }

  const onTouchEnd = () => {
    if (videoPlaying) return
    const diff = touchStartX.current - touchEndX.current
    if (Math.abs(diff) > 50) {
      if (diff > 0) goNext()
      else goPrev()
    }
  }

  // "Sunset Olive Tree — image 2 of 5" instead of a bare "Product image":
  // says which product and where in the set the shopper is. Shared by the hero
  // and every thumbnail, so no image in the gallery is left unnamed. The video
  // counts as one of the items and has its own wording.
  const describeSlide = (index: number) =>
    t(
      slides[index].kind === "video"
        ? "a11y.productVideoOf"
        : "a11y.productImageOf"
    )
      .replace("{product}", name)
      .replace("{details}", productDetails ?? "")
      .replace("{index}", String(index + 1))
      .replace("{total}", String(slides.length))

  return (
    <div className="flex gap-x-4 relative w-full justify-end">
      {/* Thumbnails — desktop only, scrollable if more than 6. With a single
          item the column stays, empty, when the product's other choices have
          thumbnails (`reserveThumbnails`), so the big picture keeps its size. */}
      {(slides.length > 1 || reserveThumbnails) && (
        <div
          ref={thumbnailStrip}
          className="hidden lg:flex flex-col gap-y-4 overflow-y-auto max-h-[680px] pr-1"
          aria-hidden={slides.length > 1 ? undefined : true}
        >
          {slides.length <= 1 && <span className="block w-[100px] shrink-0" />}
          {slides.length > 1 && slides.map((slide, index) => {
            const thumbnailUrl = slide.kind === "image" ? slide.url : slide.poster

            return (
              <button
                key={slide.id}
                type="button"
                className={`w-[100px] h-[100px] shrink-0 relative aspect-square overflow-hidden rounded-md border-2 bg-surface-card transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-canvas ${
                  index === activeIndex
                    ? "border-primary"
                    : "border-transparent hover:border-hairline-strong"
                }`}
                onClick={() => goTo(index)}
                // The button's accessible name is this aria-label, which wins over
                // its content, so the image's alt is not announced a second time.
                // The alt is for crawlers, image search and SEO audits, which read
                // every <img> — thumbnails included, not just the hero.
                aria-label={t(
                  slide.kind === "video" ? "a11y.viewVideo" : "a11y.viewImage"
                )
                  .replace("{index}", String(index + 1))
                  .replace("{total}", String(slides.length))}
                aria-current={index === activeIndex ? "true" : undefined}
              >
                {!!thumbnailUrl && (
                  <Image
                    src={normalizeImageUrl(thumbnailUrl)}
                    alt={describeSlide(index)}
                    fill
                    sizes="100px"
                    style={{ objectFit: "cover" }}
                  />
                )}
                {slide.kind === "video" && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 flex items-center justify-center bg-black/20"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-ink shadow-md">
                      <Play className="ml-0.5 h-4 w-4 fill-current" />
                    </span>
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}

      {/* Main Image. A plain positioning wrapper for the hero image; the touch
          handlers drive the mobile swipe carousel. */}
      <Container
        className="relative aspect-[4/5] w-full max-w-[560px] overflow-hidden bg-surface-card p-0"
        id={activeSlide.id}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        {!!stageUrl && (
          <Image
            src={normalizeImageUrl(stageUrl)}
            // The PDP hero image and the page's LCP element. `priority` is
            // deprecated in Next 16; `preload` is its explicit replacement and
            // is appropriate here because there is exactly one candidate.
            preload
            // Next 16's `preload` adds no priority hint of its own.
            fetchPriority="high"
            // Higher than the 75 used for grid thumbnails — this is the PDP hero
            // image shoppers look at most closely. Both values are declared in
            // next.config.js `images.qualities`. Quality and `sizes` come from
            // `hero-image.ts`, which fetches the next choices' pictures ahead
            // and has to ask for exactly the same file.
            quality={HERO_IMAGE_QUALITY}
            className="absolute inset-0 rounded-md"
            alt={describeSlide(activeIndex)}
            fill
            // Container is `w-full max-w-[600px]`, and the left column only
            // becomes a 55% flex child at the `small` (1024px) breakpoint.
            sizes={HERO_IMAGE_SIZES}
            style={{ objectFit: "cover" }}
          />
        )}

        {/* The video. Its still image (above) is all that loads until the
            shopper presses play, so the page does not pay for a file most
            visitors never watch. The click is also what lets it start with
            sound. */}
        {activeSlide.kind === "video" &&
          (videoPlaying ? (
            <video
              key={activeSlide.url}
              ref={startPlayer}
              src={normalizeImageUrl(activeSlide.url)}
              poster={
                activeSlide.poster
                  ? normalizeImageUrl(activeSlide.poster)
                  : undefined
              }
              controls
              autoPlay
              playsInline
              aria-label={describeSlide(activeIndex)}
              className="absolute inset-0 z-[5] h-full w-full rounded-md bg-black object-contain"
              onError={() => {
                setPlaying(false)
                setVideoFailed(true)
              }}
            />
          ) : (
            <button
              type="button"
              className="absolute inset-0 z-[5] flex items-center justify-center bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
              onClick={() => {
                setVideoFailed(false)
                setPlaying(true)
              }}
              aria-label={t("product.playVideo")}
            >
              <span
                aria-hidden="true"
                className="flex h-16 w-16 items-center justify-center rounded-full bg-white/90 text-ink shadow-md transition-transform hover:scale-105"
              >
                <Play className="ml-1 h-7 w-7 fill-current" />
              </span>
            </button>
          ))}

        {videoFailed && (
          <p
            role="alert"
            className="absolute inset-x-4 bottom-4 z-[6] rounded-md bg-white/90 px-3 py-2 text-center text-sm text-ink"
          >
            {t("product.videoUnavailable")}
          </p>
        )}

        {/* Mobile carousel: arrows + dot indicators */}
        {slides.length > 1 && (
          <>
            <button
              type="button"
              className="lg:hidden absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/80 flex items-center justify-center shadow-md z-10"
              onClick={goPrev}
              aria-label={t("product.previousImage")}
            >
              <ChevronLeft aria-hidden="true" className="w-5 h-5" />
            </button>
            <button
              type="button"
              className="lg:hidden absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/80 flex items-center justify-center shadow-md z-10"
              onClick={goNext}
              aria-label={t("product.nextImage")}
            >
              <ChevronRight aria-hidden="true" className="w-5 h-5" />
            </button>

            {/*
              `gap-2` was removed rather than kept alongside the padded hit
              areas. Each button below is a full 24x24 target with the dot
              centred inside it, so the dots already sit 16px apart visually —
              adding the old 8px gap on top only pushed them further apart.

              The previous attempt used `w-6 h-6 -m-2`, which cancelled the
              padding it had just added: -8px margins against an 8px gap made
              neighbouring 24x24 targets overlap by 8px, so a tap near a dot's
              edge activated the dot beside it and WCAG 2.5.8 still failed.

              The dots sit where the player's own controls are, so they give
              way while the video plays (the arrows stay).
            */}
            {!videoPlaying && (
              <div className="lg:hidden absolute bottom-3 left-1/2 -translate-x-1/2 flex z-10">
                {slides.map((slide, index) => (
                  <button
                    key={slide.id}
                    type="button"
                    // The visible dot stays 2px tall; the hit area is padded out
                    // to the 24x24 minimum required by WCAG 2.2 target size
                    // (2.5.8), with no negative margin so targets never overlap.
                    className="relative flex items-center justify-center w-6 h-6 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    onClick={() => goTo(index)}
                    aria-label={t(
                      slide.kind === "video"
                        ? "product.goToVideo"
                        : "product.goToImage"
                    ).replace("{index}", String(index + 1))}
                    aria-current={index === activeIndex ? "true" : undefined}
                  >
                    <span
                      aria-hidden="true"
                      className={`rounded-full transition-all ${
                        index === activeIndex
                          ? "bg-primary w-4 h-2"
                          : "bg-white/70 w-2 h-2"
                      }`}
                    />
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </Container>
    </div>
  )
}

export default ImageGallery
