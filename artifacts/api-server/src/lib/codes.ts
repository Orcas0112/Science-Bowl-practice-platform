import { randomInt } from "node:crypto";

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // without the ones that look alike
/** What friends type to join a room or a team. */
export const joinCode = () => Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
