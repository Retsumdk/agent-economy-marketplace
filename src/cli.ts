#!/usr/bin/env bun
/**
 * Demo CLI for agent-economy-marketplace.
 *
 * Runs a scripted economy: two sellers list capabilities, two buyers place
 * orders, one order fulfills, one refunds — then prints the final ledger.
 */

import { AgentEconomyMarketplace } from "./index";

const mkt = new AgentEconomyMarketplace({ feeBps: 250 });

mkt.registerAgent("translator", 0);
mkt.registerAgent("coder", 0);
mkt.registerAgent("alice", 200);
mkt.registerAgent("bob", 80);

const translate = mkt.createListing("translator", "translate", 40);
const summarize = mkt.createListing("coder", "summarize", 25);

console.log(`[list] translator lists translate @ 40  (id ${translate.id})`);
console.log(`[list] coder lists summarize @ 25  (id ${summarize.id})`);

const o1 = mkt.placeOrder("alice", translate.id);
console.log(
  `[buy]  alice orders ${translate.id} for 40 -> escrow ${mkt.escrowFor(o1.id)}`,
);

const o2 = mkt.placeOrder("bob", summarize.id);
const o3 = mkt.placeOrder("bob", translate.id);
console.log(`[buy]  bob orders translate -> escrow ${mkt.escrowFor(o3.id)}`);

console.log(`[fulfill] translator delivers ${o1.id}`);
mkt.fulfill(o1.id);
console.log(
  `[fees]   marketplace fee = ${mkt.fees}, translator payout = ${mkt.balance("translator")}`,
);

console.log(`[refund] bob cancels ${o2.id}`);
mkt.refund(o2.id);

console.log("\n--- final balances ---");
for (const { id, balance } of mkt.agentBalances()) {
  console.log(`  ${id.padEnd(10)} ${balance}`);
}
console.log("\n--- order log ---");
for (const o of mkt.orders()) {
  console.log(`  ${o.id}  ${o.buyerId} -> ${o.listingId}  ${o.status}  fee=${o.fee ?? 0}`);
}
