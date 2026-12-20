import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";

// Optimistic gate: unauthenticated visitors to protected pages are sent to /login.
// Every protected page and action still verifies the user against the database.
export default NextAuth(authConfig).auth;

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/expenses/:path*",
    "/categories/:path*",
    "/budgets/:path*",
    "/reports/:path*",
    "/notifications/:path*",
    "/settings/:path*",
    "/design-system/:path*",
    "/admin/:path*",
  ],
};
