import type { NextAuthConfig } from "next-auth";

/** Route prefixes that require a signed-in user. */
export const PROTECTED_PREFIXES = [
  "/dashboard",
  "/expenses",
  "/categories",
  "/budgets",
  "/reports",
  "/notifications",
  "/settings",
  "/design-system",
  "/admin",
];

export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

/**
 * Database-free configuration shared by the proxy (optimistic route checks)
 * and the full Auth.js instance. The authoritative checks happen on the server
 * in `src/server/auth/session.ts`, which re-reads the user from the database.
 */
export const authConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE, updateAge: 60 * 60 * 24 },
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const isProtected = PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
      if (!isProtected) return true;
      return Boolean(auth?.user?.id);
    },
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.role = user.role;
        token.sessionVersion = user.sessionVersion;
      }
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      session.user.role = token.role;
      session.user.sessionVersion = token.sessionVersion;
      return session;
    },
  },
} satisfies NextAuthConfig;
