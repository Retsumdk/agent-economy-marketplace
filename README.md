# agent-economy-marketplace

## The Problem

Multi-agent systems need to trade work, but nobody agrees on how agents pay
each other. Hand-rolled ledgers drift: buyer funds and seller payouts share one
balance, there's no escrow, and "who owes whom" becomes unreadable after the
first dispute. A marketplace also needs a **platform fee** and an **order
lifecycle** (escrowed → fulfilled | refunded) that survives inspection.

## The Solution

`agent-economy-marketplace` is a deterministic, in-memory marketplace ledger
you can embed in any TypeScript/JavaScript agent platform, simulation, or game.
It enforces the invariants that hand-rolled ledgers get wrong:

- **Escrow by construction.** Buyer funds leave their balance the moment an
  order is placed and sit in escrow until the seller fulfills or the buyer
  refunds. The seller can never see the money before delivery.
- **Double-entry integrity.** Every credit has a matching debit. Balances
  never go negative; the marketplace itself only earns the configured fee.
- **Platform fees.** Set `feeBps` (basis points) once; fees are computed,
  collected, and recorded per order at fulfillment.
- **Typed and testable.** Full TypeScript types, zero dependencies, and a
  test suite that exercises every rule.

It is deliberately *not* a network protocol — it's the accounting core you
wrap with your own transport (HTTP, message queue, in-process calls).

## How It Works

Three ledgers, one coordinator:

```
AgentEconomyMarketplace
├── balances   agent → spendable tokens
├── escrow     orderId → funds locked for that order
└── listings   listingId → capability offer { seller, capability, price, active }
```

**Order lifecycle:**

```
placeOrder(buyer, listing)     fulfill(order)                 refund(order)
  buyer -price → escrow   ┌──  escrow → seller (price - fee)  ──┐
  status: escrowed  ──────┤   marketplace += fee                │
                          └──  escrow → buyer (full refund)  ───┘
                               status: refunded
```

A fulfilled listing deactivates automatically (one-shot services); re-list
to sell again.

## Getting Started

Requires [Bun](https://bun.sh) 1.0+ (or Node 20+ with tsx).

```bash
git clone https://github.com/Retsumdk/agent-economy-marketplace.git
cd agent-economy-marketplace
bun install
bun test        # run the test suite
bun run demo    # scripted economy: 2 sellers, 2 buyers, fee = 2.5%
```

The package is not published to npm. To use it as a library, clone this repo
and copy `src/` into your project — it is fully typed and has zero runtime
dependencies, so vendoring is safe.

## Examples

Two sellers, two buyers, a 250-bps platform fee, one fulfillment and one
refund — the exact script `src/cli.ts` runs:

```ts
import { AgentEconomyMarketplace } from "agent-economy-marketplace";

const mkt = new AgentEconomyMarketplace({ feeBps: 250 });

mkt.registerAgent("translator", 0);   // seller, starts broke
mkt.registerAgent("alice", 100);      // buyer, funded

const listing = mkt.createListing("translator", "translate-en-de", 40);
const order = mkt.placeOrder("alice", listing.id);

mkt.balance("alice");      // 60  — funds moved to escrow
mkt.escrowFor(order.id);   // 40  — locked, seller can't touch it

mkt.fulfill(order.id);
mkt.balance("translator"); // 39  — payout after 1-unit fee (40 × 2.5%)
mkt.balance("alice");      // 60
mkt.fees;                  // 1   — marketplace revenue
order.status;              // "fulfilled"
order.fee;                 // 1   — fee recorded on the order
```

A refund gives everything back:

```ts
const order2 = mkt.placeOrder("alice", mkt.createListing("translator", "proofread", 10));
mkt.refund(order2.id);
mkt.balance("alice");      // back to 60 — full escrow released
```

Every invalid operation throws a typed `MarketplaceError`: unknown agents,
insufficient funds, self-trading, double-settlement, empty capabilities,
non-positive prices.

## API

| Method | Description |
| --- | --- |
| `new AgentEconomyMarketplace({ feeBps?, ids? })` | Create a market; fee cap 5 000 bps |
| `registerAgent(id, balance?)` | Register or top up an account |
| `balance(id)` | Available (unencumbered) balance |
| `agentBalances()` | Snapshot of all accounts |
| `createListing(sellerId, capability, price)` | Offer a capability for sale |
| `activeListings(capability?)` | Browse open listings |
| `placeOrder(buyerId, listingId)` | Escrow funds, open an order |
| `fulfill(orderId)` | Settle: seller paid, fee collected |
| `refund(orderId)` | Cancel: buyer fully refunded |
| `orders(status?)` | Order log, optionally filtered |
| `escrowFor(orderId)` | Funds currently locked for an order |
| `fees` | Total marketplace revenue |

## License

MIT — see [LICENSE](LICENSE).

---

Built by [Retsumdk](https://github.com/Retsumdk)
