export type AccountActor = {
  role: "admin" | "owner";
  accountId: string | null;
};

export function canAccessAccount(actor: AccountActor, targetAccountId: string): boolean {
  if (actor.role === "admin") return true;
  return actor.accountId !== null && actor.accountId === targetAccountId;
}
