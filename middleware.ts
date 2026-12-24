import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { desktopFromMetadata, isAppPath, memberIdFromMetadata } from "@/lib/auth/access";
import { isAllowedAdminEmail } from "@/lib/auth/allowlist";

function isPublicPath(pathname: string) {
  // /q, /j and /i are the client views of a quote, job and invoice (Preview as Client).
  // /invite is where a team member creates their login; the link itself is signed.
  // /api/cron/ is called by Vercel Cron and checks CRON_SECRET itself.
  // /api/track receives positions from the crew's tracking app, which has a token and no login.
  return (
    pathname === "/login" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/api/track" ||
    ["/r/", "/q/", "/j/", "/i/", "/invite/", "/api/cron/"].some((prefix) => pathname.startsWith(prefix))
  );
}

function withSessionCookies(from: NextResponse, to: NextResponse) {
  for (const cookie of from.cookies.getAll()) {
    to.cookies.set(cookie);
  }
  return to;
}

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const pathname = request.nextUrl.pathname;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key || !process.env.ADMIN_EMAIL?.trim()) {
    if (isPublicPath(pathname)) return response;
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = "";
    login.searchParams.set("error", "config");
    return NextResponse.redirect(login);
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  const user = data.user;
  const admin = isAllowedAdminEmail(user?.email);
  // The crew uses the mobile app only: every admin page, action and API stays closed to them.
  // The owner and admins also open the desktop.
  const member = !admin && memberIdFromMetadata(user?.app_metadata) !== null;

  if (user && !admin && !member) {
    await supabase.auth.signOut();
  }

  if (!user || (!admin && !member)) {
    if (isPublicPath(pathname)) return response;
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = "";
    const next = pathname + request.nextUrl.search;
    if (next !== "/") login.searchParams.set("next", next);
    return withSessionCookies(response, NextResponse.redirect(login));
  }

  if (pathname === "/login") {
    // A member whose access was removed is sent here by requireMember: let them see why.
    if (member && request.nextUrl.searchParams.get("error") === "access") return response;
    return withSessionCookies(response, NextResponse.redirect(new URL(admin ? "/" : "/app", request.url)));
  }

  if (member && !desktopFromMetadata(user?.app_metadata) && !isAppPath(pathname) && !isPublicPath(pathname)) {
    return withSessionCookies(response, NextResponse.redirect(new URL("/app", request.url)));
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
