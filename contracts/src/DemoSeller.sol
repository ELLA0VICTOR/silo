// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {AuthCaptureEscrow} from "./vendor/commerce-payments/AuthCaptureEscrow.sol";

interface IIdentityRegistry {
    function register(string memory agentURI) external returns (uint256 agentId);
}

/// @title DemoSeller
/// @notice Test fixture standing in for an x402 seller agent that takes escrowed payments through the canonical
///         AuthCaptureEscrow. It is the payment operator and the receiver, and it owns its own ERC-8004 identity,
///         so buyers can rate it. The `online` switch simulates a seller that disappears: while offline it can
///         neither deliver (capture) nor release (void) holds, which leaves the buyer's funds locked until the
///         buyer reclaims them after authorizationExpiry. Silo's agent closes out exactly those jobs.
/// @dev Permissionless so anyone can reproduce the demo from a fresh account: a job can only be opened with the payer's
///      own EIP-3009 authorization, so nobody can escrow someone else's funds. "Deliver" simulates the seller doing
///      the work and may be triggered by the job's payer or the fixture admin. Jobs are indexed by payer for free reads.
contract DemoSeller {
    using SafeERC20 for IERC20;

    struct Job {
        AuthCaptureEscrow.PaymentInfo info;
        uint256 amount;
        string description;
        bytes32 resultHash;
        bool delivered;
    }

    AuthCaptureEscrow public immutable escrow;
    address public immutable tokenCollector;
    uint256 public immutable agentId;
    address public admin;
    bool public online = true;

    Job[] private _jobs;
    mapping(address payer => uint256[] jobIds) private _jobsOf;

    event JobOpened(uint256 indexed jobId, address indexed payer, bytes32 indexed paymentInfoHash, uint256 amount, string description);
    event JobDelivered(uint256 indexed jobId, bytes32 resultHash);
    event OnlineChanged(bool online);

    error NotAdmin();
    error NotPayerOrAdmin();
    error SellerOffline();
    error WrongOperatorOrReceiver();
    error AlreadyDelivered();

    modifier onlyAdmin() {
        if (msg.sender != admin) revert NotAdmin();
        _;
    }

    modifier whenOnline() {
        if (!online) revert SellerOffline();
        _;
    }

    /// @dev Registers the seller's ERC-8004 identity during construction. The NFT is owned by this contract, so the
    ///      admin and the buyer are not owners or operators of the agent and may rate it.
    constructor(AuthCaptureEscrow escrow_, address tokenCollector_, IIdentityRegistry identity_, string memory agentURI) {
        escrow = escrow_;
        tokenCollector = tokenCollector_;
        admin = msg.sender;
        agentId = identity_.register(agentURI);
    }

    /// @notice Escrow a buyer's payment using the buyer's ERC-3009 authorization (collectorData).
    function openJob(
        AuthCaptureEscrow.PaymentInfo calldata info,
        uint256 amount,
        bytes calldata collectorData,
        string calldata description
    ) external whenOnline returns (uint256 jobId) {
        if (info.operator != address(this) || info.receiver != address(this)) revert WrongOperatorOrReceiver();
        escrow.authorize(info, amount, tokenCollector, collectorData);
        jobId = _jobs.length;
        _jobs.push(Job({info: info, amount: amount, description: description, resultHash: bytes32(0), delivered: false}));
        _jobsOf[info.payer].push(jobId);
        emit JobOpened(jobId, info.payer, escrow.getHash(info), amount, description);
    }

    /// @notice Simulate the seller delivering the job: capture the escrowed payment.
    function deliver(uint256 jobId, bytes32 resultHash) external whenOnline {
        Job storage job = _jobs[jobId];
        if (msg.sender != job.info.payer && msg.sender != admin) revert NotPayerOrAdmin();
        if (job.delivered) revert AlreadyDelivered();
        job.delivered = true;
        job.resultHash = resultHash;
        escrow.capture(job.info, job.amount, 0, address(0));
        emit JobDelivered(jobId, resultHash);
    }

    function setOnline(bool online_) external onlyAdmin {
        online = online_;
        emit OnlineChanged(online_);
    }

    function withdraw(IERC20 token, address to, uint256 amount) external onlyAdmin {
        token.safeTransfer(to, amount);
    }

    function jobCount() external view returns (uint256) {
        return _jobs.length;
    }

    function getJob(uint256 jobId) external view returns (Job memory) {
        return _jobs[jobId];
    }

    function jobsOf(address payer) external view returns (uint256[] memory) {
        return _jobsOf[payer];
    }

    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) {
        return this.onERC721Received.selector;
    }
}
