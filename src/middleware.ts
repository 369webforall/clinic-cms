import { NextResponse } from "next/server";
import NextAuth from "next-auth";
import authConfig from "@/lib/auth.config";

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const isLoggedIn = !!req.auth;
  const path = req.nextUrl.pathname;
  const isProtected =
    path.startsWith("/frontdesk") ||
    path.startsWith("/doctor") ||
    path.startsWith("/lab") ||
    path.startsWith("/pharmacy") ||
    path.startsWith("/billing") ||
    path.startsWith("/admin") ||
    path.startsWith("/print") ||
    path.startsWith("/account");

  if (isProtected && !isLoggedIn) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.next();
});

export const config = {
  matcher: [
    "/login",
    "/frontdesk/:path*",
    "/doctor/:path*",
    "/lab/:path*",
    "/pharmacy/:path*",
    "/billing/:path*",
    "/admin/:path*",
    "/print/:path*",
    "/account/:path*",
  ],
};
