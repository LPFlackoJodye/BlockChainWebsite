import { formatEther } from "ethers";

export const RARITIES = [
  { name: "Common", color: "#9aa4b2" },
  { name: "Uncommon", color: "#3ecf6e" },
  { name: "Rare", color: "#3b8cff" },
  { name: "Epic", color: "#b45cff" },
  { name: "Legendary", color: "#ffa62b" },
];

export const CATEGORIES = ["Weapon", "Armor", "Potion", "Skin", "Pet", "Mount", "Accessory", "Material", "Other"];

// Built-in icon set. Stored on-chain as "icon:<key>".
export const ICONS = {
  sword: "⚔️",
  dagger: "🗡️",
  axe: "🪓",
  bow: "🏹",
  wand: "🪄",
  shield: "🛡️",
  helmet: "⛑️",
  crown: "👑",
  ring: "💍",
  amulet: "📿",
  potion: "🧪",
  heart: "❤️",
  gem: "💎",
  coin: "🪙",
  key: "🗝️",
  scroll: "📜",
  book: "📕",
  bomb: "💣",
  dragon: "🐉",
  wolf: "🐺",
  unicorn: "🦄",
  horse: "🐎",
  rocket: "🚀",
  ghost: "👻",
  mask: "🎭",
  boots: "🥾",
  gloves: "🧤",
  fire: "🔥",
  ice: "❄️",
  lightning: "⚡",
  mushroom: "🍄",
  chest: "🧰",
};

export function iconFor(image) {
  if (image?.startsWith("icon:")) return ICONS[image.slice(5)] || "❔";
  return null;
}

export function fmtEth(wei, digits = 4) {
  const n = Number(formatEther(wei ?? 0n));
  if (n === 0) return "0";
  if (n < 10 ** -digits) return `<${10 ** -digits}`;
  return n.toLocaleString("en-US", { maximumFractionDigits: digits });
}

export const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");

/** Convert the contract's ItemView struct into a plain object. */
export function toItem(v) {
  return {
    id: Number(v.id),
    owner: v.owner,
    price: v.price,
    forSale: v.forSale,
    name: v.item.name,
    description: v.item.description,
    category: v.item.category,
    image: v.item.image,
    rarity: Number(v.item.rarity),
    creator: v.item.creator,
    createdAt: Number(v.item.createdAt),
  };
}

/** Same rules as the contract, so the form catches problems before a transaction. */
export function validateText(value, { min = 0, max }) {
  const bytes = new TextEncoder().encode(value).length;
  if (bytes < min) return "Required";
  if (bytes > max) return `Too long (${bytes}/${max} bytes)`;
  // eslint-disable-next-line no-control-regex
  if (/["\\\u0000-\u001f\u007f]/.test(value)) return 'No quotes ("), backslashes or line breaks';
  return null;
}

export function timeAgo(seconds) {
  const s = Math.floor(Date.now() / 1000) - seconds;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}
