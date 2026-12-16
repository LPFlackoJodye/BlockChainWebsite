import { useState } from "react";
import { listWallets, addressLink, IS_LOCAL } from "../lib/web3.js";
import { fmtEth, short } from "../lib/items.js";

const NAV = [
  ["shop", "Shop"],
  ["add", "Sell an item"],
  ["mine", "My items"],
  ["activity", "Activity"],
  ["about", "How it works"],
];

export default function Header({ tab, go, isAdmin, wallet, balance, connect, disconnect }) {
  const [picker, setPicker] = useState(null); // list of wallets when choosing

  const onConnect = () => {
    const ws = listWallets();
    if (ws.length === 0) {
      setPicker([]);
    } else if (ws.length === 1) {
      connect(ws[0]);
    } else {
      setPicker(ws);
    }
  };

  return (
    <header className="header">
      <div className="container header-row">
        <button className="logo" onClick={() => go("shop")}>
          <span className="logo-icon">⚔️</span>
          <span>
            Loot<b>Bazaar</b>
          </span>
          <span className="net-pill">{IS_LOCAL ? "Local" : "Sepolia"}</span>
        </button>

        <nav className="nav">
          {(isAdmin ? [...NAV, ["admin", "🛡️ Admin"]] : NAV).map(([key, label]) => (
            <button key={key} className={tab === key ? "active" : ""} onClick={() => go(key)}>
              {label}
            </button>
          ))}
        </nav>

        <div className="wallet">
          {wallet ? (
            <div className="wallet-box">
              <span className="wallet-bal">{balance == null ? "…" : `${fmtEth(balance)} ETH`}</span>
              <a className="wallet-addr" href={addressLink(wallet.address) || "#"} target="_blank" rel="noreferrer">
                {short(wallet.address)}
              </a>
              <button className="btn ghost small" onClick={disconnect} title="Disconnect">
                ✕
              </button>
            </div>
          ) : (
            <button className="btn primary" onClick={onConnect}>
              Connect wallet
            </button>
          )}
        </div>
      </div>

      {picker && (
        <div className="modal-backdrop" onClick={() => setPicker(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Connect a wallet</h3>
            {picker.length === 0 ? (
              <p className="muted">
                No browser wallet found. Enable your wallet extension (for example Opera Wallet), or install one such as
                MetaMask, then reload this page.
              </p>
            ) : (
              <div className="wallet-list">
                {picker.map((w) => (
                  <button
                    key={w.name}
                    className="wallet-option"
                    onClick={() => {
                      setPicker(null);
                      connect(w);
                    }}
                  >
                    {w.icon ? <img src={w.icon} alt="" /> : <span>👛</span>}
                    {w.name}
                  </button>
                ))}
              </div>
            )}
            <button className="btn ghost" onClick={() => setPicker(null)}>
              Close
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
