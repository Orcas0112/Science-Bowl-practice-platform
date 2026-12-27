/** The browser sends its player's id with every request. A page opened before that was so sends none, and needs a reload. */
export function whoAsks(ownerId: string, authorization: string | undefined): "owner" | "other" | "unknown" {
  const sent = authorization?.match(/^Bearer (\S+)$/i)?.[1];
  return !sent ? "unknown" : sent === ownerId ? "owner" : "other";
}
