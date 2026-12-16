import { useMemo, useState } from "react";
import { CATEGORIES, RARITIES, fmtEth } from "../lib/items.js";
import ItemCard from "./ItemCard.jsx";

const SORTS = {
  newest: (a, b) => b.id - a.id,
  cheap: (a, b) => (a.price < b.price ? -1 : a.price > b.price ? 1 : 0),
  pricey: (a, b) => (a.price > b.price ? -1 : a.price < b.price ? 1 : 0),
  rarity: (a, b) => b.rarity - a.rarity || b.id - a.id,
};

export default function Shop({ items, wallet, busy, buy, loading, stats, go, isAdmin, postingOpen, removeItem }) {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [rarity, setRarity] = useState("");
  const [sort, setSort] = useState("newest");
  const [showAll, setShowAll] = useState(false);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items
      .filter((i) => showAll || i.forSale)
      .filter((i) => !category || i.category === category)
      .filter((i) => rarity === "" || i.rarity === Number(rarity))
      .filter((i) => !needle || i.name.toLowerCase().includes(needle) || i.description.toLowerCase().includes(needle))
      .sort(SORTS[sort]);
  }, [items, q, category, rarity, sort, showAll]);

  const forSale = items.filter((i) => i.forSale).length;

  return (
    <>
      <section className="hero">
        <div>
          <h1>Trade game loot on the blockchain</h1>
          <p className="muted">
            Every item is an NFT on Sepolia. List your own items, buy from other players, and own what you buy. No
            server, no middleman, just a {stats ? stats.feeBps / 100 : 2.5}% shop fee on each sale.
          </p>
          <div className="hero-actions">
            <button className="btn primary" onClick={() => go("add")}>
              + Sell an item
            </button>
            <button className="btn ghost" onClick={() => go("about")}>
              How it works
            </button>
          </div>
        </div>
        <div className="stats">
          <div>
            <b>{stats?.totalItems ?? "–"}</b>
            <span>items created</span>
          </div>
          <div>
            <b>{forSale}</b>
            <span>for sale</span>
          </div>
          <div>
            <b>{stats?.totalSales ?? "–"}</b>
            <span>sales</span>
          </div>
          <div>
            <b>{stats ? fmtEth(stats.totalVolume, 3) : "–"}</b>
            <span>ETH traded</span>
          </div>
        </div>
      </section>

      {!postingOpen && (
        <div className="banner warn">🔒 Posting is closed by the admins. You can still buy and resell items.</div>
      )}
      <section className="filters">
        <input placeholder="Search items…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select value={rarity} onChange={(e) => setRarity(e.target.value)}>
          <option value="">All rarities</option>
          {RARITIES.map((r, i) => (
            <option key={r.name} value={i}>
              {r.name}
            </option>
          ))}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="newest">Newest</option>
          <option value="cheap">Price: low to high</option>
          <option value="pricey">Price: high to low</option>
          <option value="rarity">Rarity</option>
        </select>
        <label className="check">
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
          Show items not for sale
        </label>
      </section>

      {loading ? (
        <div className="empty">
          <span className="spinner big" /> Loading the shop from Sepolia…
        </div>
      ) : items.length === 0 ? (
        <div className="empty">
          <div className="empty-icon">🏪</div>
          <h2>The shop is empty</h2>
          <p className="muted">Be the first trader: create an item and put it up for sale.</p>
          <button className="btn primary" onClick={() => go("add")}>
            + Sell the first item
          </button>
        </div>
      ) : shown.length === 0 ? (
        <div className="empty muted">No items match your filters.</div>
      ) : (
        <div className="grid">
          {shown.map((item) => (
            <ItemCard key={item.id} item={item} wallet={wallet} busy={busy} onBuy={buy} onRemove={isAdmin ? removeItem : null} />
          ))}
        </div>
      )}
    </>
  );
}
