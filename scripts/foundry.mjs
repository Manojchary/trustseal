import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
/** Path of a Foundry binary installed by npm for this operating system. */
export function bin(tool) {
  const os = process.platform === "win32" ? "win32" : process.platform;
  const arch = process.platform === "win32" ? "amd64" : process.arch === "x64" ? "amd64" : process.arch;
  const ext = process.platform === "win32" ? ".exe" : "";
  try {
    return require.resolve(`@foundry-rs/${tool}-${os}-${arch}/bin/${tool}${ext}`);
  } catch {
    throw new Error(`No ${tool} binary for ${os}-${arch}. Run "npm install" again on this computer.`);
  }
}
