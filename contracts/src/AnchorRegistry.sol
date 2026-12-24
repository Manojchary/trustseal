// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {TrustRegistry} from "./TrustRegistry.sol";

/// @title AnchorRegistry
/// @notice Merkle roots of issuance batches. The block timestamp proves "issued no later than".
/// @dev Leaves are salted hashes, so a root reveals nothing about any credential or person.
contract AnchorRegistry {
    struct Batch {
        bytes32 issuerId;
        bytes32 root;
        bytes32 keyId;
        uint64 timestamp;
    }

    TrustRegistry public immutable trustRegistry;
    uint256 public nextBatchId = 1;
    mapping(uint256 => Batch) private _batches;

    event BatchAnchored(
        uint256 indexed batchId, bytes32 indexed issuerId, bytes32 root, bytes32 keyId, uint64 timestamp
    );

    error IssuerNotActive();
    error NotAllowed();
    error InvalidRoot();

    constructor(TrustRegistry trustRegistry_) {
        trustRegistry = trustRegistry_;
    }

    function anchorBatch(bytes32 issuerId, bytes32 root, bytes32 keyId) external returns (uint256 batchId) {
        if (root == bytes32(0)) revert InvalidRoot();
        if (trustRegistry.getIssuer(issuerId).status != TrustRegistry.IssuerStatus.ACTIVE) revert IssuerNotActive();
        if (!trustRegistry.canAnchor(issuerId, keyId, msg.sender)) revert NotAllowed();
        batchId = nextBatchId++;
        _batches[batchId] = Batch(issuerId, root, keyId, uint64(block.timestamp));
        emit BatchAnchored(batchId, issuerId, root, keyId, uint64(block.timestamp));
    }

    function getBatch(uint256 batchId) external view returns (Batch memory) {
        return _batches[batchId];
    }
}
