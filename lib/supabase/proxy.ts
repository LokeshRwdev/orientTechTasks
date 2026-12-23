import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";
import { getSupabasePublishableKey } from "@/lib/supabase/env";

const PUBLIC_PATHS = ["/login", "/reset-password", "/auth/callback", "/auth/signout"];
// These pages verify the user and active profile in requireAuth() before
// rendering any workspace data. Settings and roles have extra guards below.
const WORKSPACE_PATH = /^\/(dashboard|tasks|people|events|notes)(?:\/|$)/;

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  // Browsers fetch the manifest and service worker outside the authenticated
  // page flow. Redirecting these requests to /login makes the PWA un-installable.
  if (
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js" ||
    pathname === "/offline.html"
  ) {
    return NextResponse.next({ request });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = getSupabasePublishableKey();

  // Allow rendering a helpful configuration screen if env vars are not set yet
  if (!url || !publishableKey) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
      },
    },
  });

  const isPublicPath = PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
  const isApiRoute = pathname.startsWith("/api/");

  // Refresh expiring cookies, but let the static shell and route prefetches
  // proceed without waiting for Auth. Never trust identity from getSession().
  if (WORKSPACE_PATH.test(pathname) || /^\/api\/tasks\/[^/]+$/.test(pathname)) {
    const { data } = await supabase.auth.getSession();
    if (data.session || isApiRoute) return supabaseResponse;
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && !isPublicPath && !isApiRoute) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (user && (pathname === "/login" || pathname === "/")) {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/dashboard";
    dashboardUrl.search = "";
    return NextResponse.redirect(dashboardUrl);
  }

  // Role-based route guard: only Admin / Manager / Team Lead / Member / Viewer checks
  if (user && (pathname.startsWith("/settings") || pathname.startsWith("/roles"))) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("status, role:roles(slug)")
      .eq("id", user.id)
      .single();

    const roleObj = Array.isArray(profile?.role) ? profile.role[0] : profile?.role;
    const slug = roleObj?.slug;

    if (profile?.status === "inactive") {
      await supabase.auth.signOut();
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("error", "inactive");
      return NextResponse.redirect(loginUrl);
    }

    // Viewers cannot access workspace settings admin page
    if (pathname.startsWith("/settings") && slug === "viewer") {
      const dashUrl = request.nextUrl.clone();
      dashUrl.pathname = "/dashboard";
      return NextResponse.redirect(dashUrl);
    }
  }

  return supabaseResponse;
}
