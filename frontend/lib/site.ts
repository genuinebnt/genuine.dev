/** The public origin, for canonical URLs and social cards. Production builds always set it
 *  (the Dockerfile refuses to build without it); local development falls back to the dev server. */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
