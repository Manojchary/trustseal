import { randomUUID } from "node:crypto";
import { AnchorRegistry, StatusRegistry, TrustRegistry } from "@trustseal/verify";
import { createPublicClient, encodeDeployData, formatEther, getAddress, http, isAddress, type Hex } from "viem";
import { config, DEMO, DEMO_KEYS, loadDeployment, saveDeployment, type Deployment } from "./config";
import { send, wallet } from "./registry";

export async function deploy(key: Hex, council: Hex[], threshold: number, ttl: number, timelock: number): Promise<Deployment> {
  const put = async (data: Hex) => { const r = await send(key, { data }); return { address: r.contractAddress! as Hex, block: Number(r.blockNumber) }; };
  const tr = await put(encodeDeployData({ abi: TrustRegistry.abi, bytecode: TrustRegistry.bytecode, args: [council, threshold, BigInt(ttl), BigInt(timelock)] }));
  const ar = await put(encodeDeployData({ abi: AnchorRegistry.abi, bytecode: AnchorRegistry.bytecode, args: [tr.address] }));
  const sr = await put(encodeDeployData({ abi: StatusRegistry.abi, bytecode: StatusRegistry.bytecode, args: [tr.address] }));
  const d = { deploymentId: randomUUID(), chainId: config.chainId, block: tr.block, addresses: { trustRegistry: tr.address, anchorRegistry: ar.address, statusRegistry: sr.address } };
  saveDeployment(d);
  return d;
}
export const deployDemo = () => deploy(DEMO_KEYS[0], [1, 2, 3].map((i) => wallet(DEMO_KEYS[i]).account.address), 2, 86_400, 120);

if (process.argv[1]?.endsWith("deploy.ts")) {
  try {
    if (DEMO) throw new Error("Set RPC_URL and CHAIN_ID in .env first. The local chain deploys by itself with `npm run dev`.");
    if (loadDeployment() && !process.argv.includes("--again")) throw new Error(`deployments/${config.chainId}.json already exists. Deploying again creates a separate, empty registry. If you want that, run: npm run deploy -- --again`);
    const council = (process.env.COUNCIL_ADDRESSES ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    const key = process.env.DEPLOYER_PRIVATE_KEY as Hex;
    if (!/^0x[0-9a-fA-F]{64}$/.test(key ?? "")) throw new Error("Set DEPLOYER_PRIVATE_KEY in .env (0x followed by 64 characters). Use a testnet-only key.");
    if (council.length < 3 || new Set(council.map((c) => c.toLowerCase())).size !== council.length || !council.every((c) => isAddress(c))) throw new Error("Set COUNCIL_ADDRESSES in .env to at least three different wallet addresses, separated by commas.");
    if (DEMO_KEYS.some((k) => k === key || council.some((c) => c.toLowerCase() === wallet(k).account.address.toLowerCase()))) throw new Error("Those are public test keys. Anyone could control the registry. Use your own wallets.");
    const client = createPublicClient({ transport: http(config.rpcUrl) }), account = wallet(key).account.address;
    const onChain = await client.getChainId();
    if (onChain !== config.chainId) throw new Error(`RPC_URL is for chain ${onChain}, but CHAIN_ID is ${config.chainId}.`);
    const balance = await client.getBalance({ address: account });
    if (!balance) throw new Error(`The deployer wallet ${account} has no test funds on chain ${onChain}. Use a faucet first.`);
    console.log(`Deploying from ${account} (balance ${formatEther(balance)}) to chain ${onChain}…`);
    const d = await deploy(key, council.map((c) => getAddress(c)), 2, 7 * 86_400, 2 * 86_400);
    console.log(`\nDone. Saved to deployments/${config.chainId}.json; keep that file with the project.\n`, d.addresses, `\nCost: ${formatEther(balance - (await client.getBalance({ address: account })))}`);
  } catch (e: any) { console.error(`\nNot deployed. ${e?.shortMessage ?? e?.message}\n`); process.exit(1); }
}
