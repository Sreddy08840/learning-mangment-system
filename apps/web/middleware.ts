import { NextRequest, NextResponse } from "next/server";

export function middleware(req: NextRequest) {
  const host = req.headers.get("host") || "";
  const hostname = host.split(":")[0] || "localhost";
  const port = host.includes(":") ? host.split(":")[1] : "";
  const { pathname } = req.nextUrl;

  // Skip Next internals and static assets
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.includes(".")
  ) {
    return NextResponse.next();
  }

  const singlePortal = process.env.AVIGENX_SINGLE_PORTAL === "true";

  // Single-portal deployment (only :3000 exposed): mentor/admin areas are
  // not deployed, so send them to the student login regardless of port.
  if (singlePortal) {
    if (
      pathname === "/mentor" || pathname.startsWith("/mentor/") ||
      pathname === "/admin" || pathname.startsWith("/admin/")
    ) {
      return NextResponse.redirect(new URL("/login", req.url));
    }
    return NextResponse.next();
  }

  // Port 3001: Dedicated Mentor Portal
  if (!singlePortal && port === "3001") {
    if (pathname === "/" || pathname === "/login") {
      return NextResponse.redirect(new URL("/mentor/login", req.url));
    }
    if (pathname.startsWith("/admin") || pathname.startsWith("/student")) {
      return NextResponse.redirect(new URL("/mentor/login", req.url));
    }
    return NextResponse.next();
  }

  // Port 3002: Dedicated Admin Portal
  if (!singlePortal && port === "3002") {
    if (pathname === "/" || pathname === "/login") {
      return NextResponse.redirect(new URL("/admin/login", req.url));
    }
    if (pathname.startsWith("/mentor") || pathname.startsWith("/student")) {
      return NextResponse.redirect(new URL("/admin/login", req.url));
    }
    return NextResponse.next();
  }

  // Port 3000 (Default): Public Home + Student Portal
  if (port === "3000") {
    if (pathname === "/mentor" || pathname.startsWith("/mentor/")) {
      return NextResponse.redirect(`http://${hostname}:3001${pathname === "/mentor" ? "/mentor/login" : pathname}`);
    }
    if (pathname === "/admin" || pathname.startsWith("/admin/")) {
      return NextResponse.redirect(`http://${hostname}:3002${pathname === "/admin" ? "/admin/login" : pathname}`);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
