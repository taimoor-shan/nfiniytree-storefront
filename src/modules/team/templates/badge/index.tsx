import Image from "next/image"

import badge from "../business-card/infinytree-badge.jpg"

/**
 * The round InfinYtree logo at the top of a team page: the notices and the list
 * of cards share it. (The business card template draws the same picture itself,
 * and its markup is left alone: printed codes lead to it.)
 */
export default function TeamBadge() {
  return (
    <Image
      src={badge}
      alt="InfinYtree Logo"
      width={136}
      height={136}
      sizes="136px"
      quality={85}
      loading="eager"
      className="mx-auto mb-8 size-[8rem] rounded-full"
    />
  )
}
