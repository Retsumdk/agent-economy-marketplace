/**
 * agent-economy-marketplace - in-memory agent marketplace with escrow,
 * settlement, and order lifecycle.
 *
 * Not a network protocol: a deterministic ledger you can embed in a
 * simulation, a game, or a single-process agent platform. Every operation is
 * validated, balances never go negative, and buyer funds sit in escrow until
 * the seller fulfills or the buyer refunds.
 */

import { MarketplaceError } from "./types";
import type { Listing, Order, OrderStatus } from "./types";

export { MarketplaceError } from "./types";
export type { Listing, Order, OrderStatus } from "./types";

export class AgentEconomyMarketplace {
  private readonly balances = new Map<string, number>();
  private readonly escrow = new Map<string, number>();
  private readonly listings = new Map<string, Listing>();
  private readonly orderMap = new Map<string, Order>();
  private readonly nextId: () => string;
  private feesCollected = 0;

  constructor(options: { feeBps?: number; ids?: () => string } = {}) {
    if (options.feeBps !== undefined && (options.feeBps < 0 || options.feeBps > 5_000)) {
      throw new MarketplaceError("feeBps must be between 0 and 5000");
    }
    this.feeBps = options.feeBps ?? 0;
    this.nextId = options.ids ?? (() => `id-${++idCounter}`);
  }

  /** Platform fee in basis points (0..5000), applied on fulfillment. */
  readonly feeBps: number;

  /** Total fees collected by settled orders. */
  get fees(): number {
    return this.feesCollected;
  }

  // ---- accounts ------------------------------------------------------------

  /** Registers (or tops up) an agent account. Balance must be >= 0. */
  registerAgent(agentId: string, balance = 0): void {
    if (balance < 0) throw new MarketplaceError("Balance cannot be negative");
    this.balances.set(agentId, (this.balances.get(agentId) ?? 0) + balance);
  }

/** Snapshot of all agent balances, for ledgers/dashboards. */
  agentBalances(): Array<{ id: string; balance: number }> {
    return [...this.balances.entries()].map(([id, balance]) => ({ id, balance }));
  }

  /** Available (unencumbered) balance for an agent. */
  balance(agentId: string): number {
    this.requireAgent(agentId);
    return this.balances.get(agentId)!;
  }

  // ---- listings ------------------------------------------------------------

  /** Lists a capability for sale. Sellers must be registered agents. */
  createListing(sellerId: string, capability: string, price: number): Listing {
    this.requireAgent(sellerId);
    if (!capability.trim()) throw new MarketplaceError("Capability cannot be empty");
    if (price <= 0) throw new MarketplaceError("Price must be positive");
    const listing: Listing = {
      id: this.nextId(),
      sellerId,
      capability,
      price,
      active: true,
    };
    this.listings.set(listing.id, listing);
    return listing;
  }

  getListing(id: string): Listing {
    const listing = this.listings.get(id);
    if (!listing) throw new MarketplaceError(`Unknown listing: ${id}`);
    return listing;
  }

  /** Active listings, optionally filtered by capability. */
  activeListings(capability?: string): Listing[] {
    return [...this.listings.values()].filter(
      (l) => l.active && (capability === undefined || l.capability === capability),
    );
  }

  // ---- orders ------------------------------------------------------------

  /**
   * Places an order against an active listing. Buyer funds move into escrow
   * immediately; the seller cannot touch them until fulfillment.
   */
  placeOrder(buyerId: string, listingId: string): Order {
    this.requireAgent(buyerId);
    const listing = this.listings.get(listingId);
    if (!listing || !listing.active) {
      throw new MarketplaceError(`Listing is not active: ${listingId}`);
    }
    if (listing.sellerId === buyerId) {
      throw new MarketplaceError("Buyer and seller cannot be the same agent");
    }
    const balance = this.balances.get(buyerId)!;
    if (balance < listing.price) {
      throw new MarketplaceError(
        `Insufficient balance: needs ${listing.price}, has ${balance}`,
      );
    }
    const order: Order = {
      id: this.nextId(),
      listingId,
      buyerId,
      sellerId: listing.sellerId,
      amount: listing.price,
      status: "escrowed",
      createdAt: new Date(),
    };
    this.balances.set(buyerId, balance - listing.price);
    this.escrow.set(order.id, listing.price);
    this.orderMap.set(order.id, order);
    return order;
  }

  /** Seller confirms delivery; escrow pays out minus the platform fee. */
  fulfill(orderId: string): Order {
    const order = this.requireEscrowed(orderId, "fulfilled");
    const escrowed = this.escrow.get(orderId)!;
    const fee = Math.floor((escrowed * this.feeBps) / 10_000);
    this.balances.set(
      order.sellerId,
      (this.balances.get(order.sellerId) ?? 0) + escrowed - fee,
    );
    this.feesCollected += fee;
    order.fee = fee;
    this.escrow.delete(orderId);
    this.listings.get(order.listingId)!.active = false;
    return this.close(order, "fulfilled");
  }

  /** Buyer cancels an escrowed order; the full amount returns to the buyer. */
  refund(orderId: string): Order {
    const order = this.requireEscrowed(orderId, "refunded");
    const escrowed = this.escrow.get(orderId)!;
    this.balances.set(order.buyerId, this.balances.get(order.buyerId)! + escrowed);
    this.escrow.delete(orderId);
    return this.close(order, "refunded");
  }

  /** All orders, optionally filtered by status. */
  orders(status?: OrderStatus): Order[] {
    const all = [...this.orderMap.values()];
    return status ? all.filter((o) => o.status === status) : all;
  }

  /** Funds held in escrow for a given order (0 once settled). */
  escrowFor(orderId: string): number {
    return this.escrow.get(orderId) ?? 0;
  }

  // ---- internals ------------------------------------------------------------

  private requireAgent(agentId: string): void {
    if (!this.balances.has(agentId)) {
      throw new MarketplaceError(`Unknown agent: ${agentId}`);
    }
  }

  private requireEscrowed(orderId: string, action: string): Order {
    const order = this.orderMap.get(orderId);
    if (!order) throw new MarketplaceError(`Unknown order: ${orderId}`);
    if (order.status !== "escrowed") {
      throw new MarketplaceError(
        `Order ${orderId} is ${order.status}; only escrowed orders can be ${action}`,
      );
    }
    return order;
  }

  private close(order: Order, status: OrderStatus): Order {
    order.status = status;
    return order;
  }
}

let idCounter = 0;
