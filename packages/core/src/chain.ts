import { createPublicClient, http, type Hex, type PublicClient } from "viem";
import { AnchorRegistry, StatusRegistry, TrustRegistry } from "./artifacts";

export type Addresses = { trustRegistry: Hex; anchorRegistry: Hex; statusRegistry: Hex };
export type ChainConfig = { chainId: number; rpcUrl: string; addresses: Addresses };

export const ISSUER_STATUS = ["NONE", "ACTIVE", "SUSPENDED", "REVOKED"] as const;
export type IssuerStatus = (typeof ISSUER_STATUS)[number];
export const ACTIONS = [
  "APPROVE_ISSUER", "ADD_SCOPE", "REMOVE_SCOPE", "SUSPEND_ISSUER", "REINSTATE_ISSUER", "REVOKE_ISSUER",
  "COMPROMISE_KEY", "ROTATE_ADMIN", "ADD_COUNCIL_MEMBER", "REMOVE_COUNCIL_MEMBER", "SET_THRESHOLD",
] as const;
export type Action = (typeof ACTIONS)[number];

export type ChainIssuer = { admin: Hex; status: IssuerStatus; activatedAt: number; suspendedAt: number; revokedEffectiveFrom: number; metadataURI: string };
export type ChainKey = { keyId: Hex; publicKey: Hex; validFrom: number; validUntil: number; compromisedAt: number };
export type ChainBatch = { issuerId: Hex; root: Hex; keyId: Hex; timestamp: number };
export type ChainList = { version: number; hash: Hex; updatedAt: number; uri: string };

/** Everything verification needs from the chain. Kept small so tests can fake an outage. */
export interface ChainReader {
  getIssuer(issuerId: Hex): Promise<ChainIssuer>;
  getKey(issuerId: Hex, keyId: Hex): Promise<ChainKey>;
  isInScopeAt(issuerId: Hex, schemaId: Hex, t: number): Promise<boolean>;
  getBatch(batchId: number): Promise<ChainBatch>;
  latestList(listId: Hex): Promise<ChainList>;
}

export class RegistryReader implements ChainReader {
  constructor(public client: PublicClient, public addresses: Addresses) {}
  static connect(cfg: ChainConfig) {
    return new RegistryReader(createPublicClient({ transport: http(cfg.rpcUrl, { retryCount: 1, timeout: 5000 }) }), cfg.addresses);
  }
  private tr = () => ({ address: this.addresses.trustRegistry, abi: TrustRegistry.abi }) as const;

  async getIssuer(issuerId: Hex): Promise<ChainIssuer> {
    const r = await this.client.readContract({ ...this.tr(), functionName: "getIssuer", args: [issuerId] });
    return { admin: r.admin, status: ISSUER_STATUS[r.status], activatedAt: Number(r.activatedAt), suspendedAt: Number(r.suspendedAt), revokedEffectiveFrom: Number(r.revokedEffectiveFrom), metadataURI: r.metadataURI };
  }
  async getKey(issuerId: Hex, keyId: Hex): Promise<ChainKey> {
    const k = await this.client.readContract({ ...this.tr(), functionName: "getKey", args: [issuerId, keyId] });
    return { keyId, publicKey: k.publicKey, validFrom: Number(k.validFrom), validUntil: Number(k.validUntil), compromisedAt: Number(k.compromisedAt) };
  }
  async getKeys(issuerId: Hex): Promise<ChainKey[]> {
    const ids = await this.client.readContract({ ...this.tr(), functionName: "getKeyIds", args: [issuerId] });
    return Promise.all(ids.map((id) => this.getKey(issuerId, id)));
  }
  isInScopeAt(issuerId: Hex, schemaId: Hex, t: number) {
    return this.client.readContract({ ...this.tr(), functionName: "isInScopeAt", args: [issuerId, schemaId, BigInt(t)] });
  }
  isCouncil(address: Hex) {
    return this.client.readContract({ ...this.tr(), functionName: "isCouncil", args: [address] });
  }
  async getCouncil() {
    const [members, threshold] = await Promise.all([
      this.client.readContract({ ...this.tr(), functionName: "getCouncil" }),
      this.client.readContract({ ...this.tr(), functionName: "threshold" }),
    ]);
    return { members: [...members], threshold };
  }
  async getProposals() {
    const [count, ttl] = await Promise.all([
      this.client.readContract({ ...this.tr(), functionName: "proposalCount" }),
      this.client.readContract({ ...this.tr(), functionName: "proposalTtl" }),
    ]);
    const { members } = await this.getCouncil();
    const ids = Array.from({ length: Number(count) }, (_, i) => Number(count) - i).slice(0, 100);
    return Promise.all(ids.map(async (id) => {
      const [p, live] = await this.client.readContract({ ...this.tr(), functionName: "getProposal", args: [BigInt(id)] });
      const approvers = p.executed ? [] : await Promise.all(members.map(async (m) =>
        (await this.client.readContract({ ...this.tr(), functionName: "hasApproved", args: [BigInt(id), m] })) ? m : null));
      const createdAt = Number(p.createdAt);
      return {
        id, action: ACTIONS[p.action], proposer: p.proposer, createdAt, expiresAt: createdAt + Number(ttl), executed: p.executed,
        approvals: Number(live), approvedBy: approvers.filter((a): a is Hex => !!a), reasonHash: p.reasonHash, data: p.data,
      };
    }));
  }
  async getBatch(batchId: number): Promise<ChainBatch> {
    const b = await this.client.readContract({ address: this.addresses.anchorRegistry, abi: AnchorRegistry.abi, functionName: "getBatch", args: [BigInt(batchId)] });
    return { issuerId: b.issuerId, root: b.root, keyId: b.keyId, timestamp: Number(b.timestamp) };
  }
  async latestList(listId: Hex): Promise<ChainList> {
    const l = await this.client.readContract({ address: this.addresses.statusRegistry, abi: StatusRegistry.abi, functionName: "latest", args: [listId] });
    return { version: Number(l.version), hash: l.hash, updatedAt: Number(l.updatedAt), uri: l.uri };
  }
}
