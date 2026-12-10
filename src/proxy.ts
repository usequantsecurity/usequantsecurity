import { NextResponse, type NextRequest } from "next/server";
import { BRAND, DOMAIN_LIVE } from "@/config/brand";

/*
 * Keeps *.vercel.app from competing with the real domain in search results:
 * the production deployment's vercel.app host redirects to the domain, and
 * preview deployments are marked noindex. Until DOMAIN_LIVE is true the production vercel.app host is
 * served as is (also noindex), because the domain does not resolve yet.
 */
export function proxy(request: NextRequest) {
  // "/index" is the public URL of the exposure index; Next.js treats a page folder named "index" as "/", so the page lives
  // in app/exposure and this path is rewritten to it.
  if (request.nextUrl.pathname === "/index") {
    const r = NextResponse.rewrite(new URL(`/exposure${request.nextUrl.search}`, request.url));
    if ((request.headers.get("host") ?? "").toLowerCase().endsWith(".vercel.app")) r.headers.set("X-Robots-Tag", "noindex");
    return r;
  }
  // The page folder's own path is not a second public URL: /exposure answers 308 to /index (the rewrite above is internal
  // and does not pass through here again).
  if (request.nextUrl.pathname === "/exposure") {
    return NextResponse.redirect(new URL(`/index${request.nextUrl.search}`, request.url), 308);
  }
  const host = (request.headers.get("host") ?? "").toLowerCase();
  // Host fixed to the brand domain; the path is assigned, never parsed as a URL, so "//other.host" stays a path.
  const toBrand = () => {
    const url = new URL(BRAND.url);
    url.pathname = request.nextUrl.pathname;
    url.search = request.nextUrl.search;
    return NextResponse.redirect(url, 308);
  };
  if (host === `www.${BRAND.domain}`) return toBrand();
  if (!host.endsWith(".vercel.app")) return NextResponse.next();
  if (DOMAIN_LIVE && process.env.VERCEL_ENV === "production") return toBrand();
  const response = NextResponse.next();
  response.headers.set("X-Robots-Tag", "noindex");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
