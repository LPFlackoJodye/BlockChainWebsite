import { useState } from "react";
import { parseEther } from "ethers";
import { CATEGORIES, ICONS, RARITIES, validateText } from "../lib/items.js";
import ItemCard from "./ItemCard.jsx";

const EMPTY = {
  name: "",
  description: "",
  category: "Weapon",
  rarity: 0,
  imageMode: "icon",
  icon: "sword",
  url: "",
  price: "0.001",
  list: true,
};

export default function AddItem({ wallet, busy, runTx, stats, go, isAdmin, postingOpen }) {
  const [f, setF] = useState(EMPTY);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const image = f.imageMode === "icon" ? `icon:${f.icon}` : f.url.trim();
  let priceWei = 0n;
  let priceError = null;
  if (f.list) {
    try {
      priceWei = parseEther(f.price || "0");
      if (priceWei <= 0n) priceError = "Enter a price above 0";
    } catch {
      priceError = "Not a valid number";
    }
  }
  const errors = {
    name: validateText(f.name, { min: 1, max: 40 }),
    description: validateText(f.description, { max: 200 }),
    image:
      f.imageMode === "url"
        ? !image.startsWith("https://")
          ? "Must be an https:// link"
          : validateText(image, { min: 1, max: 300 })
        : null,
    price: priceError,
  };
  const valid = Object.values(errors).every((e) => !e);
  const feePct = stats ? stats.feeBps / 100 : 2.5;

  const closed = !postingOpen && !isAdmin;

  const submit = async (e) => {
    e.preventDefault();
    if (!valid) return;
    const receipt = await runTx(`Creating ${f.name}`, (c) =>
      c.createItem(f.name.trim(), f.description.trim(), f.category, image, Number(f.rarity), f.list ? priceWei : 0n)
    );
    if (receipt) {
      setF(EMPTY);
      go(f.list ? "shop" : "mine");
    }
  };

  const preview = {
    id: "new",
    owner: wallet?.address || "0x0000000000000000000000000000000000000000",
    price: priceWei,
    forSale: f.list && !priceError,
    name: f.name || "Your item name",
    description: f.description,
    category: f.category,
    image: image || "icon:chest",
    rarity: Number(f.rarity),
  };

  return (
    <div className="add-layout">
      <form className="card form" onSubmit={submit}>
        <h2>Sell an item</h2>
        <p className="muted">
          Your item is minted as an NFT in your wallet. If you list it, anyone can buy it. You receive the price minus
          the {feePct}% shop fee.
        </p>

        {!postingOpen && (
          <div className="banner warn">
            {isAdmin
              ? "🔒 Posting is closed for everyone else. As an admin you can still create items."
              : "🔒 Posting is currently closed by the admins. Please check back later."}
          </div>
        )}

        <label>
          Name
          <input value={f.name} onChange={set("name")} placeholder="Flaming Sword of Doom" maxLength={40} />
          {f.name && errors.name && <span className="err">{errors.name}</span>}
        </label>

        <label>
          <span>
            Description <span className="muted">(optional)</span>
          </span>
          <textarea
            value={f.description}
            onChange={set("description")}
            rows={3}
            maxLength={200}
            placeholder="+25 fire damage. Glows in the dark."
          />
          {errors.description && <span className="err">{errors.description}</span>}
        </label>

        <div className="row">
          <label>
            Category
            <select value={f.category} onChange={set("category")}>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Rarity
            <select value={f.rarity} onChange={set("rarity")}>
              {RARITIES.map((r, i) => (
                <option key={r.name} value={i}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="label">
          Picture
          <div className="seg">
            <button type="button" className={f.imageMode === "icon" ? "on" : ""} onClick={() => setF({ ...f, imageMode: "icon" })}>
              Pick an icon
            </button>
            <button type="button" className={f.imageMode === "url" ? "on" : ""} onClick={() => setF({ ...f, imageMode: "url" })}>
              Image link
            </button>
          </div>
          {f.imageMode === "icon" ? (
            <div className="icon-grid">
              {Object.entries(ICONS).map(([key, emoji]) => (
                <button
                  type="button"
                  key={key}
                  title={key}
                  className={f.icon === key ? "on" : ""}
                  onClick={() => setF({ ...f, icon: key })}
                >
                  {emoji}
                </button>
              ))}
            </div>
          ) : (
            <>
              <input value={f.url} onChange={set("url")} placeholder="https://…/my-item.png" />
              {f.url && errors.image && <span className="err">{errors.image}</span>}
            </>
          )}
        </div>

        <label className="check">
          <input type="checkbox" checked={f.list} onChange={set("list")} />
          Put it up for sale right away
        </label>
        {f.list && (
          <label>
            Price (Sepolia ETH)
            <input value={f.price} onChange={set("price")} inputMode="decimal" />
            {errors.price && <span className="err">{errors.price}</span>}
          </label>
        )}

        <button className="btn primary big" disabled={!wallet || !valid || busy || closed}>
          {closed
            ? "Posting is closed"
            : !wallet
              ? "Connect your wallet first"
              : f.list
                ? "Create & list item"
                : "Create item"}
        </button>
        <p className="muted small">Creating an item costs only gas, a tiny amount of Sepolia ETH.</p>
      </form>

      <div className="preview">
        <div className="muted small">Preview</div>
        <ItemCard item={preview} wallet={null} />
      </div>
    </div>
  );
}
