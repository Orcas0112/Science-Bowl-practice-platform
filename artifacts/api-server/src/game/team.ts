import type { Facts } from "./achievements";
import { flairView } from "./stats";

export const TEAM_MAX = 15;
export interface MemberRow { id: string; playerId: string; joinedAt: Date; nickname: string; initials: string; color: string; facts: unknown }

/** The member who has been there longest: the creator, or whoever is next when they leave. */
export const leaderOf = <T extends Pick<MemberRow, "id" | "joinedAt">>(members: T[]) =>
  members.reduce<T | undefined>((a, b) => (!a || b.joinedAt < a.joinedAt || (+b.joinedAt === +a.joinedAt && b.id < a.id) ? b : a), undefined);

/** A team as one of its members sees it. No player id leaves here, and names are in alphabetical order, so nobody is ranked. */
export function teamView(team: { name: string; code: string }, members: MemberRow[], playerId: string) {
  const leader = leaderOf(members);
  return {
    name: team.name, code: team.code, leader: leader?.playerId === playerId, max: TEAM_MAX,
    members: [...members].sort((a, b) => a.nickname.localeCompare(b.nickname) || a.id.localeCompare(b.id)).map((m) => ({
      id: m.id, nickname: m.nickname, initials: m.initials, color: m.color, flair: flairView((m.facts as Facts).flair, false),
      you: m.playerId === playerId, leader: m === leader,
    })),
  };
}
