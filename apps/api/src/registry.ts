import { AnchorRegistry, RegistryReader, StatusRegistry, TrustRegistry, CREDENTIAL_TYPES } from "@trustseal/verify";
import { createWalletClient, http, parseEventLogs, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { config, type Deployment } from "./config";
import { audit, getMeta, one, q, setMeta } from "./db";

export let deployment: Deployment;
export let chain: RegistryReader;
export function connect(d: Deployment) {
  deployment = d;
  chain = RegistryReader.connect({ chainId: config.chainId, rpcUrl: config.rpcUrl, addresses: d.addresses });
  events = [];
  nextBlock = BigInt(d.block);
}
/** Pick up where the last run stopped instead of reading the chain from the first block again. */
export async function loadEvents() {
  const at = await getMeta(`cursor:${deployment.deploymentId}`);
  if (!at) return void (await q("delete from chain_events"));
  events = (await q("select data from chain_events order by block, idx")).map((r) => r.data as ChainEvent);
  nextBlock = BigInt(at);
}
export type ChainEvent = { name: string; contract: string; args: Record<string, any>; block: number; time: number; tx: Hex; index: number };
let events: ChainEvent[] = [];
let nextBlock = 0n;
let syncedAt = 0;
export const lastSync = () => syncedAt;
let running: Promise<void> | null = null;
const abis = [...TrustRegistry.abi, ...AnchorRegistry.abi, ...StatusRegistry.abi];
const blockTimes = new Map<bigint, number>();

async function pull() {
  const head = (await chain.client.getBlockNumber({ cacheTime: 0 })) - BigInt(config.confirmations);
  const { trustRegistry, anchorRegistry, statusRegistry } = deployment.addresses;
  while (nextBlock <= head) {
    const to = nextBlock + 1999n < head ? nextBlock + 1999n : head; // public RPCs cap the range of one query
    const logs = await chain.client.getLogs({ address: [trustRegistry, anchorRegistry, statusRegistry], fromBlock: nextBlock, toBlock: to });
    const fresh: ChainEvent[] = [];
    for (const l of parseEventLogs({ abi: abis, logs })) {
      if (!blockTimes.has(l.blockNumber)) blockTimes.set(l.blockNumber, Number((await chain.client.getBlock({ blockNumber: l.blockNumber })).timestamp));
      const args = Object.fromEntries(Object.entries(l.args as object).map(([k, v]) => [k, typeof v === "bigint" ? Number(v) : v]));
      fresh.push({ name: l.eventName, contract: l.address, args, block: Number(l.blockNumber), time: blockTimes.get(l.blockNumber)!, tx: l.transactionHash, index: l.logIndex });
    }
    for (const e of fresh) await apply(e);
    for (const e of fresh) await q("insert into chain_events values ($1,$2,$3) on conflict do nothing", [e.block, e.index, JSON.stringify(e)]);
    await setMeta(`cursor:${deployment.deploymentId}`, String(to + 1n));
    events.push(...fresh);
    blockTimes.clear();
    nextBlock = to + 1n;
  }
}
/** Bring the event cache up to date. The database only mirrors the chain; the chain always wins. */
export async function sync() {
  if (!running && Date.now() - syncedAt < config.syncEveryMs) return; // public RPC services limit how often we may ask
  running ??= pull().then(() => { syncedAt = Date.now(); }).finally(() => (running = null));
  await running;
}
export const allEvents = () => events;

async function apply(e: ChainEvent) {
  if (e.name === "IssuerAuthorized") {
    await q("update applications a set status='approved' from orgs o where a.org_id=o.id and o.issuer_id=$1 and a.status='submitted'", [e.args.issuerId]);
  } else if (e.name === "BatchAnchored") {
    const b = await one("select * from batches where issuer_id=$1 and root=$2 and chain_batch_id is null", [e.args.issuerId, e.args.root]);
    if (!b) return;
    await q("update batches set chain_batch_id=$2, tx_hash=$3, anchored_at=to_timestamp($4) where id=$1", [b.id, e.args.batchId, e.tx, e.time]);
    for (const r of b.records as { id: string; proof: Hex[] }[])
      await q("update credentials set state='anchored', batch_id=$2, proof=$3 where id=$1 and state='signed'", [r.id, b.id, JSON.stringify(r.proof)]);
    await audit("chain", "batch.anchored", e.args.issuerId, { batchId: e.args.batchId, tx: e.tx, count: b.records.length });
  }
}
/** Signing keys usable right now: held here, not frozen, and open on-chain. Newest first. */
export async function activeKeys(issuerId: Hex) {
  const held = await q("select * from issuer_keys where issuer_id=$1 and not frozen", [issuerId]);
  const on = (await chain.getKeys(issuerId)).filter((k) => !k.validUntil && !k.compromisedAt).reverse();
  return on.flatMap((k) => held.filter((h) => h.key_id === k.keyId));
}
/** Which credential types the issuer may issue now. */
export async function scopesOf(issuerId: Hex) {
  const t = Math.floor(Date.now() / 1000) + 5;
  const flags = await Promise.all(CREDENTIAL_TYPES.map((c) => chain.isInScopeAt(issuerId, c.schemaId, t)));
  return CREDENTIAL_TYPES.filter((_, i) => flags[i]).map((c) => c.name);
}

export function wallet(key: Hex) {
  const account = privateKeyToAccount(key);
  return { account, client: createWalletClient({ account, transport: http(config.rpcUrl) }) };
}
export async function send(key: Hex, t: { to?: Hex; data: Hex }) {
  const { client } = wallet(key);
  const hash = await client.sendTransaction({ ...t, chain: null } as any);
  const r = await chainClientReceipt(hash);
  if (r.status !== "success") throw new Error(`Transaction ${hash} reverted`);
  return r;
}
const chainClientReceipt = (hash: Hex) => RegistryReader.connect({ chainId: config.chainId, rpcUrl: config.rpcUrl, addresses: {} as any }).client.waitForTransactionReceipt({ hash, pollingInterval: config.chainId === 31337 ? 100 : 2000 });
