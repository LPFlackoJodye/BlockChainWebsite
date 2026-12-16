import { RARITIES, fmtEth, short } from "../lib/items.js";
import { addressLink } from "../lib/web3.js";
import ItemArt from "./ItemArt.jsx";

export default function ItemCard({ item, wallet, busy, onBuy, onRemove, children }) {
  const rarity = RARITIES[item.rarity];
  const mine = wallet && wallet.address.toLowerCase() === item.owner.toLowerCase();
  return (
    <div className="card item" style={{ "--rarity": rarity.color }}>
      <ItemArt image={item.image} rarity={item.rarity} />
      <div className="item-body">
        <div className="item-top">
          <span className="tag rarity">{rarity.name}</span>
          <span className="tag">{item.category}</span>
          <span className="item-id">#{item.id}</span>
        </div>
        <h3 className="item-name" title={item.name}>
          {item.name}
        </h3>
        {item.description && <p className="item-desc">{item.description}</p>}
        <div className="item-owner muted">
          Owner:{" "}
          <a href={addressLink(item.owner) || "#"} target="_blank" rel="noreferrer">
            {mine ? "you" : short(item.owner)}
          </a>
        </div>
        <div className="item-foot">
          {item.forSale ? (
            <span className="price">
              {fmtEth(item.price, 6)} <small>ETH</small>
            </span>
          ) : (
            <span className="muted">Not for sale</span>
          )}
          {onBuy && item.forSale && !mine && (
            <button className="btn primary" disabled={busy || !wallet} onClick={() => onBuy(item)}>
              {wallet ? "Buy" : "Connect to buy"}
            </button>
          )}
          {onBuy && mine && item.forSale && <span className="tag">Your listing</span>}
        </div>
        {children}
        {onRemove && (
          <button className="btn danger small" disabled={busy} onClick={() => onRemove(item)}>
            🗑 Remove (admin)
          </button>
        )}
      </div>
    </div>
  );
}
