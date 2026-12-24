// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {TrustRegistry} from "../src/TrustRegistry.sol";
import {AnchorRegistry} from "../src/AnchorRegistry.sol";
import {StatusRegistry} from "../src/StatusRegistry.sol";

abstract contract Base is Test {
    TrustRegistry tr;
    AnchorRegistry ar;
    StatusRegistry sr;
    address c1 = address(0xC1);
    address c2 = address(0xC2);
    address c3 = address(0xC3);
    address admin = address(0xAD);
    bytes32 constant ISS = keccak256("eit.example");
    bytes32 constant DEGREE = keccak256("degree");
    bytes32 constant CERT = keccak256("cert");
    bytes32 constant K1 = keccak256("k1");
    bytes32 constant K2 = keccak256("k2");
    bytes32 constant REASON = keccak256("reason");

    function setUp() public virtual {
        vm.warp(1_800_000_000);
        address[] memory council = new address[](3);
        (council[0], council[1], council[2]) = (c1, c2, c3);
        tr = new TrustRegistry(council, 2, 7 days, 2 days);
        ar = new AnchorRegistry(tr);
        sr = new StatusRegistry(tr);
    }

    function pub() internal pure returns (bytes memory b) {
        b = new bytes(65);
        b[0] = 0x04;
    }

    function approvalData() internal view returns (bytes memory) {
        bytes32[] memory s = new bytes32[](1);
        s[0] = DEGREE;
        return abi.encode(TrustRegistry.Approval(ISS, admin, s, K1, 1, pub(), keccak256("meta"), "ipfs://x"));
    }

    function pass(TrustRegistry.Action a, bytes memory data) internal returns (uint256 id) {
        vm.prank(c1);
        id = tr.propose(a, data, REASON);
        vm.prank(c2);
        tr.approve(id);
        tr.execute(id);
    }

    function approveIssuer() internal {
        pass(TrustRegistry.Action.APPROVE_ISSUER, approvalData());
    }

    function anchor(bytes32 key) internal returns (uint256) {
        vm.prank(admin);
        return ar.anchorBatch(ISS, keccak256("root"), key);
    }
}

