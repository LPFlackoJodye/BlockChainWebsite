const { expect } = require("chai");
const { ethers } = require("hardhat");

const E = (v) => ethers.parseEther(v);

describe("GameItemShop", function () {
  let shop, owner, alice, bob, carol;

  beforeEach(async function () {
    [owner, alice, bob, carol] = await ethers.getSigners();
    shop = await (await ethers.getContractFactory("GameItemShop")).deploy();
  });

  const create = (signer, price = "0.01", overrides = {}) => {
    const a = {
      name: "Flaming Sword",
      description: "Deals extra fire damage",
      category: "Weapon",
      image: "icon:sword",
      rarity: 3,
      ...overrides,
    };
    return shop.connect(signer).createItem(a.name, a.description, a.category, a.image, a.rarity, E(price));
  };

  describe("creating items", function () {
    it("starts empty", async function () {
      expect(await shop.totalItems()).to.equal(0);
      expect(await shop.getItems(1, 50)).to.deep.equal([]);
    });

    it("mints the item to its creator and lists it", async function () {
      await expect(create(alice))
        .to.emit(shop, "ItemCreated")
        .withArgs(1, alice.address, "Flaming Sword", 3)
        .and.to.emit(shop, "ItemListed")
        .withArgs(1, alice.address, E("0.01"));
      expect(await shop.ownerOf(1)).to.equal(alice.address);
      const v = await shop.getItem(1);
      expect(v.forSale).to.equal(true);
      expect(v.price).to.equal(E("0.01"));
      expect(v.item.name).to.equal("Flaming Sword");
      expect(v.item.creator).to.equal(alice.address);
    });

    it("can create an item without listing it", async function () {
      await create(alice, "0");
      expect((await shop.getItem(1)).forSale).to.equal(false);
    });

    it("accepts https image links and rejects anything else", async function () {
      await create(alice, "0.01", { image: "https://example.com/sword.png" });
      await expect(create(alice, "0.01", { image: "javascript:alert(1)" })).to.be.revertedWithCustomError(
        shop,
        "InvalidInput"
      );
      await expect(create(alice, "0.01", { image: "http://example.com/a.png" })).to.be.revertedWithCustomError(
        shop,
        "InvalidInput"
      );
    });

    it("validates text fields and rarity", async function () {
      await expect(create(alice, "0.01", { name: "" })).to.be.revertedWithCustomError(shop, "InvalidInput");
      await expect(create(alice, "0.01", { name: "x".repeat(41) })).to.be.revertedWithCustomError(
        shop,
        "InvalidInput"
      );
      await expect(create(alice, "0.01", { name: 'Bad "quote"' })).to.be.revertedWithCustomError(
        shop,
        "InvalidInput"
      );
      await expect(create(alice, "0.01", { description: "line\nbreak" })).to.be.revertedWithCustomError(
        shop,
        "InvalidInput"
      );
      await expect(create(alice, "0.01", { rarity: 5 })).to.be.revertedWithCustomError(shop, "InvalidInput");
    });

    it("serves valid on-chain JSON metadata", async function () {
      await create(alice, "0.01", { name: "Ąžuolo skydas", image: "https://example.com/s.png" });
      const uri = await shop.tokenURI(1);
      expect(uri.startsWith("data:application/json;base64,")).to.equal(true);
      const json = JSON.parse(Buffer.from(uri.split(",")[1], "base64").toString("utf8"));
      expect(json.name).to.equal("Ąžuolo skydas");
      expect(json.image).to.equal("https://example.com/s.png");
      expect(json.attributes[1].value).to.equal("Epic");
    });
  });

  describe("buying", function () {
    it("moves the item and splits the payment with the 2.5% fee", async function () {
      await create(alice, "1");
      const tx = shop.connect(bob).buyItem(1, { value: E("1") });
      await expect(tx).to.changeEtherBalances([alice, bob, shop], [E("0.975"), E("-1"), E("0.025")]);
      await expect(tx).to.not.be.reverted;
      expect(await shop.ownerOf(1)).to.equal(bob.address);
      expect((await shop.getItem(1)).forSale).to.equal(false);
      expect(await shop.feesAvailable()).to.equal(E("0.025"));
      expect(await shop.totalSales()).to.equal(1);
      expect(await shop.totalVolume()).to.equal(E("1"));
    });

    it("emits ItemSold", async function () {
      await create(alice, "1");
      await expect(shop.connect(bob).buyItem(1, { value: E("1") }))
        .to.emit(shop, "ItemSold")
        .withArgs(1, alice.address, bob.address, E("1"), E("0.025"));
    });

    it("requires the exact price", async function () {
      await create(alice, "1");
      await expect(shop.connect(bob).buyItem(1, { value: E("0.5") })).to.be.revertedWithCustomError(
        shop,
        "WrongPrice"
      );
      await expect(shop.connect(bob).buyItem(1, { value: E("2") })).to.be.revertedWithCustomError(
        shop,
        "WrongPrice"
      );
    });

    it("cannot buy unlisted, sold or own items", async function () {
      await create(alice, "0");
      await expect(shop.connect(bob).buyItem(1, { value: 0 })).to.be.revertedWithCustomError(shop, "NotForSale");
      await create(alice, "1");
      await expect(shop.connect(alice).buyItem(2, { value: E("1") })).to.be.revertedWithCustomError(
        shop,
        "CannotBuyOwnItem"
      );
      await shop.connect(bob).buyItem(2, { value: E("1") });
      await expect(shop.connect(carol).buyItem(2, { value: E("1") })).to.be.revertedWithCustomError(
        shop,
        "NotForSale"
      );
    });

    it("lets a buyer re-list and resell", async function () {
      await create(alice, "1");
      await shop.connect(bob).buyItem(1, { value: E("1") });
      await shop.connect(bob).listItem(1, E("2"));
      await expect(shop.connect(carol).buyItem(1, { value: E("2") })).to.changeEtherBalance(bob, E("1.95"));
      expect(await shop.ownerOf(1)).to.equal(carol.address);
      expect((await shop.getItem(1)).item.creator).to.equal(alice.address);
    });
  });

  describe("listing management", function () {
    it("only the owner can list, re-price or cancel", async function () {
      await create(alice, "1");
      await expect(shop.connect(bob).listItem(1, E("2"))).to.be.revertedWithCustomError(shop, "NotItemOwner");
      await expect(shop.connect(bob).cancelListing(1)).to.be.revertedWithCustomError(shop, "NotItemOwner");
      await shop.connect(alice).listItem(1, E("3"));
      expect((await shop.getItem(1)).price).to.equal(E("3"));
      await expect(shop.connect(alice).cancelListing(1)).to.emit(shop, "ListingCancelled");
      expect((await shop.getItem(1)).forSale).to.equal(false);
      await expect(shop.connect(alice).cancelListing(1)).to.be.revertedWithCustomError(shop, "NotForSale");
      await expect(shop.connect(alice).listItem(1, 0)).to.be.revertedWithCustomError(shop, "InvalidInput");
    });

    it("a transfer outside the shop cancels the listing", async function () {
      await create(alice, "1");
      await shop.connect(alice).transferFrom(alice.address, carol.address, 1);
      expect((await shop.getItem(1)).forSale).to.equal(false);
      await expect(shop.connect(bob).buyItem(1, { value: E("1") })).to.be.revertedWithCustomError(
        shop,
        "NotForSale"
      );
    });
  });

  describe("views", function () {
    it("pages through items and lists a wallet's inventory", async function () {
      await create(alice, "1", { name: "A" });
      await create(bob, "1", { name: "B" });
      await create(alice, "0", { name: "C" });
      const page = await shop.getItems(1, 2);
      expect(page.map((v) => v.item.name)).to.deep.equal(["A", "B"]);
      expect((await shop.getItems(3, 10)).map((v) => v.item.name)).to.deep.equal(["C"]);
      expect(await shop.getItems(4, 10)).to.deep.equal([]);
      expect(await shop.getItems(1, 0)).to.deep.equal([]);

      await shop.connect(bob).buyItem(1, { value: E("1") });
      expect((await shop.getItemsOf(alice.address)).map((v) => v.item.name)).to.deep.equal(["C"]);
      expect((await shop.getItemsOf(bob.address)).map((v) => v.item.name)).to.deep.equal(["A", "B"]);
    });

    it("quotes the fee split", async function () {
      await create(alice, "0.04");
      const q = await shop.quote(1);
      expect(q.fee).to.equal(E("0.001"));
      expect(q.sellerGets).to.equal(E("0.039"));
    });
  });

  describe("owner", function () {
    it("withdraws collected fees", async function () {
      await create(alice, "1");
      await shop.connect(bob).buyItem(1, { value: E("1") });
      await expect(shop.connect(alice).withdrawFees(alice.address)).to.be.revertedWithCustomError(
        shop,
        "OwnableUnauthorizedAccount"
      );
      await expect(shop.withdrawFees(owner.address)).to.changeEtherBalance(owner, E("0.025"));
      expect(await shop.feesAvailable()).to.equal(0);
      expect(await shop.feesCollected()).to.equal(E("0.025"));
    });

    it("can change the fee up to 10%", async function () {
      await shop.setFee(500);
      await create(alice, "1");
      await expect(shop.connect(bob).buyItem(1, { value: E("1") })).to.changeEtherBalance(alice, E("0.95"));
      await expect(shop.setFee(1001)).to.be.revertedWithCustomError(shop, "FeeTooHigh");
      await expect(shop.connect(alice).setFee(0)).to.be.revertedWithCustomError(shop, "OwnableUnauthorizedAccount");
    });
  });
});
