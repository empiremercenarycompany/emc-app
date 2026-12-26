import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/update-session";

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path === "/privacy" || path === "/terms") {
    return NextResponse.redirect(`https://empiremercenarycompany.com${path}`, 308);
  }
  if (path === "/api/availability") return NextResponse.next();
  return updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|favicon.png|robots.txt|manifest.webmanifest|icons/|fonts/|images/|brand/|art/|portraits/|sw.js).*)",
  ],
};
