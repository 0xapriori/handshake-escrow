// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "forge-std/interfaces/IERC20.sol";

/// @title Agreement — Conditional escrow between two parties
/// @notice Funds are held until an oracle attests that conditions are met,
///         the deadline expires, or both parties agree to release/refund.
///         No admin keys. No upgradeability. Walkaway-test safe.
contract Agreement {
    address public immutable payer;
    address public immutable payee;
    address public immutable oracle;
    address public immutable token; // address(0) = native ETH
    uint256 public immutable amount;
    bytes32 public immutable conditionHash;
    uint256 public immutable deadline;

    enum State { Created, Funded, Released, Refunded }
    State public state;

    // Mutual action tracking
    bool public payerApprovedRelease;
    bool public payeeApprovedRelease;
    bool public payerApprovedRefund;
    bool public payeeApprovedRefund;

    event Funded(uint256 amount);
    event Released(uint256 amount);
    event Refunded(uint256 amount);
    event MutualReleaseApproved(address by);
    event MutualRefundApproved(address by);

    error OnlyPayer();
    error OnlyPayee();
    error OnlyOracle();
    error OnlyParty();
    error InvalidState(State current, State expected);
    error DeadlineNotReached();
    error DeadlinePassed();
    error IncorrectAmount();
    error TransferFailed();

    modifier onlyPayer() {
        if (msg.sender != payer) revert OnlyPayer();
        _;
    }

    modifier onlyOracle() {
        if (msg.sender != oracle) revert OnlyOracle();
        _;
    }

    modifier onlyParty() {
        if (msg.sender != payer && msg.sender != payee) revert OnlyParty();
        _;
    }

    modifier inState(State expected) {
        if (state != expected) revert InvalidState(state, expected);
        _;
    }

    constructor(
        address _payer,
        address _payee,
        address _oracle,
        address _token,
        uint256 _amount,
        bytes32 _conditionHash,
        uint256 _deadline
    ) {
        payer = _payer;
        payee = _payee;
        oracle = _oracle;
        token = _token;
        amount = _amount;
        conditionHash = _conditionHash;
        deadline = _deadline;
    }

    /// @notice Payer deposits funds into escrow
    function fund() external payable onlyPayer inState(State.Created) {
        if (token == address(0)) {
            if (msg.value != amount) revert IncorrectAmount();
        } else {
            if (msg.value != 0) revert IncorrectAmount();
            bool success = IERC20(token).transferFrom(msg.sender, address(this), amount);
            if (!success) revert TransferFailed();
        }
        state = State.Funded;
        emit Funded(amount);
    }

    /// @notice Oracle attests that conditions are met, releasing funds to payee
    function submitAttestation(bool conditionMet) external onlyOracle inState(State.Funded) {
        if (block.timestamp > deadline) revert DeadlinePassed();
        if (!conditionMet) return; // no-op if condition not met

        state = State.Released;
        _transferTo(payee);
        emit Released(amount);
    }

    /// @notice Payer reclaims funds after deadline passes without attestation
    function claimTimeout() external onlyPayer inState(State.Funded) {
        if (block.timestamp <= deadline) revert DeadlineNotReached();

        state = State.Refunded;
        _transferTo(payer);
        emit Refunded(amount);
    }

    /// @notice Either party approves mutual release (funds to payee)
    function approveMutualRelease() external onlyParty inState(State.Funded) {
        if (msg.sender == payer) payerApprovedRelease = true;
        if (msg.sender == payee) payeeApprovedRelease = true;
        emit MutualReleaseApproved(msg.sender);

        if (payerApprovedRelease && payeeApprovedRelease) {
            state = State.Released;
            _transferTo(payee);
            emit Released(amount);
        }
    }

    /// @notice Either party approves mutual refund (funds to payer)
    function approveMutualRefund() external onlyParty inState(State.Funded) {
        if (msg.sender == payer) payerApprovedRefund = true;
        if (msg.sender == payee) payeeApprovedRefund = true;
        emit MutualRefundApproved(msg.sender);

        if (payerApprovedRefund && payeeApprovedRefund) {
            state = State.Refunded;
            _transferTo(payer);
            emit Refunded(amount);
        }
    }

    function _transferTo(address recipient) internal {
        if (token == address(0)) {
            (bool success,) = recipient.call{value: amount}("");
            if (!success) revert TransferFailed();
        } else {
            bool success = IERC20(token).transfer(recipient, amount);
            if (!success) revert TransferFailed();
        }
    }
}
