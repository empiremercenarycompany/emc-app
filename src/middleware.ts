import { NextResponse, type NextRequest } from "next/server";
import { wanderlustClosedHtml, wanderlustRequestAllowed } from "@/lib/wanderlust/flag";
import { updateSession } from "@/lib/supabase/update-session";

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path === "/privacy" || path === "/terms") {
    return NextResponse.redirect(`https://empiremercenarycompany.com${path}`, 308);
  }
  if (!wanderlustRequestAllowed(path)) {
    return new NextResponse(wanderlustClosedHtml(), {
      status: 404,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  }
  if (path === "/api/availability") return NextResponse.next();
  return updateSession(request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|fonts/|sw.js).*)"],
};
