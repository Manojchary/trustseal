"use client";
import { useApp } from "@/lib/app";
import { Button, Hash } from "./ui";
export function WalletConnect() {
  const { me, connectWallet } = useApp();
  return me.wallet ? <p className="flex flex-wrap items-center gap-2 text-sm">Connected wallet <Hash value={me.wallet} /><Button small kind="quiet" onClick={connectWallet}>Change</Button></p> : <Button kind="secondary" onClick={connectWallet}>Connect wallet</Button>;
}
