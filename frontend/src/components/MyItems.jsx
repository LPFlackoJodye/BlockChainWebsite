import { useState } from "react";
import { parseEther } from "ethers";
import { fmtEth } from "../lib/items.js";
import ItemCard from "./ItemCard.jsx";

function ListControls({ item, busy, runTx, feeBps }) {
  const [price, setPrice] = useState(item.forSale ? fmtEth(item.price, 6).replace(/,/g, "") : "0.001");
  let wei = null;
  try {
    wei = parseEther(price || "0");
  } catch {
    wei = null;
  }
  const ok = wei !== null && wei > 0n;
  const youGet = ok ? wei - (wei * BigInt(feeBps)) / 10000n : 0n;

  return (
    <div className="list-controls">
      <div className="row tight">
        <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" />
        <button
          className="btn primary small"
          disabled={busy || !ok}
          onClick={() => runTx(item.forSale ? `Repricing ${item.name}` : `Listing ${item.name}`, (c) => c.listItem(item.id, wei))}
        >
          {item.forSale ? "Update price" : "List for sale"}
        </button>
      </div>
      {ok && <div className="muted small">You'd receive {fmtEth(youGet, 6)} ETH after the fee.</div>}
      {item.forSale && (
        <button
          className="btn ghost small"
          disabled={busy}
          onClick={() => runTx(`Delisting ${item.name}`, (c) => c.cancelListing(item.id))}
        >
          Take off sale
        </button>
      )}
    </div>
  );
}

export default function MyItems({ items, wallet, busy, runTx, stats, go, isAdmin, removeItem }) {
  if (!wallet) {
    return (
      <div className="empty">
        <div className="empty-icon">👛</div>
        <h2>Connect your wallet</h2>
        <p className="muted">Connect your wallet to see the items you own.</p>
      </div>
    );
  }
  const me = wallet.address.toLowerCase();
  const mine = items.filter((i) => i.owner.toLowerCase() === me).sort((a, b) => b.id - a.id);
  const created = items.filter((i) => i.creator.toLowerCase() === me).length;
  const listed = mine.filter((i) => i.forSale).length;

  return (
    <>
      <div className="page-head">
        <h2>My items</h2>
        <span className="muted">
          You own {mine.length} · {listed} listed · {created} created by you
        </span>
      </div>
      {mine.length === 0 ? (
        <div className="empty">
          <div className="empty-icon">🎒</div>
          <h2>Your inventory is empty</h2>
          <p className="muted">Buy something in the shop or create your own item.</p>
          <div className="hero-actions center">
            <button className="btn primary" onClick={() => go("shop")}>
              Browse the shop
            </button>
            <button className="btn ghost" onClick={() => go("add")}>
              + Sell an item
            </button>
          </div>
        </div>
      ) : (
        <div className="grid">
          {mine.map((item) => (
            <ItemCard key={item.id} item={item} wallet={wallet} busy={busy} onRemove={isAdmin ? removeItem : null}>
              <ListControls item={item} busy={busy} runTx={runTx} feeBps={stats?.feeBps ?? 250} />
            </ItemCard>
          ))}
        </div>
      )}
    </>
  );
}
