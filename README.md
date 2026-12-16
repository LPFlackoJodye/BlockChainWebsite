# Loot Bazaar: a game item shop on Sepolia

A player-run marketplace for virtual video game items, built for the VU *Blokų grandinių programavimas* project.

- The shop **starts empty**. Anyone who connects a wallet can **create an item** (name, description, category,
  rarity, picture). Each item is minted as an **ERC-721 NFT** owned by its creator.
- Items can be **listed for sale** in Sepolia ETH. A buyer pays the price, and in **one transaction** the NFT moves to
  the buyer, the seller gets the price minus a **2.5% shop fee**, and the fee stays in the contract for the shop owner.
- Owners can **re-list** what they bought, **change the price** or **take items off sale**.
- An **activity feed** shows every creation, listing and sale, read straight from the contract's events.
- **No backend.** All data lives on-chain, and the website is a static page (hosted free on GitHub Pages).

```
contracts/   Solidity contract, tests and deploy script (Hardhat)
frontend/    React + ethers.js website (Vite)
.github/     CI: contract tests, and website deploy to GitHub Pages
```

## 1. Prerequisites

- **Node.js 22** or newer
- A browser wallet, e.g. **Opera Wallet** or MetaMask, switched to the **Sepolia** test network
- Some **Sepolia ETH** (free test money). Get it from a Sepolia faucet, e.g. the proof-of-work faucet at
  `sepolia-faucet.pk910.de` (you "mine" it in the browser), or the Google Cloud / Alchemy Sepolia faucets.

## 2. Test the contract

```bash
cd contracts
npm install
npm test          # 21 tests: creating, listing, buying, fees, re-listing, validation, owner and admin functions
```

## 3. Deploy the contract to Sepolia (once)

### Option A: from the website with MetaMask (easiest)

While no contract address is set, the website shows a **Deploy the shop** page.

1. Open the site, **Connect wallet** (MetaMask on Sepolia) and click **Deploy the shop contract**.
2. Confirm in MetaMask. The connected account becomes the **shop owner**, which receives the fees.
3. The page shows the new `address` and `deployBlock`. Put them into `frontend/src/contract.json` and commit, so every
   visitor uses that shop. Until then, only your browser uses it.

No private key or terminal needed.

### Option B: from the command line

1. Make a **test-only** wallet account and fund it with Sepolia ETH. Never use a wallet that holds real money.
2. Export its private key from your wallet and put it in `contracts/.env`:

   ```bash
   cd contracts
   cp .env.example .env
   # edit .env → PRIVATE_KEY=0x...
   ```

3. Deploy:

   ```bash
   npm run deploy:sepolia
   ```

   This prints the contract address and **writes it into `frontend/src/contract.json`**, so the website knows where
   the shop lives. Commit that file.

   The deploying account becomes the **shop owner**, which means it receives the fees (`withdrawFees`) and can change
   the fee (capped at 10% in code).

4. (Optional) Verify the source on Etherscan so anyone can read it:
   `npx hardhat verify --network sepolia <address>` (needs `ETHERSCAN_API_KEY` in `.env`).

## 4. Run the website

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

### Put it online (GitHub Pages)

1. In the GitHub repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Push to `main`. The *Deploy website to GitHub Pages* workflow builds `frontend/` and publishes it at
   `https://<your-username>.github.io/BlockChainWebsite/`.

Because the site is static and the data is on Sepolia, it stays live with nothing to keep running.

### Fully local mode (no Sepolia needed)

Handy for development: a local chain with 10,000 fake ETH per account.

```bash
cd contracts
npx hardhat node                 # terminal 1: local chain on http://127.0.0.1:8545
npm run deploy:local             # terminal 2: deploys and points the website at the local chain
cd ../frontend && npm run dev
```

Import one of the private keys printed by `hardhat node` into your wallet. Before pushing, run
`npm run deploy:sepolia` again so `contract.json` points at Sepolia.

## 5. How it works (for the defence)

### Contract: `contracts/contracts/GameItemShop.sol`

| Function | Who | What it does |
| --- | --- | --- |
| `createItem(name, description, category, image, rarity, price)` | anyone | Mints a new item NFT to the caller and lists it if `price > 0` |
| `listItem(id, price)` | item owner | Puts the item up for sale or changes the price |
| `cancelListing(id)` | item owner | Takes the item off sale |
| `buyItem(id)` *(payable)* | anyone but the owner | Pays exactly the price, NFT goes to the buyer, seller gets price − fee |
| `withdrawFees(to)` / `setFee(bps)` | shop owner | Collects fees / changes the fee (max 10%) |
| `addAdmin(addr)` / `removeAdmin(addr)` | shop owner | Adds or removes a moderator (the deployer is the first admin) |
| `removeItem(id, reason)` | admin | Deletes an item: burns its NFT and removes its listing |
| `setPostingOpen(bool)` | admin | Opens or closes posting. While closed, only admins can create items; trading still works |
| `getItems(from, count)`, `getItemsOf(addr)`, `getItem(id)`, `quote(id)` | view | Data for the website |
| `isAdmin(addr)`, `getAdmins()`, `postingOpen()`, `activeItems()` | view | Admin and moderation state |
| `tokenURI(id)` | view | On-chain JSON metadata, so wallets and explorers can show items too |

**Why use a blockchain for this?**
- **Real ownership.** Items sit in the player's wallet as standard ERC-721 NFTs, not in a company database.
- **No trusted middleman.** Payment and item transfer happen **atomically**: either both happen or neither does.
- **Transparent rules.** The fee and its 10% cap are in public code, and every sale is visible on Etherscan.
- **No server.** The website only reads from and writes to the contract.

**Security choices**
- `ReentrancyGuard` and *checks → effects → interactions* in `buyItem`: the listing is deleted and the NFT moved
  **before** ETH is sent to the seller.
- **Exact price** required, so nobody overpays by accident and nothing is left stuck in the contract.
- If an item is transferred outside the shop (e.g. from a wallet app), its **listing is cancelled automatically**, so
  a stale listing can never sell an item the seller no longer has.
- **Input validation** on-chain: length limits, no quotes, backslashes or control characters (this keeps the on-chain
  JSON valid), and images must be a built-in `icon:` or an `https://` link (no `javascript:` or `http:`).
- Fees are kept separately (`feesAvailable`) and only the owner (OpenZeppelin `Ownable`) can withdraw them.
- **Roles:** the owner manages admins and fees; admins moderate (remove items, open or close posting) through the
  `onlyAdmin` modifier. The website shows an **Admin** tab only to admin wallets, but the contract enforces it.

### Website: `frontend/`

- Reads the shop through a **public Sepolia RPC**, so visitors can browse **without a wallet**.
- Finds wallets with **EIP-6963** (Opera Wallet, MetaMask… are all listed), and switches or adds the Sepolia
  network automatically.
- Each transaction shows *confirm in wallet → waiting for block → confirmed*, with an Etherscan link.
- Refreshes about every 15 s (Sepolia makes a block every ~12 s).

### Demo script

1. Open the site: the shop is empty.
2. Wallet A: **Sell an item** → create "Flaming Sword", Epic, 0.002 ETH → it appears in the shop.
3. Wallet B: **Buy** it → show the Etherscan transaction (one tx: NFT to B, ETH to A, 2.5% fee kept).
4. Wallet B: **My items** → re-list it for 0.003 ETH.
5. **Activity** tab: the whole history, read from the blockchain.
