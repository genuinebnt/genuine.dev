/** Brand shown in the tab, OG tags, feeds and manifest until the owner sets one in Settings > Site. */
export const DEFAULT_BRAND = "Genuine's blog";

/** Browser-tab title for a page, matching the root layout's `%s · brand` template. */
export function pageTitle(page: string, brand: string = DEFAULT_BRAND): string {
  return `${page} · ${brand}`;
}

/** Root-layout title config: pages without their own title show the brand, the rest `<Page> · brand`. */
export function titleTemplate(brand: string) {
  return { default: brand, template: `%s · ${brand}` };
}
