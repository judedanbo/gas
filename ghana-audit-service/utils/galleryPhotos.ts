/**
 * Photo gallery: the rules shared by the public album viewer, the admin forms
 * and the server.
 *
 * A picture has one piece of text, its **description**, and it is optional.
 * It is stored per language in `gallery_image_translations.caption` (NULL when
 * there is none). The `alt` column next to it is no longer written or shown:
 * the bulk uploader used to fill it with the file name ("IMG 20240312 WA0012"),
 * which is what visitors then saw under the picture.
 */

/** Longest description a picture may have (the `caption` column's length). */
export const PHOTO_DESCRIPTION_MAX_LENGTH = 500

/** A description as it is stored: trimmed, or null when there is nothing in it. */
export function cleanPhotoDescription(value: unknown): string | null {
  if (typeof value !== 'string') return null
  return value.trim() || null
}

/**
 * The line the album viewer prints under a picture: what the admin wrote about
 * that picture, otherwise the album's own description, otherwise nothing.
 */
export function photoCaption(
  description: string | null | undefined,
  albumDescription: string | null | undefined
): string {
  return cleanPhotoDescription(description) ?? cleanPhotoDescription(albumDescription) ?? ''
}

/** One language's text for a picture, as an admin request carries it. */
export interface PhotoTextInput {
  alt?: string | null
  caption?: string | null
}

/**
 * What to store for one language of a picture, or null when there is nothing
 * to store (no row yet, and nothing given).
 *
 * - The description (`caption`) is trimmed, and NULL when empty.
 * - A language that arrives with no text at all while a row exists clears that
 *   row's description: the admin API drops an Akan tab left empty, so this is
 *   how an Akan description is removed.
 * - `alt` is NOT NULL and no longer asked for: a request that leaves it out
 *   keeps what is stored, and a new row gets ''.
 */
export function photoTextToStore(
  incoming: PhotoTextInput | null | undefined,
  stored?: { alt: string | null } | null
): { alt: string; caption: string | null } | null {
  const caption = cleanPhotoDescription(incoming?.caption)
  const alt = incoming?.alt ?? stored?.alt ?? ''
  if (!stored && !caption && !alt) return null
  return { alt, caption }
}
