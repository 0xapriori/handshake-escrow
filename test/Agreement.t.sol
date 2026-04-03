// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Agreement} from "../src/Agreement.sol";
import {AgreementFactory} from "../src/AgreementFactory.sol";

contract MockERC20 {
    string public name = "MockUSDC";
    uint8 public decimals = 6;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function mint(address to, uint256 amt) external {
        balanceOf[to] += amt;
    }

    function approve(address spender, uint256 amt) external returns (bool) {
        allowance[msg.sender][spender] = amt;
        return true;
    }

    function transfer(address to, uint256 amt) external returns (bool) {
        balanceOf[msg.sender] -= amt;
        balanceOf[to] += amt;
        return true;
    }

    function transferFrom(address from, address to, uint256 amt) external returns (bool) {
        allowance[from][msg.sender] -= amt;
        balanceOf[from] -= amt;
        balanceOf[to] += amt;
        return true;
    }
}

contract AgreementTest is Test {
    Agreement public agreement;
    AgreementFactory public factory;
    MockERC20 public usdc;

    address payer = address(0x1);
    address payee = address(0x2);
    address oracle = address(0x3);

    uint256 amount = 500e6; // 500 USDC
    bytes32 conditionHash = keccak256("URL_RETURNS_200:https://example.com");
    uint256 deadline;

    function setUp() public {
        deadline = block.timestamp + 7 days;
        factory = new AgreementFactory();
        usdc = new MockERC20();

        // Deploy agreement via factory
        vm.prank(payer);
        address addr = factory.createAgreement(
            payee, oracle, address(usdc), amount, conditionHash, deadline
        );
        agreement = Agreement(addr);

        // Fund payer with USDC
        usdc.mint(payer, 1000e6);
    }

    // --- Happy path: fund + oracle attests + release ---

    function test_fullLifecycle_ERC20() public {
        // Fund
        vm.startPrank(payer);
        usdc.approve(address(agreement), amount);
        agreement.fund();
        vm.stopPrank();

        assertEq(uint8(agreement.state()), uint8(Agreement.State.Funded));
        assertEq(usdc.balanceOf(address(agreement)), amount);

        // Oracle attests
        vm.prank(oracle);
        agreement.submitAttestation(true);

        assertEq(uint8(agreement.state()), uint8(Agreement.State.Released));
        assertEq(usdc.balanceOf(payee), amount);
        assertEq(usdc.balanceOf(address(agreement)), 0);
    }

    function test_fullLifecycle_ETH() public {
        // Deploy ETH agreement
        vm.prank(payer);
        address addr = factory.createAgreement(
            payee, oracle, address(0), 1 ether, conditionHash, deadline
        );
        Agreement ethAgreement = Agreement(addr);

        // Fund with ETH
        vm.deal(payer, 2 ether);
        vm.prank(payer);
        ethAgreement.fund{value: 1 ether}();

        assertEq(address(ethAgreement).balance, 1 ether);

        // Oracle attests
        uint256 payeeBefore = payee.balance;
        vm.prank(oracle);
        ethAgreement.submitAttestation(true);

        assertEq(payee.balance, payeeBefore + 1 ether);
        assertEq(address(ethAgreement).balance, 0);
    }

    // --- Timeout refund ---

    function test_claimTimeout() public {
        vm.startPrank(payer);
        usdc.approve(address(agreement), amount);
        agreement.fund();
        vm.stopPrank();

        // Can't claim before deadline
        vm.prank(payer);
        vm.expectRevert(Agreement.DeadlineNotReached.selector);
        agreement.claimTimeout();

        // Warp past deadline
        vm.warp(deadline + 1);

        uint256 payerBefore = usdc.balanceOf(payer);
        vm.prank(payer);
        agreement.claimTimeout();

        assertEq(uint8(agreement.state()), uint8(Agreement.State.Refunded));
        assertEq(usdc.balanceOf(payer), payerBefore + amount);
    }

    // --- Mutual release ---

    function test_mutualRelease() public {
        vm.startPrank(payer);
        usdc.approve(address(agreement), amount);
        agreement.fund();
        vm.stopPrank();

        // Payer approves
        vm.prank(payer);
        agreement.approveMutualRelease();
        assertEq(uint8(agreement.state()), uint8(Agreement.State.Funded)); // not yet

        // Payee approves — triggers release
        vm.prank(payee);
        agreement.approveMutualRelease();
        assertEq(uint8(agreement.state()), uint8(Agreement.State.Released));
        assertEq(usdc.balanceOf(payee), amount);
    }

    // --- Mutual refund ---

    function test_mutualRefund() public {
        vm.startPrank(payer);
        usdc.approve(address(agreement), amount);
        agreement.fund();
        vm.stopPrank();

        uint256 payerBefore = usdc.balanceOf(payer);

        vm.prank(payee);
        agreement.approveMutualRefund();

        vm.prank(payer);
        agreement.approveMutualRefund();

        assertEq(uint8(agreement.state()), uint8(Agreement.State.Refunded));
        assertEq(usdc.balanceOf(payer), payerBefore + amount);
    }

    // --- Access control ---

    function test_onlyPayerCanFund() public {
        vm.prank(payee);
        vm.expectRevert(Agreement.OnlyPayer.selector);
        agreement.fund();
    }

    function test_onlyOracleCanAttest() public {
        vm.startPrank(payer);
        usdc.approve(address(agreement), amount);
        agreement.fund();
        vm.stopPrank();

        vm.prank(payer);
        vm.expectRevert(Agreement.OnlyOracle.selector);
        agreement.submitAttestation(true);
    }

    function test_strangerCannotApproveMutualRelease() public {
        vm.startPrank(payer);
        usdc.approve(address(agreement), amount);
        agreement.fund();
        vm.stopPrank();

        vm.prank(address(0xDEAD));
        vm.expectRevert(Agreement.OnlyParty.selector);
        agreement.approveMutualRelease();
    }

    // --- State machine ---

    function test_cannotFundTwice() public {
        vm.startPrank(payer);
        usdc.approve(address(agreement), amount);
        agreement.fund();

        usdc.approve(address(agreement), amount);
        vm.expectRevert(
            abi.encodeWithSelector(
                Agreement.InvalidState.selector,
                Agreement.State.Funded,
                Agreement.State.Created
            )
        );
        agreement.fund();
        vm.stopPrank();
    }

    function test_cannotAttestAfterDeadline() public {
        vm.startPrank(payer);
        usdc.approve(address(agreement), amount);
        agreement.fund();
        vm.stopPrank();

        vm.warp(deadline + 1);

        vm.prank(oracle);
        vm.expectRevert(Agreement.DeadlinePassed.selector);
        agreement.submitAttestation(true);
    }

    function test_attestFalseIsNoop() public {
        vm.startPrank(payer);
        usdc.approve(address(agreement), amount);
        agreement.fund();
        vm.stopPrank();

        vm.prank(oracle);
        agreement.submitAttestation(false);

        // Still funded, nothing happened
        assertEq(uint8(agreement.state()), uint8(Agreement.State.Funded));
        assertEq(usdc.balanceOf(address(agreement)), amount);
    }

    function test_wrongETHAmountReverts() public {
        vm.prank(payer);
        address addr = factory.createAgreement(
            payee, oracle, address(0), 1 ether, conditionHash, deadline
        );
        Agreement ethAgreement = Agreement(addr);

        vm.deal(payer, 2 ether);
        vm.prank(payer);
        vm.expectRevert(Agreement.IncorrectAmount.selector);
        ethAgreement.fund{value: 0.5 ether}();
    }

    // --- Factory ---

    function test_factoryEmitsEvent() public {
        vm.prank(payer);
        vm.expectEmit(false, true, true, true);
        emit AgreementFactory.AgreementCreated(
            address(0), // we don't know the address yet
            payer,
            payee,
            address(usdc),
            amount,
            conditionHash,
            deadline
        );
        factory.createAgreement(
            payee, oracle, address(usdc), amount, conditionHash, deadline
        );
    }

    function test_factorySetsPayer() public {
        vm.prank(address(0xBEEF));
        address addr = factory.createAgreement(
            payee, oracle, address(usdc), amount, conditionHash, deadline
        );
        assertEq(Agreement(addr).payer(), address(0xBEEF));
    }
}
