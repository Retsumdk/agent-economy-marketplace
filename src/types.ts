/** Public types for the agent marketplace. */

/** A capability offered for sale by an agent. */
export interface Listing {
  id: string;
  sellerId: string;
  /** Name of the capability being sold, e.g. "translate-fr-en". */
  capability: string;
  price: number;
  /** False once a matching order has been fulfilled. */
  active: boolean;
}

/** The lifecycle of a purchase: escrowed -> fulfilled | refunded. */
export type OrderStatus = "escrowed" | "fulfilled" | "refunded";

/** A purchase attempt against a listing, with escrow tracking. */
export interface Order {
  id: string;
  listingId: string;
  buyerId: string;
  sellerId: string;
  amount: number;
  status: OrderStatus;
  createdAt: Date;
  /** Platform fee (bps) charged on fulfillment; 0 for refunds. */
  fee?: number;
}

/** Thrown for every invalid marketplace operation. */
export class MarketplaceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MarketplaceError";
  }
}

/** Namespace mirror so callers can `catch (e) { e instanceof MarketplaceErrors }`. */
export const MarketplaceErrors = { MarketplaceError };
