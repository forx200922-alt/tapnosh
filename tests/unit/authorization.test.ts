import { describe, expect, it } from "vitest";
import { canAccessAccount } from "../../src/server/lib/authorization";

describe("account ownership scope", () => {
  it("allows an owner to access only the session account", () => {
    expect(canAccessAccount({ role: "owner", accountId: "account-a" }, "account-a")).toBe(true);
    expect(canAccessAccount({ role: "owner", accountId: "account-a" }, "account-b")).toBe(false);
  });

  it("does not grant owners with no account access to an account", () => {
    expect(canAccessAccount({ role: "owner", accountId: null }, "account-a")).toBe(false);
  });

  it("allows an admin to manage any account", () => {
    expect(canAccessAccount({ role: "admin", accountId: null }, "account-a")).toBe(true);
  });
});
