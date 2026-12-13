import { infoPath, isInfoSlug } from "./lib/info-routes";
import { NextResponse, type NextRequest } from "next/server";

// Normalize UI URLs. Protected routes still authorize independently.
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const [, first, ...segments] = path.split("/");
  const target = request.nextUrl.clone();
  if (first === "en" || first === "bn") {
    const clean = segments.filter(Boolean);
    const destination = clean.join("/");
    target.pathname = clean.length === 1 && isInfoSlug(destination)
      ? `/${infoPath(destination)}`
      : `/${destination}`;
    return NextResponse.redirect(target, 308);
  }
  if (segments.length === 0 && isInfoSlug(first)) {
    target.pathname = `/${infoPath(first)}`;
    return NextResponse.redirect(target, 308);
  }
  return NextResponse.next();
}
export const config = {
  matcher: ["/en/:path*", "/bn/:path*", "/((?!api|_next|images|favicon.ico|icon.svg|.*\\..*).*)"],
};
