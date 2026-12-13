// Copies the compiled ABI + bytecode into frontend/src/contract.json without deploying.
// The website needs the bytecode for its "Deploy the shop" button.
// Usage: npx hardhat run scripts/export.js   (keeps the address that is already there)
const fs = require("fs");
const path = require("path");
const { artifacts } = require("hardhat");

async function main() {
  const out = path.join(__dirname, "..", "..", "frontend", "src", "contract.json");
  const current = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, "utf8")) : {};
  const artifact = await artifacts.readArtifact("GameItemShop");
  const next = {
    address: current.address ?? null,
    chainId: current.chainId ?? 11155111,
    deployBlock: current.deployBlock ?? 0,
    abi: artifact.abi,
    bytecode: artifact.bytecode,
  };
  fs.writeFileSync(out, JSON.stringify(next, null, 2) + "\n");
  console.log(`Wrote ABI + bytecode to ${path.relative(process.cwd(), out)}`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