contract GovernanceTest is Base {
    function test_twoOfThreeApprovesIssuer() public {
        approveIssuer();
        TrustRegistry.Issuer memory i = tr.getIssuer(ISS);
        assertEq(uint8(i.status), uint8(TrustRegistry.IssuerStatus.ACTIVE));
        assertEq(i.admin, admin);
        assertTrue(tr.isInScopeAt(ISS, DEGREE, uint64(block.timestamp)));
        assertFalse(tr.isInScopeAt(ISS, CERT, uint64(block.timestamp)));
        assertEq(tr.getKey(ISS, K1).validFrom, block.timestamp);
    }

    function test_oneApprovalCannotExecute() public {
        vm.prank(c1);
        uint256 id = tr.propose(TrustRegistry.Action.APPROVE_ISSUER, approvalData(), REASON);
        vm.expectRevert(TrustRegistry.ThresholdNotMet.selector);
        tr.execute(id);
        vm.prank(c1);
        vm.expectRevert(TrustRegistry.AlreadyApproved.selector);
        tr.approve(id);
    }

    function test_onlyCouncilProposesAndApproves() public {
        vm.expectRevert(TrustRegistry.NotCouncil.selector);
        tr.propose(TrustRegistry.Action.APPROVE_ISSUER, approvalData(), REASON);
        vm.prank(c1);
        uint256 id = tr.propose(TrustRegistry.Action.APPROVE_ISSUER, approvalData(), REASON);
        vm.expectRevert(TrustRegistry.NotCouncil.selector);
        tr.approve(id);
    }

    function test_noDoubleExecutionOrUnknown() public {
        uint256 id = pass(TrustRegistry.Action.APPROVE_ISSUER, approvalData());
        vm.expectRevert(TrustRegistry.AlreadyExecuted.selector);
        tr.execute(id);
        vm.expectRevert(TrustRegistry.UnknownProposal.selector);
        tr.execute(99);
    }

    function test_proposalExpires() public {
        vm.prank(c1);
        uint256 id = tr.propose(TrustRegistry.Action.APPROVE_ISSUER, approvalData(), REASON);
        vm.warp(block.timestamp + 7 days + 1);
        vm.prank(c2);
        vm.expectRevert(TrustRegistry.ProposalExpired.selector);
        tr.approve(id);
    }

    function test_reasonRequired() public {
        vm.prank(c1);
        vm.expectRevert(TrustRegistry.InvalidArgument.selector);
        tr.propose(TrustRegistry.Action.APPROVE_ISSUER, approvalData(), 0);
    }

    function test_membershipIsTimelockedAndRemovedVotesDoNotCount() public {
        // c3 approves an issuer proposal, then is removed before it executes.
        vm.prank(c3);
        uint256 pending = tr.propose(TrustRegistry.Action.APPROVE_ISSUER, approvalData(), REASON);
        vm.prank(c1);
        uint256 id = tr.propose(TrustRegistry.Action.REMOVE_COUNCIL_MEMBER, abi.encode(c3), REASON);
        vm.prank(c2);
        tr.approve(id);
        vm.expectRevert(abi.encodeWithSelector(TrustRegistry.Timelocked.selector, uint64(block.timestamp + 2 days)));
        tr.execute(id);
        vm.warp(block.timestamp + 2 days);
        tr.execute(id);
        assertFalse(tr.isCouncil(c3));
        vm.prank(c1);
        tr.approve(pending);
        vm.expectRevert(TrustRegistry.ThresholdNotMet.selector);
        tr.execute(pending);
        vm.prank(c2);
        tr.approve(pending);
        tr.execute(pending);
    }

    function test_cannotDropBelowThreshold() public {
        vm.startPrank(c1);
        uint256 a = tr.propose(TrustRegistry.Action.REMOVE_COUNCIL_MEMBER, abi.encode(c3), REASON);
        uint256 t = tr.propose(TrustRegistry.Action.SET_THRESHOLD, abi.encode(uint8(3)), REASON);
        vm.stopPrank();
        vm.startPrank(c2);
        tr.approve(a);
        tr.approve(t);
        vm.stopPrank();
        vm.warp(block.timestamp + 2 days);
        tr.execute(t);
        vm.prank(c3);
        tr.approve(a);
        vm.expectRevert(TrustRegistry.InvalidArgument.selector);
        tr.execute(a);
    }

    function test_addMember() public {
        vm.prank(c1);
        uint256 id = tr.propose(TrustRegistry.Action.ADD_COUNCIL_MEMBER, abi.encode(address(0xC4)), REASON);
        vm.prank(c2);
        tr.approve(id);
        vm.warp(block.timestamp + 2 days);
        tr.execute(id);
        assertEq(tr.getCouncil().length, 4);
    }

    function test_constructorRejectsBadThreshold() public {
        address[] memory one = new address[](1);
        one[0] = c1;
        vm.expectRevert(TrustRegistry.InvalidArgument.selector);
        new TrustRegistry(one, 2, 1, 0);
    }
}

