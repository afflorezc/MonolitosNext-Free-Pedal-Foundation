import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getSupabasePublicConfig } from "@/lib/env";
import { isE2EPreviewRequest } from "@/lib/e2e-preview";
import type { Database } from "@/lib/supabase/types";

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (pathname === "/e2e-preview" || pathname.startsWith("/e2e-preview/")) {
    if (!isE2EPreviewRequest(request)) return new NextResponse(null, { status: 404 });
  }

  const response = NextResponse.next();

  try {
    const { url, anonKey } = getSupabasePublicConfig();
    const supabase = createServerClient<Database>(url, anonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    });

    await supabase.auth.getUser();
  } catch {
    // Missing configuration must not prevent the public shell from rendering.
    // Protected pages and Route Handlers still validate through the DAL.
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2?)$).*)"],
};
