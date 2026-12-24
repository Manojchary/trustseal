// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// @title TrustRegistry
/// @notice Public, Council-governed log of who may issue which credential types, with which keys, and when.
/// @dev Non-upgradeable. Holds no personal data: issuers are organisations, identified by keccak256(domain).
contract TrustRegistry {
    enum IssuerStatus { NONE, ACTIVE, SUSPENDED, REVOKED }

    enum Action {
        APPROVE_ISSUER,
        ADD_SCOPE,
        REMOVE_SCOPE,
        SUSPEND_ISSUER,
        REINSTATE_ISSUER,
        REVOKE_ISSUER,
        COMPROMISE_KEY,
        ROTATE_ADMIN,
        ADD_COUNCIL_MEMBER,
        REMOVE_COUNCIL_MEMBER,
        SET_THRESHOLD
    }

    struct Issuer {
        address admin;
        IssuerStatus status;
        uint64 activatedAt;
        uint64 suspendedAt;
        uint64 revokedEffectiveFrom;
        bytes32 metadataHash;
        string metadataURI;
    }

    /// @dev removedAt == 0 means the window is still open.
    struct ScopeWindow {
        uint64 addedAt;
        uint64 removedAt;
    }

    /// @dev alg 1 = ES256. Zero timestamps mean "not set".
    struct Key {
        uint8 alg;
        uint64 validFrom;
        uint64 validUntil;
        uint64 compromisedAt;
        bytes publicKey;
    }

    struct Proposal {
        Action action;
        address proposer;
        uint64 createdAt;
        uint64 thresholdMetAt;
        bool executed;
        uint8 approvals;
        bytes32 reasonHash;
        bytes data;
    }

    /// @dev Payload of an APPROVE_ISSUER proposal.
    struct Approval {
        bytes32 issuerId;
        address admin;
        bytes32[] schemaIds;
        bytes32 keyId;
        uint8 alg;
        bytes publicKey;
        bytes32 metadataHash;
        string metadataURI;
    }

    uint256 public constant MAX_SCOPE_WINDOWS = 8;
    uint256 public constant MAX_KEYS = 16;
    uint256 public constant MAX_ACTIVE_KEYS = 3;
    uint256 public constant MAX_COUNCIL = 15;

    uint64 public immutable proposalTtl;
    uint64 public immutable membershipTimelock;

    mapping(address => bool) public isCouncil;
    address[] private _council;
    uint8 public threshold;

    mapping(bytes32 => Issuer) private _issuers;
    mapping(bytes32 => mapping(bytes32 => ScopeWindow[])) private _scopes;
    mapping(bytes32 => mapping(bytes32 => Key)) private _keys;
    mapping(bytes32 => bytes32[]) private _keyIds;

    mapping(uint256 => Proposal) private _proposals;
    mapping(uint256 => mapping(address => bool)) public hasApproved;
    uint256 public proposalCount;

    event CouncilMemberAdded(address member, bytes32 reasonHash);
    event CouncilMemberRemoved(address member, bytes32 reasonHash);
    event ThresholdChanged(uint8 threshold);
    event ProposalCreated(uint256 indexed id, uint8 action, address indexed proposer, bytes32 reasonHash);
    event ProposalApproved(uint256 indexed id, address indexed approver);
    event ProposalExecuted(uint256 indexed id);
    event IssuerAuthorized(bytes32 indexed issuerId, address admin, bytes32 metadataHash, bytes32 reasonHash);
    event IssuerSuspended(bytes32 indexed issuerId, uint64 at, bytes32 reasonHash);
    event IssuerReinstated(bytes32 indexed issuerId, uint64 at, bytes32 reasonHash);
    event IssuerRevoked(bytes32 indexed issuerId, uint64 effectiveFrom, bytes32 reasonHash);
    event IssuerAdminRotated(bytes32 indexed issuerId, address oldAdmin, address newAdmin, bytes32 reasonHash);
    event ScopeAdded(bytes32 indexed issuerId, bytes32 indexed schemaId, uint64 at);
    event ScopeRemoved(bytes32 indexed issuerId, bytes32 indexed schemaId, uint64 at);
    event KeyAdded(bytes32 indexed issuerId, bytes32 indexed keyId, uint8 alg, uint64 validFrom);
    event KeyRetired(bytes32 indexed issuerId, bytes32 indexed keyId, uint64 validUntil);
    event KeyCompromised(bytes32 indexed issuerId, bytes32 indexed keyId, uint64 compromisedAt, bytes32 reasonHash);

    error NotCouncil();
    error NotIssuerAdmin();
    error IssuerNotActive();
    error InvalidStatus();
    error InvalidArgument();
    error UnknownProposal();
    error AlreadyApproved();
    error AlreadyExecuted();
    error ProposalExpired();
    error ThresholdNotMet();
    error Timelocked(uint64 executableAt);
    error UnknownKey();
    error KeyExists();
    error LimitReached();

    modifier onlyCouncil() {
        if (!isCouncil[msg.sender]) revert NotCouncil();
        _;
    }

    modifier onlyAdmin(bytes32 issuerId) {
        Issuer storage issuer = _issuers[issuerId];
        if (issuer.status == IssuerStatus.NONE || issuer.admin != msg.sender) revert NotIssuerAdmin();
        _;
    }

    constructor(address[] memory council_, uint8 threshold_, uint64 proposalTtl_, uint64 membershipTimelock_) {
        if (council_.length > MAX_COUNCIL || threshold_ == 0 || threshold_ > council_.length || proposalTtl_ == 0) {
            revert InvalidArgument();
        }
        proposalTtl = proposalTtl_;
        membershipTimelock = membershipTimelock_;
        for (uint256 i; i < council_.length; ++i) {
            _addMember(council_[i], bytes32(0));
        }
        threshold = threshold_;
        emit ThresholdChanged(threshold_);
    }

    // ───────────────────────── Governance ─────────────────────────

    /// @notice Open a proposal. The proposer's approval is counted immediately.
    function propose(Action action, bytes calldata data, bytes32 reasonHash) external onlyCouncil returns (uint256 id) {
        if (reasonHash == bytes32(0)) revert InvalidArgument();
        id = ++proposalCount;
        Proposal storage p = _proposals[id];
        p.action = action;
        p.proposer = msg.sender;
        p.createdAt = uint64(block.timestamp);
        p.reasonHash = reasonHash;
        p.data = data;
        emit ProposalCreated(id, uint8(action), msg.sender, reasonHash);
        _approve(id, p);
    }

    function approve(uint256 id) external onlyCouncil {
        Proposal storage p = _open(id);
        if (hasApproved[id][msg.sender]) revert AlreadyApproved();
        _approve(id, p);
    }

    /// @notice Execute a proposal. Approvals are recounted against the current Council, so a removed
    ///         member's earlier approval no longer counts.
    function execute(uint256 id) external {
        Proposal storage p = _open(id);
        if (_liveApprovals(id) < threshold || p.thresholdMetAt == 0) revert ThresholdNotMet();
        if (p.action >= Action.ADD_COUNCIL_MEMBER) {
            uint64 executableAt = p.thresholdMetAt + membershipTimelock;
            if (block.timestamp < executableAt) revert Timelocked(executableAt);
        }
        p.executed = true;
        _dispatch(p.action, p.data, p.reasonHash);
        emit ProposalExecuted(id);
    }

    function _open(uint256 id) private view returns (Proposal storage p) {
        p = _proposals[id];
        if (p.createdAt == 0) revert UnknownProposal();
        if (p.executed) revert AlreadyExecuted();
        if (block.timestamp > p.createdAt + proposalTtl) revert ProposalExpired();
    }

    function _approve(uint256 id, Proposal storage p) private {
        hasApproved[id][msg.sender] = true;
        p.approvals += 1;
        if (p.thresholdMetAt == 0 && _liveApprovals(id) >= threshold) p.thresholdMetAt = uint64(block.timestamp);
        emit ProposalApproved(id, msg.sender);
    }

    function _liveApprovals(uint256 id) private view returns (uint256 n) {
        for (uint256 i; i < _council.length; ++i) {
            if (hasApproved[id][_council[i]]) ++n;
        }
    }

    function _dispatch(Action action, bytes memory data, bytes32 reason) private {
        if (action == Action.APPROVE_ISSUER) {
            _approveIssuer(abi.decode(data, (Approval)), reason);
        } else if (action == Action.ADD_SCOPE) {
            (bytes32 issuerId, bytes32 schemaId) = abi.decode(data, (bytes32, bytes32));
            _requireLive(issuerId);
            _addScope(issuerId, schemaId);
        } else if (action == Action.REMOVE_SCOPE) {
            (bytes32 issuerId, bytes32 schemaId) = abi.decode(data, (bytes32, bytes32));
            _removeScope(issuerId, schemaId);
        } else if (action == Action.SUSPEND_ISSUER) {
            bytes32 issuerId = abi.decode(data, (bytes32));
            Issuer storage issuer = _issuers[issuerId];
            if (issuer.status != IssuerStatus.ACTIVE) revert InvalidStatus();
            issuer.status = IssuerStatus.SUSPENDED;
            issuer.suspendedAt = uint64(block.timestamp);
            emit IssuerSuspended(issuerId, issuer.suspendedAt, reason);
        } else if (action == Action.REINSTATE_ISSUER) {
            bytes32 issuerId = abi.decode(data, (bytes32));
            Issuer storage issuer = _issuers[issuerId];
            if (issuer.status != IssuerStatus.SUSPENDED) revert InvalidStatus();
            issuer.status = IssuerStatus.ACTIVE;
            issuer.suspendedAt = 0;
            emit IssuerReinstated(issuerId, uint64(block.timestamp), reason);
        } else if (action == Action.REVOKE_ISSUER) {
            (bytes32 issuerId, uint64 effectiveFrom) = abi.decode(data, (bytes32, uint64));
            _requireLive(issuerId);
            if (effectiveFrom == 0 || effectiveFrom > block.timestamp) revert InvalidArgument();
            Issuer storage issuer = _issuers[issuerId];
            issuer.status = IssuerStatus.REVOKED;
            issuer.revokedEffectiveFrom = effectiveFrom;
            emit IssuerRevoked(issuerId, effectiveFrom, reason);
        } else if (action == Action.COMPROMISE_KEY) {
            (bytes32 issuerId, bytes32 keyId, uint64 at) = abi.decode(data, (bytes32, bytes32, uint64));
            _compromise(issuerId, keyId, at, reason);
        } else if (action == Action.ROTATE_ADMIN) {
            (bytes32 issuerId, address newAdmin) = abi.decode(data, (bytes32, address));
            Issuer storage issuer = _issuers[issuerId];
            if (issuer.status == IssuerStatus.NONE) revert InvalidStatus();
            if (newAdmin == address(0)) revert InvalidArgument();
            emit IssuerAdminRotated(issuerId, issuer.admin, newAdmin, reason);
            issuer.admin = newAdmin;
        } else if (action == Action.ADD_COUNCIL_MEMBER) {
            _addMember(abi.decode(data, (address)), reason);
        } else if (action == Action.REMOVE_COUNCIL_MEMBER) {
            _removeMember(abi.decode(data, (address)), reason);
        } else {
            uint8 newThreshold = abi.decode(data, (uint8));
            if (newThreshold == 0 || newThreshold > _council.length) revert InvalidArgument();
            threshold = newThreshold;
            emit ThresholdChanged(newThreshold);
        }
    }

    function _addMember(address member, bytes32 reason) private {
        if (member == address(0) || isCouncil[member]) revert InvalidArgument();
        if (_council.length >= MAX_COUNCIL) revert LimitReached();
        isCouncil[member] = true;
        _council.push(member);
        emit CouncilMemberAdded(member, reason);
    }

    function _removeMember(address member, bytes32 reason) private {
        if (!isCouncil[member] || _council.length <= threshold) revert InvalidArgument();
        isCouncil[member] = false;
        for (uint256 i; i < _council.length; ++i) {
            if (_council[i] == member) {
                _council[i] = _council[_council.length - 1];
                _council.pop();
                break;
            }
        }
        emit CouncilMemberRemoved(member, reason);
    }

    // ───────────────────────── Issuers, scopes, keys ─────────────────────────

    function _approveIssuer(Approval memory a, bytes32 reason) private {
        if (_issuers[a.issuerId].status != IssuerStatus.NONE) revert InvalidStatus();
        if (a.issuerId == bytes32(0) || a.admin == address(0) || a.schemaIds.length == 0) revert InvalidArgument();
        _issuers[a.issuerId] = Issuer({
            admin: a.admin,
            status: IssuerStatus.ACTIVE,
            activatedAt: uint64(block.timestamp),
            suspendedAt: 0,
            revokedEffectiveFrom: 0,
            metadataHash: a.metadataHash,
            metadataURI: a.metadataURI
        });
        emit IssuerAuthorized(a.issuerId, a.admin, a.metadataHash, reason);
        for (uint256 i; i < a.schemaIds.length; ++i) {
            _addScope(a.issuerId, a.schemaIds[i]);
        }
        _addKey(a.issuerId, a.keyId, a.alg, a.publicKey);
    }

    function _requireLive(bytes32 issuerId) private view {
        IssuerStatus s = _issuers[issuerId].status;
        if (s != IssuerStatus.ACTIVE && s != IssuerStatus.SUSPENDED) revert InvalidStatus();
    }

    function _addScope(bytes32 issuerId, bytes32 schemaId) private {
        ScopeWindow[] storage w = _scopes[issuerId][schemaId];
        if (w.length > 0 && w[w.length - 1].removedAt == 0) revert InvalidArgument();
        if (w.length >= MAX_SCOPE_WINDOWS) revert LimitReached();
        w.push(ScopeWindow(uint64(block.timestamp), 0));
        emit ScopeAdded(issuerId, schemaId, uint64(block.timestamp));
    }

    function _removeScope(bytes32 issuerId, bytes32 schemaId) private {
        ScopeWindow[] storage w = _scopes[issuerId][schemaId];
        if (w.length == 0 || w[w.length - 1].removedAt != 0) revert InvalidArgument();
        w[w.length - 1].removedAt = uint64(block.timestamp);
        emit ScopeRemoved(issuerId, schemaId, uint64(block.timestamp));
    }

    function addKey(bytes32 issuerId, bytes32 keyId, uint8 alg, bytes calldata publicKey) external onlyAdmin(issuerId) {
        if (_issuers[issuerId].status != IssuerStatus.ACTIVE) revert IssuerNotActive();
        _addKey(issuerId, keyId, alg, publicKey);
    }

    function _addKey(bytes32 issuerId, bytes32 keyId, uint8 alg, bytes memory publicKey) private {
        if (alg != 1 || publicKey.length != 65 || publicKey[0] != 0x04 || keyId == bytes32(0)) revert InvalidArgument();
        if (_keys[issuerId][keyId].validFrom != 0) revert KeyExists();
        bytes32[] storage ids = _keyIds[issuerId];
        if (ids.length >= MAX_KEYS) revert LimitReached();
        uint256 active;
        for (uint256 i; i < ids.length; ++i) {
            Key storage k = _keys[issuerId][ids[i]];
            if (k.validUntil == 0 && k.compromisedAt == 0) ++active;
        }
        if (active >= MAX_ACTIVE_KEYS) revert LimitReached();
        _keys[issuerId][keyId] = Key(alg, uint64(block.timestamp), 0, 0, publicKey);
        ids.push(keyId);
        emit KeyAdded(issuerId, keyId, alg, uint64(block.timestamp));
    }

    function retireKey(bytes32 issuerId, bytes32 keyId) external onlyAdmin(issuerId) {
        Key storage k = _keys[issuerId][keyId];
        if (k.validFrom == 0) revert UnknownKey();
        if (k.validUntil != 0) revert InvalidArgument();
        k.validUntil = uint64(block.timestamp);
        emit KeyRetired(issuerId, keyId, k.validUntil);
    }

    /// @notice An issuer can only report a compromise as of now. Back-dating needs the Council.
    function markKeyCompromisedNow(bytes32 issuerId, bytes32 keyId, bytes32 reasonHash) external onlyAdmin(issuerId) {
        _compromise(issuerId, keyId, uint64(block.timestamp), reasonHash);
    }

    /// @dev compromisedAt can be set once and afterwards only moved earlier, never later or cleared.
    function _compromise(bytes32 issuerId, bytes32 keyId, uint64 at, bytes32 reason) private {
        Key storage k = _keys[issuerId][keyId];
        if (k.validFrom == 0) revert UnknownKey();
        if (at == 0 || at > block.timestamp || (k.compromisedAt != 0 && at >= k.compromisedAt)) revert InvalidArgument();
        k.compromisedAt = at;
        emit KeyCompromised(issuerId, keyId, at, reason);
    }

    // ───────────────────────── Views ─────────────────────────

    function getIssuer(bytes32 issuerId) external view returns (Issuer memory) {
        return _issuers[issuerId];
    }

    function getKey(bytes32 issuerId, bytes32 keyId) external view returns (Key memory) {
        return _keys[issuerId][keyId];
    }

    function getKeyIds(bytes32 issuerId) external view returns (bytes32[] memory) {
        return _keyIds[issuerId];
    }

    function getScopeWindows(bytes32 issuerId, bytes32 schemaId) external view returns (ScopeWindow[] memory) {
        return _scopes[issuerId][schemaId];
    }

    function isInScopeAt(bytes32 issuerId, bytes32 schemaId, uint64 t) external view returns (bool) {
        ScopeWindow[] storage w = _scopes[issuerId][schemaId];
        for (uint256 i; i < w.length; ++i) {
            if (t >= w[i].addedAt && (w[i].removedAt == 0 || t < w[i].removedAt)) return true;
        }
        return false;
    }

    function getCouncil() external view returns (address[] memory) {
        return _council;
    }

    function getProposal(uint256 id) external view returns (Proposal memory p, uint256 liveApprovals) {
        p = _proposals[id];
        liveApprovals = _liveApprovals(id);
    }

    /// @notice Whether `caller` may anchor a batch signed with `keyId` right now.
    function canAnchor(bytes32 issuerId, bytes32 keyId, address caller) external view returns (bool) {
        Key storage k = _keys[issuerId][keyId];
        return isActiveAdmin(issuerId, caller) && k.validFrom != 0 && k.validUntil == 0 && k.compromisedAt == 0;
    }

    function isActiveAdmin(bytes32 issuerId, address caller) public view returns (bool) {
        Issuer storage issuer = _issuers[issuerId];
        return issuer.status == IssuerStatus.ACTIVE && issuer.admin == caller;
    }

    /// @notice True in any status except NONE: suspended and revoked issuers must still be able to revoke credentials.
    function isIssuerAdmin(bytes32 issuerId, address caller) external view returns (bool) {
        Issuer storage issuer = _issuers[issuerId];
        return issuer.status != IssuerStatus.NONE && issuer.admin == caller;
    }
}
