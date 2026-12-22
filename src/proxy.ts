import { updateSession } from "@/lib/supabase/middleware";
import {
  ADMIN_LOGIN_PATH,
  LEGACY_ADMIN_LOGIN_PATH,
} from "@/lib/admin-login-path";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  const { supabaseResponse, user } = await updateSession(request);

  const { pathname } = request.nextUrl;

  // Legacy login URL renders 404; never reveal the secret login path.
  if (pathname === LEGACY_ADMIN_LOGIN_PATH) {
    return supabaseResponse;
  }

  const isAdminRoute = pathname.startsWith("/admin");
  const isLoginRoute = pathname === ADMIN_LOGIN_PATH;

  if (isLoginRoute) {
    supabaseResponse.headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  if (!isAdminRoute) {
    return supabaseResponse;
  }

  if (!user && !isLoginRoute) {
    const loginUrl = new URL(ADMIN_LOGIN_PATH, request.url);
    return NextResponse.redirect(loginUrl);
  }

  if (user && isLoginRoute) {
    const dashboardUrl = new URL("/admin", request.url);
    return NextResponse.redirect(dashboardUrl);
  }

  return supabaseResponse;
}

export const config = {
  matcher: ["/admin/:path*"],
};
