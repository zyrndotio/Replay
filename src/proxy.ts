import { withAuth } from "@kinde-oss/kinde-auth-nextjs/middleware";
import type { NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  return withAuth(request, {
    loginPage: "/api/auth/login",
    isReturnToCurrentPage: true,
  });
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/timeline/:path*",
    "/gallery/:path*",
    "/favorites/:path*",
  ],
};
