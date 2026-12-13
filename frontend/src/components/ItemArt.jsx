import { useState } from "react";
import { RARITIES, iconFor } from "../lib/items.js";

/** Square artwork for an item: built-in icon on a rarity gradient, or the linked image. */
export default function ItemArt({ image, rarity, size = "md" }) {
  const [broken, setBroken] = useState(false);
  const color = RARITIES[rarity]?.color || "#888";
  const icon = iconFor(image);
  return (
    <div
      className={`art art-${size}`}
      style={{ background: `radial-gradient(circle at 50% 35%, ${color}55, ${color}11 60%, transparent 75%)` }}
    >
      {icon ? (
        <span className="art-icon">{icon}</span>
      ) : broken ? (
        <span className="art-icon">🖼️</span>
      ) : (
        <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      )}
    </div>
  );
}
