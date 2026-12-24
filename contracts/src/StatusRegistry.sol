// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {TrustRegistry} from "./TrustRegistry.sol";

/// @title StatusRegistry
/// @notice Latest hash of each issuer's off-chain status list, so nobody can serve a stale or forged one.
contract StatusRegistry {
    struct ListState {
        bytes32 issuerId;
        uint64 version;
        bytes32 hash;
        uint64 updatedAt;
        string uri;
    }

    TrustRegistry public immutable trustRegistry;
    mapping(bytes32 => ListState) private _lists;

    event StatusListPublished(
        bytes32 indexed listId, bytes32 indexed issuerId, uint64 version, bytes32 hash, string uri
    );

    error NotIssuerAdmin();
    error VersionNotIncreasing();
    error InvalidHash();

    constructor(TrustRegistry trustRegistry_) {
        trustRegistry = trustRegistry_;
    }

    /// @param slot Which of the issuer's lists this is, e.g. keccak256("revocation/1"). The list ID is derived
    ///        from the issuer, so one issuer can never claim another's list.
    function publish(bytes32 issuerId, bytes32 slot, uint64 version, bytes32 hash, string calldata uri) external {
        if (!trustRegistry.isIssuerAdmin(issuerId, msg.sender)) revert NotIssuerAdmin();
        if (hash == bytes32(0)) revert InvalidHash();
        bytes32 listId = listIdOf(issuerId, slot);
        ListState storage list = _lists[listId];
        if (version <= list.version) revert VersionNotIncreasing();
        _lists[listId] = ListState(issuerId, version, hash, uint64(block.timestamp), uri);
        emit StatusListPublished(listId, issuerId, version, hash, uri);
    }

    function listIdOf(bytes32 issuerId, bytes32 slot) public pure returns (bytes32) {
        return keccak256(abi.encode(issuerId, slot));
    }

    function latest(bytes32 listId) external view returns (ListState memory) {
        return _lists[listId];
    }
}
