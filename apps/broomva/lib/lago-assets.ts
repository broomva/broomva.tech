/**
 * Blog media paths.
 *
 * Writing, project, and note media is committed under `public/` and served by
 * the Vercel CDN at the path stored in MDX (`/images/...`, `/audio/...`,
 * `/video/...`).
 *
 * `LAGO_ASSET_REWRITE` used to prefix those paths with `/api/assets` whenever
 * `LAGO_URL` was set, which sent production readers through the retired Lago
 * service. The rewrite is a no-op now, including when that env flag is set.
 * `LAGO_URL` itself is unchanged and still configures the memory vault and
 * the other Lago features (see `lib/env-schema.ts`).
 */

/** Return the public CDN path unchanged. */
export function rewriteAssetUrl(path: string): string {
  return path;
}

/** Return rendered HTML with its original asset URLs. */
export function rewriteAssetUrls(html: string): string {
  return html;
}

/** Return markdown with its original asset URLs. */
export function rewriteMarkdownAssets(markdown: string): string {
  return markdown;
}
