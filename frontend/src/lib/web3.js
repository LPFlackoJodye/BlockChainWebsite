import { BrowserProvider, Contract, JsonRpcProvider } from "ethers";
import deployment from "../contract.json";

export const CHAIN_ID = deployment.chainId; // 11155111 = Sepolia, 31337 = local Hardhat node
export const CHAIN_HEX = "0x" + CHAIN_ID.toString(16);
export const IS_LOCAL = CHAIN_ID === 31337;
export const ABI = deployment.abi;
export const BYTECODE = deployment.bytecode;

// Address of a shop this browser deployed with the "Deploy the shop" button, used until
// the address is committed to contract.json (then everyone sees the same shop).
const LOCAL_KEY = `lootbazaar.shop.${CHAIN_ID}`;
export function loadLocalDeployment() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) || "null");
  } catch {
    return null;
  }
}
export function saveLocalDeployment(d) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(d));
}
export function clearLocalDeployment() {
  localStorage.removeItem(LOCAL_KEY);
}
const local = deployment.address ? null : loadLocalDeployment();

export const CONTRACT_ADDRESS = deployment.address || local?.address || null;
export const DEPLOY_BLOCK = (deployment.address ? deployment.deployBlock : local?.deployBlock) || 0;
/** true when the shop address comes from this browser only, not from contract.json */
export const USING_LOCAL_DEPLOYMENT = !deployment.address && !!local?.address;

// Public RPC used to show the shop before (or without) connecting a wallet.
// Override with VITE_SEPOLIA_RPC_URL in frontend/.env if it is ever rate limited.
const READ_RPC = IS_LOCAL
  ? "http://127.0.0.1:8545"
  : import.meta.env.VITE_SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com";

export const EXPLORER = IS_LOCAL ? null : "https://sepolia.etherscan.io";
export const txLink = (hash) => (EXPLORER ? `${EXPLORER}/tx/${hash}` : null);
export const addressLink = (a) => (EXPLORER ? `${EXPLORER}/address/${a}` : null);

export const readProvider = new JsonRpcProvider(READ_RPC, CHAIN_ID, { staticNetwork: true });
export const readContract = CONTRACT_ADDRESS ? new Contract(CONTRACT_ADDRESS, ABI, readProvider) : null;

// ---------------------------------------------------------------------------
// Wallet discovery (EIP-6963), so Opera Wallet, MetaMask, Rabby... all work and
// we don't depend on whichever extension grabbed window.ethereum first.
// ---------------------------------------------------------------------------

const discovered = new Map();
if (typeof window !== "undefined") {
  window.addEventListener("eip6963:announceProvider", (e) => {
    discovered.set(e.detail.info.uuid, e.detail);
  });
  window.dispatchEvent(new Event("eip6963:requestProvider"));
}

export function listWallets() {
  const list = [...discovered.values()].map((d) => ({ name: d.info.name, icon: d.info.icon, provider: d.provider }));
  if (list.length === 0 && window.ethereum) {
    list.push({ name: window.ethereum.isOpera ? "Opera Wallet" : "Browser wallet", icon: null, provider: window.ethereum });
  }
  // Show Opera first since that's what this project uses.
  return list.sort((a, b) => (/opera/i.test(b.name) ? 1 : 0) - (/opera/i.test(a.name) ? 1 : 0));
}

export async function ensureChain(eip1193) {
  const current = await eip1193.request({ method: "eth_chainId" });
  if (parseInt(current, 16) === CHAIN_ID) return;
  try {
    await eip1193.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN_HEX }] });
  } catch (err) {
    // 4902 = the wallet doesn't know this chain yet.
    if (err?.code === 4902 || err?.data?.originalError?.code === 4902) {
      await eip1193.request({
        method: "wallet_addEthereumChain",
        params: [
          IS_LOCAL
            ? {
                chainId: CHAIN_HEX,
                chainName: "Hardhat Local",
                nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
                rpcUrls: ["http://127.0.0.1:8545"],
              }
            : {
                chainId: CHAIN_HEX,
                chainName: "Sepolia",
                nativeCurrency: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
                rpcUrls: ["https://ethereum-sepolia-rpc.publicnode.com"],
                blockExplorerUrls: ["https://sepolia.etherscan.io"],
              },
        ],
      });
    } else {
      throw err;
    }
  }
}

export async function connectWallet(eip1193) {
  await eip1193.request({ method: "eth_requestAccounts" });
  await ensureChain(eip1193);
  const provider = new BrowserProvider(eip1193);
  const signer = await provider.getSigner();
  return { provider, signer, address: await signer.getAddress() };
}

export function writeContract(signer) {
  return new Contract(CONTRACT_ADDRESS, ABI, signer);
}

/** Turn wallet / contract errors into something a person can read. */
export function friendlyError(err) {
  if (!err) return "Unknown error";
  if (err.code === "ACTION_REJECTED" || err.code === 4001 || err?.info?.error?.code === 4001)
    return "You rejected the request in your wallet.";
  if (err.code === "INSUFFICIENT_FUNDS") return "Not enough Sepolia ETH in your wallet for this (price + gas).";
  const custom = err.revert?.name || err?.error?.revert?.name;
  const messages = {
    NotItemOwner: "You don't own this item.",
    NotForSale: "This item is no longer for sale. Someone may have just bought it.",
    WrongPrice: "The price changed. Refresh and try again.",
    CannotBuyOwnItem: "You can't buy your own item.",
    NotAdmin: "Only admins can do that.",
    PostingClosed: "Posting is closed by the admins right now.",
    OwnableUnauthorizedAccount: "Only the shop owner can do that.",
    InvalidInput: `Invalid ${err.revert?.args?.[0] ?? "input"}. Check the form.`,
  };
  if (custom && messages[custom]) return messages[custom];
  return err.shortMessage || err.reason || err.message || String(err);
}
