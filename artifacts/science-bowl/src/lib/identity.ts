import { setAuthTokenGetter } from "@workspace/api-client-react";

const KEY = "sb.playerId";
/** This browser's player. The id works like a password: the server opens a practice session only for the player who began it. */
export const savedId = () => localStorage.getItem(KEY);
export const saveId = (id: string) => localStorage.setItem(KEY, id);
export const forgetId = () => localStorage.removeItem(KEY);

setAuthTokenGetter(savedId);
