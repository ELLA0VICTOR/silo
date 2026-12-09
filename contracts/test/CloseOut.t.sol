// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {AuthCaptureEscrow} from "../src/vendor/commerce-payments/AuthCaptureEscrow.sol";
import {ERC3009PaymentCollector} from "../src/vendor/commerce-payments/collectors/ERC3009PaymentCollector.sol";
import {IdentityRegistryUpgradeable} from "../src/vendor/erc8004/IdentityRegistryUpgradeable.sol";
import {ReputationRegistryUpgradeable} from "../src/vendor/erc8004/ReputationRegistryUpgradeable.sol";
import {Erc8004Bootstrap} from "../src/Erc8004Bootstrap.sol";
import {TestUSD} from "../src/TestUSD.sol";
import {DemoSeller, IIdentityRegistry} from "../src/DemoSeller.sol";

/// Exercises the exact contract set Silo deploys on Atlantic: a buyer's held payment is reclaimed after the
/// seller goes offline, a delivered job is rated on ERC-8004 by the buyer, and every write the Silo agent must
/// never send (wrong caller, too early, already captured) reverts.
contract CloseOutTest is Test {
    address constant MULTICALL3 = 0xcA11bde05977b3631167028862bE2a173976CA11;

    AuthCaptureEscrow escrow;
    ERC3009PaymentCollector collector;
    IdentityRegistryUpgradeable identity;
    ReputationRegistryUpgradeable reputation;
    TestUSD usd;
    DemoSeller seller;

    uint256 buyerKey = 0xB0B;
    address buyer;
    address admin = address(0xAD);

    function setUp() public {
        buyer = vm.addr(buyerKey);
        escrow = new AuthCaptureEscrow();
        collector = new ERC3009PaymentCollector(address(escrow), MULTICALL3);
        usd = new TestUSD();

        // ERC-8004 registries: proxy -> bootstrap (sets our owner) -> unmodified upstream implementation.
        Erc8004Bootstrap boot = new Erc8004Bootstrap();
        identity = IdentityRegistryUpgradeable(address(new ERC1967Proxy(
            address(boot), abi.encodeCall(Erc8004Bootstrap.initialize, (address(0), address(this)))
        )));
        identity.upgradeToAndCall(address(new IdentityRegistryUpgradeable()), abi.encodeCall(IdentityRegistryUpgradeable.initialize, ()));
        reputation = ReputationRegistryUpgradeable(address(new ERC1967Proxy(
            address(boot), abi.encodeCall(Erc8004Bootstrap.initialize, (address(identity), address(this)))
        )));
        reputation.upgradeToAndCall(
            address(new ReputationRegistryUpgradeable()), abi.encodeCall(ReputationRegistryUpgradeable.initialize, (address(identity)))
        );

        vm.prank(admin);
        seller = new DemoSeller(escrow, address(collector), IIdentityRegistry(address(identity)), "ipfs://silo-demo-seller");
        usd.mint(buyer, 100e6);
    }

    function _info(uint256 amount, uint48 authWindow, uint256 salt) internal view returns (AuthCaptureEscrow.PaymentInfo memory) {
        uint48 nowTs = uint48(block.timestamp);
        return AuthCaptureEscrow.PaymentInfo({
            operator: address(seller), payer: buyer, receiver: address(seller), token: address(usd),
            maxAmount: uint120(amount), preApprovalExpiry: nowTs + 30, authorizationExpiry: nowTs + authWindow,
            refundExpiry: nowTs + authWindow + 60, minFeeBps: 0, maxFeeBps: 0, feeReceiver: address(0), salt: salt
        });
    }

    /// The buyer's off-chain ERC-3009 ReceiveWithAuthorization, exactly as the canonical collector verifies it.
    function _sign(AuthCaptureEscrow.PaymentInfo memory info) internal view returns (bytes memory) {
        // Memory structs are references: zero the payer for the payer-agnostic nonce, then restore it.
        address payer = info.payer;
        info.payer = address(0);
        bytes32 nonce = escrow.getHash(info);
        info.payer = payer;
        bytes32 structHash = keccak256(abi.encode(
            usd.RECEIVE_WITH_AUTHORIZATION_TYPEHASH(), buyer, address(collector), info.maxAmount, 0, info.preApprovalExpiry, nonce
        ));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(buyerKey, keccak256(abi.encodePacked("\x19\x01", usd.DOMAIN_SEPARATOR(), structHash)));
        return abi.encodePacked(r, s, v);
    }

    function _open(uint256 amount, uint48 window, uint256 salt) internal returns (uint256 jobId, AuthCaptureEscrow.PaymentInfo memory info) {
        info = _info(amount, window, salt);
        bytes memory sig = _sign(info);
        vm.prank(admin);
        jobId = seller.openJob(info, amount, sig, "summarize 40 filings");
    }

    function test_offlineSellerHoldIsReclaimedByBuyerOnly() public {
        (, AuthCaptureEscrow.PaymentInfo memory info) = _open(5e6, 60, 1);
        assertEq(usd.balanceOf(buyer), 95e6, "held in escrow");

        vm.prank(admin);
        seller.setOnline(false);

        // Too early: the agent must schedule, not send.
        vm.prank(buyer);
        vm.expectRevert();
        escrow.reclaim(info);

        vm.warp(block.timestamp + 61);
        // Nobody but the payer can reclaim: no relayer or operator can rescue the funds.
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(AuthCaptureEscrow.InvalidSender.selector, admin, buyer));
        escrow.reclaim(info);

        vm.prank(buyer);
        escrow.reclaim(info);
        assertEq(usd.balanceOf(buyer), 100e6, "funds back with the buyer");

        // A second reclaim is a predicted revert the agent must never broadcast.
        vm.prank(buyer);
        vm.expectRevert();
        escrow.reclaim(info);
    }

    function test_deliveredJobIsCapturedAndRatedByBuyer() public {
        (uint256 jobId, AuthCaptureEscrow.PaymentInfo memory info) = _open(3e6, 60, 2);
        vm.prank(admin);
        seller.deliver(jobId, keccak256("result"));
        assertEq(usd.balanceOf(address(seller)), 3e6, "seller paid on delivery");

        vm.warp(block.timestamp + 61);
        vm.prank(buyer);
        vm.expectRevert(); // nothing left to reclaim after capture
        escrow.reclaim(info);

        uint256 agentId = seller.agentId();
        bytes32 paymentHash = escrow.getHash(info);
        vm.prank(buyer);
        reputation.giveFeedback(agentId, 90, 0, "x402", "delivered", "", "", paymentHash);
        assertEq(reputation.getLastIndex(agentId, buyer), 1, "one rating from the buyer");
    }

    function test_offlineSellerCannotDeliver() public {
        (uint256 jobId,) = _open(1e6, 60, 3);
        vm.startPrank(admin);
        seller.setOnline(false);
        vm.expectRevert(DemoSeller.SellerOffline.selector);
        seller.deliver(jobId, keccak256("late"));
        vm.stopPrank();
    }

    function test_anyoneCanOpenWithPayerSignatureButOnlyPayerOrAdminDelivers() public {
        AuthCaptureEscrow.PaymentInfo memory info = _info(2e6, 60, 9);
        bytes memory sig = _sign(info);
        vm.prank(address(0xCAFE)); // a stranger relays the buyer's own authorization
        uint256 jobId = seller.openJob(info, 2e6, sig, "relayed");
        vm.prank(address(0xCAFE));
        vm.expectRevert(DemoSeller.NotPayerOrAdmin.selector);
        seller.deliver(jobId, keccak256("x"));
        vm.prank(buyer);
        seller.deliver(jobId, keccak256("x"));
        assertEq(usd.balanceOf(address(seller)), 2e6);
    }

    function test_jobsAreEnumerableByPayer() public {
        _open(1e6, 60, 4);
        _open(2e6, 120, 5);
        uint256[] memory ids = seller.jobsOf(buyer);
        assertEq(ids.length, 2);
        assertEq(seller.getJob(ids[1]).amount, 2e6);
    }
}
