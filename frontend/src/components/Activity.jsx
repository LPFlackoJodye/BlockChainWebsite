import { useEffect, useState } from "react";
import { DEPLOY_BLOCK, readContract, readProvider, txLink } from "../lib/web3.js";
import { fmtEth, short, timeAgo, iconFor } from "../lib/items.js";

const CHUNK = 10_000; // public RPCs limit how many blocks one log query may cover
const MAX_BACK = 300_000; // ~6 weeks of Sepolia blocks

async function fetchEvents() {
  const latest = await readProvider.getBlockNumber();
  const start = Math.max(DEPLOY_BLOCK, latest - MAX_BACK);
  const ranges = [];
  for (let to = latest; to >= start; to -= CHUNK) ranges.push([Math.max(start, to - CHUNK + 1), to]);
  const logs = (
    await Promise.all(ranges.map(([from, to]) => readContract.queryFilter("*", from, to)))
  ).flat();

  const wanted = new Set(["ItemCreated", "ItemListed", "ItemSold", "ListingCancelled", "ItemRemoved", "PostingStatusChanged", "AdminAdded", "AdminRemoved"]);
  // A removal also emits ListingCancelled in the same transaction; show only the removal.
  const removalTxs = new Set(logs.filter((l) => l.fragment?.name === "ItemRemoved").map((l) => l.transactionHash));
  const events = logs
    .filter((l) => l.fragment && wanted.has(l.fragment.name))
    .filter((l) => !(l.fragment.name === "ListingCancelled" && removalTxs.has(l.transactionHash)))
    .sort((a, b) => b.blockNumber - a.blockNumber || b.index - a.index)
    .slice(0, 60);

  // Block timestamps (deduplicated).
  const blocks = [...new Set(events.map((e) => e.blockNumber))];
  const times = Object.fromEntries(
    await Promise.all(blocks.map(async (n) => [n, (await readProvider.getBlock(n))?.timestamp ?? 0]))
  );
  return events.map((e) => ({ name: e.fragment.name, args: e.args, hash: e.transactionHash, time: times[e.blockNumber], key: `${e.transactionHash}-${e.index}` }));
}

export default function Activity({ refreshKey, items }) {
  const [events, setEvents] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!readContract) return;
    let alive = true;
    const load = () =>
      fetchEvents()
        .then((e) => alive && (setEvents(e), setError(null)))
        .catch((e) => {
          console.error(e);
          alive && setError("Couldn't load activity from Sepolia right now.");
        });
    load();
    const t = setInterval(load, 20000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [refreshKey]);

  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  const label = (id) => {
    const it = byId[Number(id)];
    return it ? `${iconFor(it.image) || "🖼️"} ${it.name}` : `Item #${id}`;
  };

  const describe = (e) => {
    const a = e.args;
    switch (e.name) {
      case "ItemSold":
        return { icon: "💰", text: <>{short(a.buyer)} bought <b>{label(a.id)}</b> from {short(a.seller)} for <b>{fmtEth(a.price, 6)} ETH</b></> };
      case "ItemCreated":
        return { icon: "✨", text: <>{short(a.creator)} created <b>{label(a.id)}</b></> };
      case "ItemListed":
        return { icon: "🏷️", text: <>{short(a.seller)} listed <b>{label(a.id)}</b> for <b>{fmtEth(a.price, 6)} ETH</b></> };
      case "ListingCancelled":
        return { icon: "🚫", text: <>{short(a.seller)} took <b>{label(a.id)}</b> off sale</> };
      case "ItemRemoved":
        return { icon: "🗑️", text: <>Admin {short(a.admin)} removed <b>{label(a.id)}</b>{a.reason ? <> ({a.reason})</> : null}</> };
      case "PostingStatusChanged":
        return { icon: a.open ? "🔓" : "🔒", text: <>Admin {short(a.by)} {a.open ? "opened" : "closed"} posting</> };
      case "AdminAdded":
        return { icon: "🛡️", text: <>{short(a.account)} became an admin</> };
      case "AdminRemoved":
        return { icon: "🛡️", text: <>{short(a.account)} is no longer an admin</> };
      default:
        return { icon: "•", text: e.name };
    }
  };

  return (
    <>
      <div className="page-head">
        <h2>Activity</h2>
        <span className="muted">Live from the contract's events on Sepolia</span>
      </div>
      {error && <div className="banner warn">{error}</div>}
      {!events ? (
        <div className="empty">
          <span className="spinner big" /> Reading the blockchain…
        </div>
      ) : events.length === 0 ? (
        <div className="empty muted">Nothing has happened yet.</div>
      ) : (
        <div className="card feed">
          {events.map((e) => {
            const d = describe(e);
            return (
              <div className="feed-row" key={e.key}>
                <span className="feed-icon">{d.icon}</span>
                <span className="feed-text">{d.text}</span>
                <span className="muted small">{e.time ? timeAgo(e.time) : ""}</span>
                {txLink(e.hash) && (
                  <a className="small" href={txLink(e.hash)} target="_blank" rel="noreferrer">
                    tx ↗
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
