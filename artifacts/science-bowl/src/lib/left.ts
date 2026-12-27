/** How many heard questions to offer: up to 5, and only when fewer than 5 new ones are left. */
export const heardOffer = (fresh: number, heard: number) => (fresh < 5 ? Math.min(5, heard) : 0);
