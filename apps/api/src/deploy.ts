import { randomUUID } from "node:crypto";
import { AnchorRegistry, StatusRegistry, TrustRegistry } from "@trustseal/verify";
import { encodeDeployData, type Hex } from "viem";
import { config, DEMO, DEMO_KEYS, saveDeployment, type Deployment } from "./config";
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
  if (DEMO) throw new Error("Set RPC_URL and CHAIN_ID in .env first. The local chain deploys by itself with `npm run dev`.");
  const council = (process.env.COUNCIL_ADDRESSES ?? "").split(",").map((s) => s.trim()).filter(Boolean) as Hex[];
  const key = process.env.DEPLOYER_PRIVATE_KEY as Hex;
  if (!key || council.length < 3) throw new Error("Set DEPLOYER_PRIVATE_KEY and three COUNCIL_ADDRESSES in .env");
  console.log(await deploy(key, council, 2, 7 * 86_400, 2 * 86_400));
}
