/** A market's country segment is a two-letter code (`hu`), never a file name. */
export const isCountryCode = (value: string): boolean =>
  /^[a-z]{2}$/i.test(value)
