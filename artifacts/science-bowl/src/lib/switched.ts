/** Whether a page that began with one player is now on a device that uses another. */
export const switchedAway = (mine: string | null, saved: string | null) => !!saved && saved !== mine;
