import { NextRequest, NextResponse } from "next/server";
import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

const intlMiddleware = createMiddleware(routing);

// The form pages (/f/<id>, and /register/<form> from before short IDs) are open to everyone
const isFormPath = (p: string) => /^\/(f|register)(\/|$)/.test(p);
const publicRoutes = ["/", "/login", "/forgot-password"];

// The sign-in cookie; a long one is split in parts (".0", ".1"), so only the start is compared
const SESSION_COOKIES = [
  "next-auth.session-token",
  "__Secure-next-auth.session-token",
  "authjs.session-token",
  "__Secure-authjs.session-token",
];

export default function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const locale = routing.locales.find((l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`)) ?? routing.defaultLocale;

  // Strip the locale prefix and any trailing slash so "/en/login/" matches "/login"
  const path = pathname.replace(new RegExp(`^/${locale}(?=/|$)`), "").replace(/\/+$/, "") || "/";

  const isPublic = publicRoutes.includes(path) || isFormPath(path);
  const hasSession = req.cookies.getAll().some((c) => SESSION_COOKIES.some((name) => c.name.startsWith(name)));

  // Not signed in: every other address, admin pages too, is "page not found". Nothing sends a
  // visitor to the login page; staff open /login themselves. (/<locale> is the not-found page.)
  if (!isPublic && !hasSession) {
    return NextResponse.rewrite(new URL(`/${locale}`, req.url));
  }

  return intlMiddleware(req);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api|.*\\..*).*)",
    // Pages with a dot in the address too (/en/forms/a.b); no files are served under these
    "/(en|am)/:path*",
  ],
};
