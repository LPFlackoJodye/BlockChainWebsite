// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";

/**
 * @title Game Item Shop
 * @notice A player-run marketplace for virtual video game items on Sepolia.
 *
 *  - The shop starts empty. Any wallet can create an item; it is minted as an
 *    ERC-721 NFT owned by its creator and can be listed for sale right away.
 *  - Buyers pay the exact price in ETH. The seller receives the price minus the
 *    marketplace fee, the fee stays in the contract for the shop owner, and the
 *    NFT moves to the buyer in the same transaction.
 *  - Owners can re-list items they bought, change the price or take them off sale.
 *  - All item data lives on-chain, so the website needs no server or database.
 */
contract GameItemShop is ERC721, Ownable, ReentrancyGuard {
    using Strings for uint256;

    // ------------------------------------------------------------------
    // Types
    // ------------------------------------------------------------------

    struct Item {
        string name;
        string description;
        string category; // e.g. "Weapon", "Armor", "Potion", "Skin"
        string image; // "icon:<name>" for a built-in icon, or an https:// link
        uint8 rarity; // 0 Common, 1 Uncommon, 2 Rare, 3 Epic, 4 Legendary
        address creator;
        uint64 createdAt;
    }

    struct Listing {
        uint256 price; // in wei, 0 = not for sale
        address seller;
    }

    /// Everything the website needs to draw one item card.
    struct ItemView {
        uint256 id;
        address owner;
        uint256 price;
        bool forSale;
        Item item;
    }

    // ------------------------------------------------------------------
    // Configuration
    // ------------------------------------------------------------------

    uint256 public constant MAX_FEE_BPS = 1000; // fee can never exceed 10%
    uint256 public constant MAX_NAME = 40;
    uint256 public constant MAX_DESCRIPTION = 200;
    uint256 public constant MAX_CATEGORY = 24;
    uint256 public constant MAX_IMAGE = 300;
    uint8 public constant MAX_RARITY = 4;

    /// Marketplace fee in basis points (250 = 2.5%).
    uint256 public feeBps = 250;

    // ------------------------------------------------------------------
    // State
    // ------------------------------------------------------------------

    uint256 public nextId = 1;
    mapping(uint256 => Item) internal items;
    mapping(uint256 => Listing) public listings;

    uint256 public totalSales;
    uint256 public totalVolume;
    uint256 public feesCollected; // all-time
    uint256 public feesAvailable; // not yet withdrawn by the owner

    // ------------------------------------------------------------------
    // Events & errors
    // ------------------------------------------------------------------

    event ItemCreated(uint256 indexed id, address indexed creator, string name, uint8 rarity);
    event ItemListed(uint256 indexed id, address indexed seller, uint256 price);
    event ListingCancelled(uint256 indexed id, address indexed seller);
    event ItemSold(uint256 indexed id, address indexed seller, address indexed buyer, uint256 price, uint256 fee);
    event FeeChanged(uint256 feeBps);
    event FeesWithdrawn(address indexed to, uint256 amount);

    error NotItemOwner();
    error NotForSale();
    error WrongPrice(uint256 expected);
    error CannotBuyOwnItem();
    error InvalidInput(string field);
    error FeeTooHigh();
    error TransferFailed();

    constructor() ERC721("Game Item Shop", "ITEM") Ownable(msg.sender) {}

    // ------------------------------------------------------------------
    // Creating & listing
    // ------------------------------------------------------------------

    /**
     * @notice Create a new item. It is minted to you and, if price > 0, listed for sale.
     * @param image "icon:<name>" for a built-in icon, or an https:// image link.
     */
    function createItem(
        string calldata name,
        string calldata description,
        string calldata category,
        string calldata image,
        uint8 rarity,
        uint256 price
    ) external returns (uint256 id) {
        _checkText(name, 1, MAX_NAME, "name");
        _checkText(description, 0, MAX_DESCRIPTION, "description");
        _checkText(category, 1, MAX_CATEGORY, "category");
        _checkText(image, 1, MAX_IMAGE, "image");
        if (!_startsWith(image, "icon:") && !_startsWith(image, "https://")) revert InvalidInput("image");
        if (rarity > MAX_RARITY) revert InvalidInput("rarity");

        id = nextId++;
        items[id] = Item({
            name: name,
            description: description,
            category: category,
            image: image,
            rarity: rarity,
            creator: msg.sender,
            createdAt: uint64(block.timestamp)
        });
        _safeMint(msg.sender, id);
        emit ItemCreated(id, msg.sender, name, rarity);

        if (price > 0) _list(id, price);
    }

    /// Put an item you own up for sale, or change its price.
    function listItem(uint256 id, uint256 price) external {
        if (ownerOf(id) != msg.sender) revert NotItemOwner();
        if (price == 0) revert InvalidInput("price");
        _list(id, price);
    }

    /// Take your item off sale.
    function cancelListing(uint256 id) external {
        if (ownerOf(id) != msg.sender) revert NotItemOwner();
        if (listings[id].price == 0) revert NotForSale();
        delete listings[id];
        emit ListingCancelled(id, msg.sender);
    }

    function _list(uint256 id, uint256 price) internal {
        listings[id] = Listing({price: price, seller: msg.sender});
        emit ItemListed(id, msg.sender, price);
    }

    // ------------------------------------------------------------------
    // Buying
    // ------------------------------------------------------------------

    /// Buy a listed item. Send exactly the listed price.
    function buyItem(uint256 id) external payable nonReentrant {
        Listing memory l = listings[id];
        if (l.price == 0) revert NotForSale();
        if (msg.value != l.price) revert WrongPrice(l.price);
        address seller = ownerOf(id);
        if (seller == msg.sender) revert CannotBuyOwnItem();

        uint256 fee = (l.price * feeBps) / 10_000;
        delete listings[id];
        feesCollected += fee;
        feesAvailable += fee;
        totalSales += 1;
        totalVolume += l.price;

        // Move the NFT first (effects), then pay the seller (interaction).
        _transfer(seller, msg.sender, id);
        (bool ok,) = payable(seller).call{value: l.price - fee}("");
        if (!ok) revert TransferFailed();

        emit ItemSold(id, seller, msg.sender, l.price, fee);
    }

    /// Price a buyer pays and what the seller would receive after the fee.
    function quote(uint256 id) external view returns (uint256 price, uint256 fee, uint256 sellerGets) {
        price = listings[id].price;
        fee = (price * feeBps) / 10_000;
        sellerGets = price - fee;
    }

    // ------------------------------------------------------------------
    // Owner
    // ------------------------------------------------------------------

    function setFee(uint256 newFeeBps) external onlyOwner {
        if (newFeeBps > MAX_FEE_BPS) revert FeeTooHigh();
        feeBps = newFeeBps;
        emit FeeChanged(newFeeBps);
    }

    function withdrawFees(address payable to) external onlyOwner nonReentrant {
        uint256 amount = feesAvailable;
        feesAvailable = 0;
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit FeesWithdrawn(to, amount);
    }

    // ------------------------------------------------------------------
    // Views for the website
    // ------------------------------------------------------------------

    function totalItems() public view returns (uint256) {
        return nextId - 1;
    }

    function getItem(uint256 id) public view returns (ItemView memory v) {
        address owner_ = ownerOf(id); // reverts for unknown ids
        Listing memory l = listings[id];
        v = ItemView({id: id, owner: owner_, price: l.price, forSale: l.price > 0, item: items[id]});
    }

    /// Items with ids in [fromId, fromId + count), newest last.
    function getItems(uint256 fromId, uint256 count) external view returns (ItemView[] memory out) {
        uint256 total = totalItems();
        if (fromId == 0) fromId = 1;
        if (fromId > total || count == 0) return new ItemView[](0);
        uint256 end = fromId + count - 1;
        if (end > total) end = total;
        out = new ItemView[](end + 1 - fromId);
        for (uint256 id = fromId; id <= end; id++) {
            out[id - fromId] = getItem(id);
        }
    }

    /// Every item a wallet currently owns.
    function getItemsOf(address account) external view returns (ItemView[] memory out) {
        uint256 total = totalItems();
        out = new ItemView[](balanceOf(account));
        uint256 n;
        for (uint256 id = 1; id <= total && n < out.length; id++) {
            if (_ownerOf(id) == account) out[n++] = getItem(id);
        }
    }

    /// On-chain ERC-721 metadata, so wallets and explorers can show the item too.
    function tokenURI(uint256 id) public view override returns (string memory) {
        _requireOwned(id);
        Item storage it = items[id];
        string[5] memory rarityNames = ["Common", "Uncommon", "Rare", "Epic", "Legendary"];
        bytes memory json = abi.encodePacked(
            '{"name":"',
            it.name,
            '","description":"',
            it.description,
            '","attributes":[{"trait_type":"Category","value":"',
            it.category,
            '"},{"trait_type":"Rarity","value":"',
            rarityNames[it.rarity],
            '"}]',
            _startsWith(it.image, "https://") ? string.concat(',"image":"', it.image, '"') : "",
            "}"
        );
        return string.concat("data:application/json;base64,", Base64.encode(json));
    }

    // ------------------------------------------------------------------
    // Internals
    // ------------------------------------------------------------------

    /// A transfer outside the shop (e.g. from a wallet app) cancels the listing,
    /// so a stale listing can never sell an item the seller no longer has.
    function _update(address to, uint256 tokenId, address auth) internal override returns (address from) {
        from = super._update(to, tokenId, auth);
        if (from != address(0) && listings[tokenId].price != 0) {
            delete listings[tokenId];
            emit ListingCancelled(tokenId, from);
        }
    }

    /// Length check plus no quotes, backslashes or control characters,
    /// which keeps the on-chain JSON metadata valid.
    function _checkText(string calldata s, uint256 minLen, uint256 maxLen, string memory field) internal pure {
        bytes calldata b = bytes(s);
        if (b.length < minLen || b.length > maxLen) revert InvalidInput(field);
        for (uint256 i = 0; i < b.length; i++) {
            bytes1 c = b[i];
            if (c == '"' || c == "\\" || uint8(c) < 0x20 || uint8(c) == 0x7f) revert InvalidInput(field);
        }
    }

    function _startsWith(string memory s, string memory prefix) internal pure returns (bool) {
        bytes memory a = bytes(s);
        bytes memory p = bytes(prefix);
        if (a.length < p.length) return false;
        for (uint256 i = 0; i < p.length; i++) {
            if (a[i] != p[i]) return false;
        }
        return true;
    }
}
