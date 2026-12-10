import { infoPath, isInfoSlug } from "./lib/info-routes";
import { NextResponse, type NextRequest } from "next/server";

// Normalize UI URLs. Protected routes still authorize independently.
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const [, locale, page, ...rest] = path.split("/");
  const target = request.nextUrl.clone();
  if ((locale === "en" || locale === "bn") && page && !rest.length && isInfoSlug(page)) {
    target.pathname = `/${locale}/${infoPath(page)}`;
    return NextResponse.redirect(target, 308);
  }
  if (locale === "en" || (locale === "bn" && page === "info")) return NextResponse.next();
  if (locale === "bn") {
    target.pathname = path.replace(/^\/bn(?=\/|$)/, "/en");
    return NextResponse.redirect(target, 308);
  }
  target.pathname = `/en${path === "/" ? "" : path}`;
  return NextResponse.redirect(target);
}
export const config = {
  matcher: ["/bn/:path*", "/((?!api|_next|images|favicon.ico|icon.svg|.*\\..*).*)"],
};
