const RIGHT_TO_LEFT_LANGUAGES = new Set(["ar", "fa", "he", "ur", "ps", "sd", "ug", "yi", "dv"]);

/** Text direction for a BCP 47 language tag, for the `dir` attribute: `ar-EG` reads right to left, `en-GB` left to right. */
export function textDirection(languageTag: string): "ltr" | "rtl" {
  const primaryLanguage = languageTag.split("-")[0]?.toLowerCase() ?? "";
  return RIGHT_TO_LEFT_LANGUAGES.has(primaryLanguage) ? "rtl" : "ltr";
}
