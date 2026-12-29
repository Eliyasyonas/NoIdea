import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  // The rewrite proxy forwards the browser's Origin to the backend, whose CORS allowlist
  // only covers direct browser origins; strip it on this server-to-server hop.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete("origin");
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: "/api/:path*",
};
