import { useCallback, useEffect, useRef, useState } from "react";
import {
  CONTRACT_ADDRESS,
  CHAIN_ID,
  USING_LOCAL_DEPLOYMENT,
  clearLocalDeployment,
  connectWallet,
  friendlyError,
  readContract,
  readProvider,
  txLink,
  writeContract,
} from "./lib/web3.js";
import { toItem } from "./lib/items.js";
import Header from "./components/Header.jsx";
import Shop from "./components/Shop.jsx";
import AddItem from "./components/AddItem.jsx";
import MyItems from "./components/MyItems.jsx";
import Activity from "./components/Activity.jsx";
import About from "./components/About.jsx";
import Admin from "./components/Admin.jsx";
import Toasts from "./components/Toasts.jsx";
import DeployShop from "./components/DeployShop.jsx";

const PAGE = 100;
const TABS = ["shop", "add", "mine", "activity", "about", "admin"];
const tabFromHash = () => {
  const t = window.location.hash.replace("#", "");
  return TABS.includes(t) ? t : "shop";
};

export default function App() {
  const [tab, setTab] = useState(tabFromHash);
  const [wallet, setWallet] = useState(null); // { provider, signer, address, eip1193, name }
  const [balance, setBalance] = useState(null);
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [busy, setBusy] = useState(false);
  const [activityKey, setActivityKey] = useState(0);
  // { owner, postingOpen, admins: [address], feesAvailable }
  const [shopState, setShopState] = useState(null);
  const toastId = useRef(0);

  useEffect(() => {
    const onHash = () => setTab(tabFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const go = (t) => {
    window.location.hash = t;
    setTab(t);
  };

  // ---------------------------------------------------------------- toasts
  const toast = useCallback((t) => {
    const id = ++toastId.current;
    setToasts((all) => [...all, { id, ...t }]);
    if (t.kind !== "pending") setTimeout(() => setToasts((all) => all.filter((x) => x.id !== id)), 7000);
    return id;
  }, []);
  const updateToast = useCallback((id, t) => {
    setToasts((all) => all.map((x) => (x.id === id ? { ...x, ...t } : x)));
    if (t.kind && t.kind !== "pending") setTimeout(() => setToasts((all) => all.filter((x) => x.id !== id)), 7000);
  }, []);
  const dismiss = (id) => setToasts((all) => all.filter((x) => x.id !== id));

  // ---------------------------------------------------------------- data
  const loadItems = useCallback(async () => {
    if (!readContract) {
      setLoading(false);
      return;
    }
    try {
      const total = Number(await readContract.totalItems());
      const pages = [];
      for (let from = 1; from <= total; from += PAGE) pages.push(readContract.getItems(from, PAGE));
      const [results, totalSales, totalVolume, feeBps, active, owner, postingOpen, admins, feesAvailable] =
        await Promise.all([
          Promise.all(pages),
          readContract.totalSales(),
          readContract.totalVolume(),
          readContract.feeBps(),
          readContract.activeItems(),
          readContract.owner(),
          readContract.postingOpen(),
          readContract.getAdmins(),
          readContract.feesAvailable(),
        ]);
      setItems(results.flat().map(toItem));
      setStats({
        totalItems: Number(active),
        totalSales: Number(totalSales),
        totalVolume,
        feeBps: Number(feeBps),
      });
      setShopState({ owner, postingOpen, admins: [...admins], feesAvailable });
      setLoadError(null);
    } catch (e) {
      console.error(e);
      setLoadError("Couldn't load the shop from Sepolia. Retrying…");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadBalance = useCallback(async () => {
    if (!wallet) return setBalance(null);
    try {
      setBalance(await readProvider.getBalance(wallet.address));
    } catch {
      /* ignore */
    }
  }, [wallet]);

  useEffect(() => {
    loadItems();
    const t = setInterval(loadItems, 15000); // new blocks every ~12 s
    return () => clearInterval(t);
  }, [loadItems]);

  // Fresh data whenever you switch pages.
  useEffect(() => {
    loadItems();
  }, [tab, loadItems]);

  useEffect(() => {
    loadBalance();
    const t = setInterval(loadBalance, 15000);
    return () => clearInterval(t);
  }, [loadBalance]);

  // ---------------------------------------------------------------- wallet
  const connect = async (w) => {
    try {
      const c = await connectWallet(w.provider);
      setWallet({ ...c, eip1193: w.provider, name: w.name });
    } catch (e) {
      toast({ kind: "error", title: "Couldn't connect", body: friendlyError(e) });
    }
  };
  const disconnect = () => setWallet(null);

  // React to account / network changes inside the wallet.
  useEffect(() => {
    const p = wallet?.eip1193;
    if (!p?.on) return;
    const onAccounts = async (accs) => {
      if (!accs.length) return setWallet(null);
      try {
        const c = await connectWallet(p);
        setWallet((w) => ({ ...w, ...c }));
      } catch {
        setWallet(null);
      }
    };
    const onChain = (hex) => {
      if (parseInt(hex, 16) !== CHAIN_ID) {
        toast({ kind: "error", title: "Wrong network", body: "Switch your wallet back to Sepolia." });
        setWallet(null);
      }
    };
    p.on("accountsChanged", onAccounts);
    p.on("chainChanged", onChain);
    return () => {
      p.removeListener?.("accountsChanged", onAccounts);
      p.removeListener?.("chainChanged", onChain);
    };
  }, [wallet?.eip1193, toast]);

  // ---------------------------------------------------------------- transactions
  /** Send a transaction with wallet → pending → confirmed toasts. Returns the receipt or null. */
  const runTx = async (title, send) => {
    if (!wallet) {
      toast({ kind: "error", title: "Connect a wallet first" });
      return null;
    }
    setBusy(true);
    const id = toast({ kind: "pending", title, body: "Confirm the transaction in your wallet…" });
    try {
      const contract = writeContract(wallet.signer);
      const tx = await send(contract);
      updateToast(id, { body: "Waiting for the next Sepolia block (~12 s)…", link: txLink(tx.hash) });
      const receipt = await tx.wait();
      updateToast(id, { kind: "success", body: "Confirmed on-chain.", link: txLink(tx.hash) });
      await Promise.all([loadItems(), loadBalance()]);
      setActivityKey((k) => k + 1);
      return receipt;
    } catch (e) {
      console.error(e);
      updateToast(id, { kind: "error", body: friendlyError(e) });
      return null;
    } finally {
      setBusy(false);
    }
  };

  const buy = (item) => runTx(`Buying ${item.name}`, (c) => c.buyItem(item.id, { value: item.price }));

  const me = wallet?.address?.toLowerCase();
  const isOwner = !!me && shopState?.owner?.toLowerCase() === me;
  const isAdmin = isOwner || (!!me && !!shopState?.admins?.some((a) => a.toLowerCase() === me));
  const postingOpen = shopState?.postingOpen ?? true;

  const removeItem = (item) => {
    const reason = window.prompt(`Remove "${item.name}" (#${item.id})? Optional reason:`, "");
    if (reason === null) return; // cancelled
    return runTx(`Removing ${item.name}`, (c) => c.removeItem(item.id, reason.slice(0, 200)));
  };

  const props = { items, wallet, busy, runTx, buy, loading, stats, go, isAdmin, isOwner, postingOpen, removeItem };

  return (
    <div className="app">
      <Header tab={tab} go={go} isAdmin={isAdmin} wallet={wallet} balance={balance} connect={connect} disconnect={disconnect} />
      <main className="container">
        {USING_LOCAL_DEPLOYMENT && (
          <div className="banner warn">
            This browser is using a shop you deployed (<code>{CONTRACT_ADDRESS}</code>). Other visitors won't see it
            until that address is committed to <code>frontend/src/contract.json</code>.{" "}
            <button
              className="btn ghost small"
              onClick={() => {
                clearLocalDeployment();
                window.location.reload();
              }}
            >
              Forget it
            </button>
          </div>
        )}
        {loadError && <div className="banner warn">{loadError}</div>}
        {!CONTRACT_ADDRESS && tab !== "about" ? (
          <DeployShop wallet={wallet} />
        ) : (
          <>
            {tab === "shop" && <Shop {...props} />}
            {tab === "add" && <AddItem {...props} />}
            {tab === "mine" && <MyItems {...props} />}
            {tab === "activity" && <Activity refreshKey={activityKey} items={items} />}
            {tab === "about" && <About stats={stats} />}
            {tab === "admin" && <Admin {...props} shopState={shopState} />}
          </>
        )}
      </main>
      <footer className="footer container">
        Loot Bazaar · runs on the Sepolia test network · test ETH only, no real money
      </footer>
      <Toasts toasts={toasts} dismiss={dismiss} />
    </div>
  );
}
