export const MIN_GUESTS_DEFAULT = 200;
export const GUEST_PRESETS = [200, 300, 400, 500, 1000];

export interface Estimate {
  guests: number;
  pricePerHead: number;
  total: number;
  belowMinimum: boolean;
  minGuests: number;
}

/** Estimated total = guests × price per head. Never changes the guest count the customer entered. */
export function estimate(pricePerHead: number, guests: number, minGuests = MIN_GUESTS_DEFAULT): Estimate {
  const g = Number.isFinite(guests) && guests > 0 ? Math.floor(guests) : 0;
  return { guests: g, pricePerHead, total: g * pricePerHead, belowMinimum: g > 0 && g < minGuests, minGuests };
}
