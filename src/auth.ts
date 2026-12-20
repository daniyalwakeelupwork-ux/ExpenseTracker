import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "@/auth.config";
import { loginServerSchema } from "@/lib/validation/auth";
import { verifyCredentials } from "@/server/auth/credentials";
import { db } from "@/server/db";

export class AccountLockedError extends CredentialsSignin {
  code = "locked";
}
export class AccountBannedError extends CredentialsSignin {
  code = "banned";
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: { type: "email" }, password: { type: "password" } },
      async authorize(raw) {
        const parsed = loginServerSchema.safeParse(raw);
        if (!parsed.success) return null;

        const result = await verifyCredentials(db, parsed.data.email, parsed.data.password);
        if (!result.ok) {
          if (result.reason === "locked") throw new AccountLockedError();
          if (result.reason === "banned") throw new AccountBannedError();
          return null;
        }
        return result.user;
      },
    }),
  ],
});
