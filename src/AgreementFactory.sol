// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Agreement} from "./Agreement.sol";

/// @title AgreementFactory — Deploys new Agreement escrow contracts
/// @notice Stateless factory. No owner. No upgradeability. No fees.
contract AgreementFactory {
    event AgreementCreated(
        address indexed agreement,
        address indexed payer,
        address indexed payee,
        address token,
        uint256 amount,
        bytes32 conditionHash,
        uint256 deadline
    );

    /// @notice Deploy a new Agreement escrow contract
    /// @param _payee Address that receives funds when conditions are met
    /// @param _oracle Address authorized to submit attestations
    /// @param _token ERC-20 token address (address(0) for native ETH)
    /// @param _amount Payment amount in token's smallest unit
    /// @param _conditionHash keccak256 hash of the condition specification
    /// @param _deadline Unix timestamp after which payer can reclaim funds
    /// @return agreement Address of the deployed Agreement contract
    function createAgreement(
        address _payee,
        address _oracle,
        address _token,
        uint256 _amount,
        bytes32 _conditionHash,
        uint256 _deadline
    ) external returns (address agreement) {
        Agreement a = new Agreement(
            msg.sender, // payer
            _payee,
            _oracle,
            _token,
            _amount,
            _conditionHash,
            _deadline
        );
        agreement = address(a);

        emit AgreementCreated(
            agreement,
            msg.sender,
            _payee,
            _token,
            _amount,
            _conditionHash,
            _deadline
        );
    }
}
