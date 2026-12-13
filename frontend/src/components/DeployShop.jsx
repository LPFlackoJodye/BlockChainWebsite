import { useState } from "react";
import { ContractFactory } from "ethers";
import { ABI, BYTECODE, CHAIN_ID, addressLink, friendlyError, saveLocalDeployment, txLink } from "../lib/web3.js";
import { short } from "../lib/items.js";

/**
 * Shown while no shop contract is configured. Lets the future shop owner deploy the
 * contract straight from their wallet (MetaMask signs it, no private keys involved).
 */
export default function DeployShop({ wallet }) {
  const [state, setState] = useState({ step: "idle" });

  const deploy = async () => {
    setState({ step: "confirm" });
    try {
      const factory = new ContractFactory(ABI, BYTECODE, wallet.signer);
      const contract = await factory.deploy();
      const tx = contract.deploymentTransaction();
      setState({ step: "pending", hash: tx.hash });
      const receipt = await tx.wait();
      const address = await contract.getAddress();
      saveLocalDeployment({ address, deployBlock: receipt.blockNumber });
      setState({ step: "done", hash: tx.hash, address, block: receipt.blockNumber });
    } catch (e) {
      console.error(e);
      setState({ step: "error", error: friendlyError(e) });
    }
  };

  const json = state.address
    ? `"address": "${state.address}",\n"chainId": ${CHAIN_ID},\n"deployBlock": ${state.block},`
    : "";

  return (
    <div className="card prose deploy">
      <h2>🚀 Deploy the shop</h2>
      <p>
        The shop's smart contract isn't on the blockchain yet. Deploy it once from your wallet. The wallet that
        deploys it becomes the <b>shop owner</b>, which receives the sales fees and can change the fee (max 10%).
      </p>

      {!wallet && <p className="muted">Connect your wallet (top right) to continue.</p>}

      {wallet && state.step !== "done" && (
        <>
          <p>
            Owner will be: <code>{wallet.address}</code>
          </p>
          <button className="btn primary big" disabled={state.step === "confirm" || state.step === "pending"} onClick={deploy}>
            {state.step === "confirm"
              ? "Confirm in your wallet…"
              : state.step === "pending"
                ? "Deploying… waiting for a block"
                : "Deploy the shop contract"}
          </button>
          <p className="muted small">Costs only gas, roughly 0.002–0.01 Sepolia ETH depending on network load.</p>
          {state.hash && (
            <p>
              <a href={txLink(state.hash) || "#"} target="_blank" rel="noreferrer">
                View the deploy transaction ↗
              </a>
            </p>
          )}
          {state.step === "error" && <div className="banner warn">{state.error}</div>}
        </>
      )}

      {state.step === "done" && (
        <>
          <div className="banner ok">
            ✓ Shop deployed at{" "}
            <a href={addressLink(state.address) || "#"} target="_blank" rel="noreferrer">
              <code>{state.address}</code>
            </a>{" "}
            (owner {short(wallet.address)}).
          </div>
          <p>
            <b>This browser</b> now uses your new shop. To make it the shop <b>for everyone</b>, put these values into{" "}
            <code>frontend/src/contract.json</code> and commit (or send the address to whoever maintains the site):
          </p>
          <pre className="code">{json}</pre>
          <button className="btn primary" onClick={() => window.location.reload()}>
            Open the shop
          </button>
        </>
      )}
    </div>
  );
}
