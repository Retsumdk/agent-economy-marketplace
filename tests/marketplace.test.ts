import { describe, expect, test } from "bun:test";
import { AgentEconomyMarketplace, MarketplaceError } from "../src";

function makeMarketplace(feeBps = 0) {
  const mkt = new AgentEconomyMarketplace({ feeBps });
  mkt.registerAgent("seller", 0);
  mkt.registerAgent("buyer", 100);
  return mkt;
}

describe("accounts", () => {
  test("register and balance", () => {
    const mkt = makeMarketplace();
    expect(mkt.balance("buyer")).toBe(100);
    expect(mkt.balance("seller")).toBe(0);
    expect(() => mkt.balance("ghost")).toThrow(/Unknown agent/);
  });

  test("rejects negative top-up", () => {
    const mkt = makeMarketplace();
    expect(() => mkt.registerAgent("buyer", -5)).toThrow(/negative/);
  });
});

describe("listings", () => {
  test("create and filter", () => {
    const mkt = makeMarketplace();
    const l1 = mkt.createListing("seller", "translate", 10);
    const l2 = mkt.createListing("seller", "summarize", 20);
    expect(mkt.activeListings("translate").map((l) => l.id)).toEqual([l1.id]);
    expect(mkt.activeListings().length).toBe(2);
  });
});

describe("orders and escrow", () => {
  test("full happy path with fee", () => {
    const mkt = makeMarketplace(500);
    const listing = mkt.createListing("seller", "summarize", 40);
    const order = mkt.placeOrder("buyer", listing.id);

    expect(mkt.balance("buyer")).toBe(60);
    expect(mkt.escrowFor(order.id)).toBe(40);
    expect(order.status).toBe("escrowed");

    mkt.fulfill(order.id);
    expect(mkt.balance("seller")).toBe(38); // 40 - 2 fee (5%)
    expect(mkt.balance("buyer")).toBe(60);
    expect(mkt.fees).toBe(2);
    expect(order.status).toBe("fulfilled");
    expect(mkt.getListing(listing.id).active).toBe(false);
  });

  test("refund returns escrow to buyer", () => {
    const mkt = makeMarketplace();
    const listing = mkt.createListing("seller", "summarize", 40);
    const order = mkt.placeOrder("buyer", listing.id);
    expect(mkt.balance("buyer")).toBe(60);
    mkt.refund(order.id);
    expect(mkt.balance("buyer")).toBe(100);
    expect(order.status).toBe("refunded");
  });

  test("self-purchase and insufficiency are rejected", () => {
    const mkt = makeMarketplace();
    const listing = mkt.createListing("seller", "x", 10);
    expect(() => mkt.placeOrder("seller", listing.id)).toThrow(/same agent/);
    mkt.registerAgent("poor", 1);
    expect(() => mkt.placeOrder("poor", listing.id)).toThrow(/Insufficient balance/);
  });

  test("settled orders cannot be settled again", () => {
    const mkt = makeMarketplace();
    const listing = mkt.createListing("seller", "op", 10);
    const order = mkt.placeOrder("buyer", listing.id);
    mkt.fulfill(order.id);
    expect(() => mkt.fulfill(order.id)).toThrow(/only escrowed orders/);
    expect(() => mkt.refund(order.id)).toThrow(/only escrowed orders/);
  });
});
