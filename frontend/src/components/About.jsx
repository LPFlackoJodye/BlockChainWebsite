import { CONTRACT_ADDRESS, addressLink } from "../lib/web3.js";

export default function About({ stats }) {
  const fee = stats ? stats.feeBps / 100 : 2.5;
  return (
    <div className="card prose">
      <h2>How it works</h2>
      <ol>
        <li>
          <b>Connect a wallet.</b> Use your browser wallet (for example Opera Wallet or MetaMask) on the <b>Sepolia</b> test network.
          The site switches the network for you.
        </li>
        <li>
          <b>Get free test ETH.</b> Sepolia ETH has no real value. Get some from a Sepolia faucet or a proof-of-work
          faucet that you "mine" in the browser.
        </li>
        <li>
          <b>Sell an item.</b> Fill in a name, category, rarity and picture. The contract mints it as an{" "}
          <b>ERC-721 NFT</b> owned by you and, if you choose, lists it at your price.
        </li>
        <li>
          <b>Buy an item.</b> Pay the listed price. In one transaction the contract moves the NFT to you, pays the seller
          the price minus a <b>{fee}% shop fee</b>, and keeps the fee for the shop owner.
        </li>
        <li>
          <b>Resell.</b> Anything you own appears under <i>My items</i>, where you can list it, change the price or take
          it off sale.
        </li>
      </ol>

      <h3>Why a blockchain?</h3>
      <ul>
        <li>
          <b>Real ownership:</b> items live in your wallet, not in a company database. Other apps and explorers can see
          them too.
        </li>
        <li>
          <b>No trusted middleman:</b> the payment and the item swap happen atomically in one transaction, so nobody
          can take the money and not deliver.
        </li>
        <li>
          <b>Transparent rules:</b> the fee is capped at 10% in the code, and every sale is public on Etherscan.
        </li>
        <li>
          <b>No server:</b> this website only reads from and writes to the contract. All data is on-chain.
        </li>
      </ul>

      {CONTRACT_ADDRESS && (
        <p>
          Contract:{" "}
          <a href={addressLink(CONTRACT_ADDRESS) || "#"} target="_blank" rel="noreferrer">
            <code>{CONTRACT_ADDRESS}</code>
          </a>
        </p>
      )}
    </div>
  );
}
