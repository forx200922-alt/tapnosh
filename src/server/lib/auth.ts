import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { username } from "better-auth/plugins";
import { drizzle } from "drizzle-orm/d1";
import { createUlid } from "../../shared/ids";
import { authSchema } from "./auth-schema";

export type AuthEnvironment = Pick<Env, "DB" | "BETTER_AUTH_SECRET"> & Pick<Env, "BASE_URL">;

export function createAuth(environment: AuthEnvironment) {
  const db = drizzle(environment.DB, { schema: authSchema });

  return betterAuth({
    appName: "Tapnosh",
    baseURL: environment.BASE_URL || undefined,
    secret: environment.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, { provider: "sqlite", schema: authSchema }),
    emailAndPassword: {
      enabled: true,
      autoSignIn: false,
      minPasswordLength: 10,
    },
    plugins: [username({ displayUsername: false })],
    disabledPaths: ["/sign-up/email", "/is-username-available"],
    user: {
      additionalFields: {
        role: { type: "string", required: false, defaultValue: "owner", input: false },
        accountId: { type: "string", required: false, input: false },
        mustChangePassword: { type: "boolean", required: false, defaultValue: false, input: false },
      },
    },
    advanced: {
      database: { generateId: () => createUlid() },
      defaultCookieAttributes: {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
      },
    },
  });
}
