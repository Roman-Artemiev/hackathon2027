export type GrinchFont = "bricolage" | "unbounded" | "fraunces" | "gluten" | "shrikhand";

export type GrinchMeta = {
  /** Short name of the version, 1 to 3 words. */
  name: string;
  /** One sentence on the drawing style, plain words, no em dashes. */
  style: string;
  /** CSS `background` value for the tile behind the illustration. */
  bg: string;
  /** Wordmark color on that background. */
  ink: string;
  /** Wordmark typeface, one of the fonts loaded by app/logo/page.tsx. */
  font: GrinchFont;
};