contract LifecycleTest is Base {
    function setUp() public override {
        super.setUp();
        approveIssuer();
        vm.warp(block.timestamp + 100);
    }

    function test_anchor() public {
        uint256 id = anchor(K1);
        assertEq(id, 1);
        assertEq(ar.getBatch(id).timestamp, block.timestamp);
        assertEq(anchor(K1), 2);
    }

    function test_onlyAdminWithKnownKeyAnchors() public {
        vm.expectRevert(AnchorRegistry.NotAllowed.selector);
        ar.anchorBatch(ISS, keccak256("r"), K1);
        vm.startPrank(admin);
        vm.expectRevert(AnchorRegistry.NotAllowed.selector);
        ar.anchorBatch(ISS, keccak256("r"), K2);
        vm.expectRevert(AnchorRegistry.InvalidRoot.selector);
        ar.anchorBatch(ISS, 0, K1);
    }

    function test_suspendBlocksAnchorsAndKeysButNotStatus() public {
        pass(TrustRegistry.Action.SUSPEND_ISSUER, abi.encode(ISS));
        vm.startPrank(admin);
        vm.expectRevert(AnchorRegistry.IssuerNotActive.selector);
        ar.anchorBatch(ISS, keccak256("r"), K1);
        vm.expectRevert(TrustRegistry.IssuerNotActive.selector);
        tr.addKey(ISS, K2, 1, pub());
        sr.publish(ISS, "rev", 1, keccak256("l"), "u");
        vm.stopPrank();
        pass(TrustRegistry.Action.REINSTATE_ISSUER, abi.encode(ISS));
        assertEq(tr.getIssuer(ISS).suspendedAt, 0);
        anchor(K1);
    }

    function test_revokeIsTerminalAndMayBeBackdated() public {
        uint64 from = uint64(block.timestamp - 50);
        pass(TrustRegistry.Action.REVOKE_ISSUER, abi.encode(ISS, from));
        assertEq(tr.getIssuer(ISS).revokedEffectiveFrom, from);
        vm.prank(c1);
        uint256 id = tr.propose(TrustRegistry.Action.REINSTATE_ISSUER, abi.encode(ISS), REASON);
        vm.prank(c2);
        tr.approve(id);
        vm.expectRevert(TrustRegistry.InvalidStatus.selector);
        tr.execute(id);
        vm.prank(admin);
        sr.publish(ISS, "rev", 1, keccak256("l"), "u");
    }

    function test_revokeCannotBeFutureDated() public {
        vm.prank(c1);
        uint256 id = tr.propose(TrustRegistry.Action.REVOKE_ISSUER, abi.encode(ISS, uint64(block.timestamp + 1)), REASON);
        vm.prank(c2);
        tr.approve(id);
        vm.expectRevert(TrustRegistry.InvalidArgument.selector);
        tr.execute(id);
    }

    function test_scopeHistory() public {
        uint64 t0 = uint64(block.timestamp);
        pass(TrustRegistry.Action.REMOVE_SCOPE, abi.encode(ISS, DEGREE));
        assertTrue(tr.isInScopeAt(ISS, DEGREE, t0 - 1));
        assertFalse(tr.isInScopeAt(ISS, DEGREE, t0));
        vm.warp(t0 + 10);
        pass(TrustRegistry.Action.ADD_SCOPE, abi.encode(ISS, DEGREE));
        assertFalse(tr.isInScopeAt(ISS, DEGREE, t0 + 9));
        assertTrue(tr.isInScopeAt(ISS, DEGREE, t0 + 10));
        assertEq(tr.getScopeWindows(ISS, DEGREE).length, 2);
    }

    function test_keyRotation() public {
        vm.startPrank(admin);
        tr.addKey(ISS, K2, 1, pub());
        tr.retireKey(ISS, K1);
        vm.expectRevert(AnchorRegistry.NotAllowed.selector);
        ar.anchorBatch(ISS, keccak256("r"), K1);
        ar.anchorBatch(ISS, keccak256("r"), K2);
        vm.expectRevert(TrustRegistry.KeyExists.selector);
        tr.addKey(ISS, K1, 1, pub());
        vm.expectRevert(TrustRegistry.InvalidArgument.selector);
        tr.addKey(ISS, keccak256("bad"), 1, hex"01");
    }

    function test_maxThreeActiveKeys() public {
        vm.startPrank(admin);
        tr.addKey(ISS, "a", 1, pub());
        tr.addKey(ISS, "b", 1, pub());
        vm.expectRevert(TrustRegistry.LimitReached.selector);
        tr.addKey(ISS, "c", 1, pub());
    }

    function test_compromiseOnlyMovesEarlier() public {
        vm.expectRevert(TrustRegistry.NotIssuerAdmin.selector);
        tr.markKeyCompromisedNow(ISS, K1, REASON);
        vm.prank(admin);
        tr.markKeyCompromisedNow(ISS, K1, REASON);
        uint64 at = uint64(block.timestamp);
        assertEq(tr.getKey(ISS, K1).compromisedAt, at);
        vm.warp(at + 5);
        vm.prank(admin);
        vm.expectRevert(TrustRegistry.InvalidArgument.selector);
        tr.markKeyCompromisedNow(ISS, K1, REASON);
        pass(TrustRegistry.Action.COMPROMISE_KEY, abi.encode(ISS, K1, at - 20));
        assertEq(tr.getKey(ISS, K1).compromisedAt, at - 20);
    }

    function test_rotateAdmin() public {
        pass(TrustRegistry.Action.ROTATE_ADMIN, abi.encode(ISS, address(0xBEEF)));
        vm.prank(admin);
        vm.expectRevert(AnchorRegistry.NotAllowed.selector);
        ar.anchorBatch(ISS, keccak256("r"), K1);
    }

    function test_statusVersionsIncreaseAndListsBelongToIssuer() public {
        vm.startPrank(admin);
        sr.publish(ISS, "rev", 2, keccak256("a"), "u");
        vm.expectRevert(StatusRegistry.VersionNotIncreasing.selector);
        sr.publish(ISS, "rev", 2, keccak256("b"), "u");
        vm.expectRevert(StatusRegistry.InvalidHash.selector);
        sr.publish(ISS, "rev", 3, 0, "u");
        vm.stopPrank();
        vm.expectRevert(StatusRegistry.NotIssuerAdmin.selector);
        sr.publish(ISS, "rev", 3, keccak256("b"), "u");
        assertEq(sr.latest(sr.listIdOf(ISS, "rev")).hash, keccak256("a"));
    }

    function testFuzz_scopeWindow(uint32 gap, uint32 probe) public {
        uint64 start = tr.getIssuer(ISS).activatedAt;
        uint64 removed = uint64(block.timestamp) + gap;
        vm.warp(removed);
        pass(TrustRegistry.Action.REMOVE_SCOPE, abi.encode(ISS, DEGREE));
        assertEq(tr.isInScopeAt(ISS, DEGREE, start + probe), start + probe < removed);
    }
}

