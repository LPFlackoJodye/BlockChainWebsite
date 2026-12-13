// Deploys GameItemShop and writes its address + ABI into the website.
// Usage: npx hardhat run scripts/deploy.js --network sepolia
const fs = require("fs");
const path = require("path");
const { ethers, network, artifacts } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error("No deployer account. Set PRIVATE_KEY in contracts/.env");
  const bal = await ethers.provider.getBalance(deployer.address);
  console.log(`Network:  ${network.name}`);
  console.log(`Deployer: ${deployer.address} (${ethers.formatEther(bal)} ETH)`);

  const shop = await ethers.deployContract("GameItemShop");
  const receipt = await shop.deploymentTransaction().wait();
  const address = await shop.getAddress();
  console.log(`GameItemShop deployed at ${address} (block ${receipt.blockNumber})`);

  const { chainId } = await ethers.provider.getNetwork();
  const artifact = await artifacts.readArtifact("GameItemShop");
  const out = path.join(__dirname, "..", "..", "frontend", "src", "contract.json");
  fs.writeFileSync(
    out,
    JSON.stringify(
      { address, chainId: Number(chainId), deployBlock: receipt.blockNumber, abi: artifact.abi, bytecode: artifact.bytecode },
      null,
      2
    ) + "\n"
  );
  console.log(`Wrote ${path.relative(process.cwd(), out)}`);

  if (network.name === "sepolia") {
    console.log(`\nEtherscan: https://sepolia.etherscan.io/address/${address}`);
    console.log(`Verify:    npx hardhat verify --network sepolia ${address}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
