export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function mayClaim(
  member: { email: string; userId: string | null; revokedAt: Date | null },
  user: { emailVerified: boolean; email: string; id: string },
) {
  return (
    user.emailVerified &&
    !member.revokedAt &&
    (!member.userId || member.userId === user.id) &&
    member.email === user.email.trim().toLowerCase()
  );
}
export function streamCursor(lastId: string | undefined, after: string | undefined) {
  const value = lastId || after || "0";
  return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : null;
}
export { options } from "./blocks";
export { blocks as arenaBlocks, stadiumLayout } from "./stadium";