/// @dev Random governance and issuer actions; the invariants below must survive any sequence.
contract Handler is Base {
    uint64 public lowestCompromise = type(uint64).max;
    bool public compromiseIncreased;
    bool public anchoredWhileBlocked;
    bool public revokedLeft;

    function setUp() public override {}

    function init(TrustRegistry t, AnchorRegistry a) external {
        (tr, ar) = (t, a);
    }

    function gov(uint8 a, uint32 back, bool two, uint32 skip_) external {
        vm.warp(block.timestamp + skip_ % 1 hours);
        TrustRegistry.Action action = TrustRegistry.Action(a % 7);
        bytes memory data = abi.encode(ISS);
        if (action == TrustRegistry.Action.APPROVE_ISSUER) data = approvalData();
        else if (a % 7 < 3) data = abi.encode(ISS, DEGREE);
        else if (action == TrustRegistry.Action.REVOKE_ISSUER) data = abi.encode(ISS, uint64(block.timestamp) - back % 1000);
        else if (action == TrustRegistry.Action.COMPROMISE_KEY) data = abi.encode(ISS, K1, uint64(block.timestamp) - back % 1000);
        bool wasRevoked = tr.getIssuer(ISS).status == TrustRegistry.IssuerStatus.REVOKED;
        vm.prank(c1);
        uint256 id = tr.propose(action, data, REASON);
        if (two) {
            vm.prank(c2);
            tr.approve(id);
        }
        try tr.execute(id) {
            if (!two) revert("executed without threshold");
        } catch {}
        if (wasRevoked && tr.getIssuer(ISS).status != TrustRegistry.IssuerStatus.REVOKED) revokedLeft = true;
        uint64 at = tr.getKey(ISS, K1).compromisedAt;
        if (at != 0) {
            if (at > lowestCompromise) compromiseIncreased = true;
            lowestCompromise = at;
        } else if (lowestCompromise != type(uint64).max) {
            compromiseIncreased = true;
        }
    }

    function tryAnchor() external {
        bool ok = tr.canAnchor(ISS, K1, admin);
        vm.prank(admin);
        try ar.anchorBatch(ISS, keccak256("r"), K1) {
            if (!ok) anchoredWhileBlocked = true;
        } catch {}
    }
}

contract InvariantTest is Base {
    Handler h;

    function setUp() public override {
        super.setUp();
        h = new Handler();
        h.init(tr, ar);
        targetContract(address(h));
        bytes4[] memory s = new bytes4[](2);
        (s[0], s[1]) = (Handler.gov.selector, Handler.tryAnchor.selector);
        targetSelector(FuzzSelector(address(h), s));
    }

    function invariant_rulesHold() public view {
        assertFalse(h.compromiseIncreased());
        assertFalse(h.anchoredWhileBlocked());
        assertFalse(h.revokedLeft());
        assertLe(tr.threshold(), tr.getCouncil().length);
        if (tr.getIssuer(ISS).status == TrustRegistry.IssuerStatus.NONE) {
            assertEq(tr.getKeyIds(ISS).length, 0);
            assertEq(tr.getScopeWindows(ISS, DEGREE).length, 0);
            assertEq(ar.nextBatchId(), 1);
        }
        for (uint256 i = 1; i <= tr.proposalCount(); ++i) {
            (TrustRegistry.Proposal memory p, uint256 live) = tr.getProposal(i);
            if (p.executed) assertGe(live, tr.threshold());
        }
    }
}
