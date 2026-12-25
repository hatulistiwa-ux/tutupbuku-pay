// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// Anchors disclosure-receipt hashes on BSC testnet (97). Hash only:
/// no amount, no recipient, no invoice contents ever go on-chain.
contract ReceiptAnchor {
    event Anchored(bytes32 indexed anchorHash, address indexed by, uint256 at);
    mapping(bytes32 => uint256) public anchoredAt;
    function anchor(bytes32 anchorHash) external {
        require(anchoredAt[anchorHash] == 0, "already anchored");
        anchoredAt[anchorHash] = block.timestamp;
        emit Anchored(anchorHash, msg.sender, block.timestamp);
    }
}
