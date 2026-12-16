import { useState } from "react";
import { isAddress } from "ethers";
import { addressLink } from "../lib/web3.js";
import { fmtEth } from "../lib/items.js";

export default function Admin({ wallet, busy, runTx, isAdmin, isOwner, shopState, items, stats }) {
  const [newAdmin, setNewAdmin] = useState("");

  if (!wallet || !isAdmin) {
    return (
      <div className="empty">
        <div className="empty-icon">🛡️</div>
        <h2>Admins only</h2>
        <p className="muted">Connect an admin wallet to manage the shop.</p>
      </div>
    );
  }
  if (!shopState) return <div className="empty muted">Loading…</div>;

  const open = shopState.postingOpen;
  const owner = shopState.owner.toLowerCase();
  const validNew = isAddress(newAdmin.trim());

  return (
    <>
      <div className="page-head">
        <h2>🛡️ Admin panel</h2>
        <span className="muted">{isOwner ? "You are the shop owner and an admin." : "You are an admin."}</span>
      </div>

      <div className="admin-grid">
        <div className="card">
          <h3>Posting</h3>
          <div>
            Status:{" "}
            <span className={`status-pill ${open ? "open" : "closed"}`}>{open ? "Open to everyone" : "Closed (admins only)"}</span>
          </div>
          <p className="muted small">
            While posting is closed, only admins can create new items. The website stays online and buying, reselling and
            taking items off sale keep working.
          </p>
          <button
            className={`btn ${open ? "danger" : "primary"}`}
            disabled={busy}
            onClick={() => runTx(open ? "Closing posting" : "Opening posting", (c) => c.setPostingOpen(!open))}
          >
            {open ? "🔒 Close posting" : "🔓 Open posting"}
          </button>
        </div>

        <div className="card">
          <h3>Admins</h3>
          <div>
            {shopState.admins.map((a) => (
              <div className="admin-row" key={a}>
                <a href={addressLink(a) || "#"} target="_blank" rel="noreferrer">
                  <code>{a}</code>
                </a>
                {a.toLowerCase() === owner ? (
                  <span className="tag">owner</span>
                ) : (
                  isOwner && (
                    <button className="btn danger small" disabled={busy} onClick={() => runTx("Removing admin", (c) => c.removeAdmin(a))}>
                      Remove
                    </button>
                  )
                )}
              </div>
            ))}
          </div>
          {isOwner ? (
            <div className="row tight">
              <input placeholder="0x… wallet address" value={newAdmin} onChange={(e) => setNewAdmin(e.target.value)} />
              <button
                className="btn primary small"
                disabled={busy || !validNew}
                onClick={async () => {
                  if (await runTx("Adding admin", (c) => c.addAdmin(newAdmin.trim()))) setNewAdmin("");
                }}
              >
                Add admin
              </button>
            </div>
          ) : (
            <p className="muted small">Only the owner can add or remove admins.</p>
          )}
        </div>

        <div className="card">
          <h3>Moderation</h3>
          <p className="muted small">
            Every item card in the Shop shows a <b>🗑 Remove (admin)</b> button for you. Removing burns the item's NFT and
            deletes its listing. This can't be undone.
          </p>
          <div>
            Items in the shop: <b>{stats?.totalItems ?? items.length}</b>
          </div>
        </div>

        {isOwner && (
          <div className="card">
            <h3>Shop fees</h3>
            <div>
              Collected and not withdrawn: <b>{fmtEth(shopState.feesAvailable, 6)} ETH</b>
            </div>
            <button
              className="btn primary"
              disabled={busy || shopState.feesAvailable === 0n}
              onClick={() => runTx("Withdrawing fees", (c) => c.withdrawFees(wallet.address))}
            >
              Withdraw to my wallet
            </button>
          </div>
        )}
      </div>
    </>
  );
}
