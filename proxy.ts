import { NextResponse, type NextRequest } from "next/server";

// Normalize UI URLs. Protected routes still authorize independently.
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (/^\/en(?:\/|$)/.test(path)) return NextResponse.next();
  const target = request.nextUrl.clone();
  if (/^\/bn(?:\/|$)/.test(path)) {
    target.pathname = path.replace(/^\/bn(?=\/|$)/, "/en");
    return NextResponse.redirect(target, 308);
  }
  target.pathname = `/en${path === "/" ? "" : path}`;
  return NextResponse.redirect(target);
}
export const config = {
  matcher: ["/bn/:path*", "/((?!api|_next|images|favicon.ico|icon.svg|.*\\..*).*)"],
};
