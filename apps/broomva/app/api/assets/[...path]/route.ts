import { type NextRequest, NextResponse } from "next/server";

export const maxDuration = 15;

/**
 * GET /api/assets/[...path]
 *
 * Legacy media URL. These files used to be proxied to Lago; they now live in
 * `public/` and the Vercel CDN serves them at the original path. Redirect
 * there so an old `/api/assets/...` link resolves without calling Lago.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path: pathSegments } = await params;
  const assetPath = `/${pathSegments.join("/")}`;
  // Path segments cannot change the host: `assetPath` is always relative.
  const url = new URL(assetPath, request.url);
  return NextResponse.redirect(url, 302);
}
