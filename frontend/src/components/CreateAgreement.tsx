import { useState } from "react";
import {
  useWriteContract,
  useWaitForTransactionReceipt,
} from "wagmi";
import { parseEther, parseUnits, keccak256, toHex } from "viem";
import { AgreementFactoryABI } from "../abi/AgreementFactory";

// Default factory address — update after deployment
const FACTORY_ADDRESS =
  (import.meta.env.VITE_FACTORY_ADDRESS as `0x${string}`) ??
  "0x0000000000000000000000000000000000000000";

export function CreateAgreement() {
  const [payee, setPayee] = useState("");
  const [oracle, setOracle] = useState("");
  const [token, setToken] = useState("ETH");
  const [tokenAddress, setTokenAddress] = useState("");
  const [amount, setAmount] = useState("");
  const [conditionUrl, setConditionUrl] = useState("");
  const [deadlineHours, setDeadlineHours] = useState("168"); // 7 days
  const [error, setError] = useState("");

  const { data: hash, writeContract, isPending } = useWriteContract();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!payee || !oracle || !amount || !conditionUrl) {
      setError("All fields are required");
      return;
    }

    const isEth = token === "ETH";
    const resolvedToken = isEth
      ? "0x0000000000000000000000000000000000000000"
      : tokenAddress;

    // Build condition hash
    const conditionSpec = JSON.stringify(
      {
        type: "URL_RETURNS_200",
        params: { url: conditionUrl },
      },
      Object.keys({
        type: "URL_RETURNS_200",
        params: { url: conditionUrl },
      }).sort()
    );
    const conditionHash = keccak256(toHex(conditionSpec));

    // Calculate deadline
    const deadlineTimestamp = BigInt(
      Math.floor(Date.now() / 1000) + parseInt(deadlineHours) * 3600
    );

    // Parse amount
    const parsedAmount = isEth
      ? parseEther(amount)
      : parseUnits(amount, 6); // Assume 6 decimals for stablecoins

    try {
      writeContract({
        address: FACTORY_ADDRESS,
        abi: AgreementFactoryABI,
        functionName: "createAgreement",
        args: [
          payee as `0x${string}`,
          oracle as `0x${string}`,
          resolvedToken as `0x${string}`,
          parsedAmount,
          conditionHash,
          deadlineTimestamp,
        ],
      });
    } catch (err: any) {
      setError(err.message || "Transaction failed");
    }
  };

  return (
    <div className="card">
      <h2>New Agreement</h2>
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label>Payee Address</label>
          <input
            type="text"
            placeholder="0x..."
            value={payee}
            onChange={(e) => setPayee(e.target.value)}
          />
        </div>

        <div className="form-group">
          <label>Oracle Address</label>
          <input
            type="text"
            placeholder="0x..."
            value={oracle}
            onChange={(e) => setOracle(e.target.value)}
          />
        </div>

        <div className="form-row">
          <div className="form-group">
            <label>Token</label>
            <select value={token} onChange={(e) => setToken(e.target.value)}>
              <option value="ETH">ETH</option>
              <option value="ERC20">ERC-20</option>
            </select>
          </div>
          <div className="form-group">
            <label>Amount</label>
            <input
              type="text"
              placeholder={token === "ETH" ? "0.1" : "500"}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
        </div>

        {token === "ERC20" && (
          <div className="form-group">
            <label>Token Address</label>
            <input
              type="text"
              placeholder="0xA0b8...eB48 (USDC)"
              value={tokenAddress}
              onChange={(e) => setTokenAddress(e.target.value)}
            />
          </div>
        )}

        <div className="form-group">
          <label>Condition URL (must return HTTP 200)</label>
          <input
            type="text"
            placeholder="https://example.com/podcast/ep47"
            value={conditionUrl}
            onChange={(e) => setConditionUrl(e.target.value)}
          />
        </div>

        <div className="form-group">
          <label>Deadline (hours from now)</label>
          <input
            type="number"
            placeholder="168"
            value={deadlineHours}
            onChange={(e) => setDeadlineHours(e.target.value)}
          />
        </div>

        <button
          type="submit"
          className="btn-primary"
          disabled={isPending || isConfirming}
        >
          {isPending
            ? "Confirm in wallet..."
            : isConfirming
            ? "Deploying..."
            : "Create Agreement"}
        </button>

        {error && <p className="error-msg">{error}</p>}
        {isSuccess && hash && (
          <div>
            <p className="success-msg">Agreement created!</p>
            <p className="tx-hash">Tx: {hash}</p>
          </div>
        )}
      </form>
    </div>
  );
}
