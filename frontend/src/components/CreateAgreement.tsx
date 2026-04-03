import { useState, useEffect } from "react";
import {
  useWriteContract,
  useWaitForTransactionReceipt,
} from "wagmi";
import { parseEther, parseUnits, keccak256, toHex, decodeEventLog } from "viem";
import { AgreementFactoryABI } from "../abi/AgreementFactory";

const FACTORY_ADDRESS =
  (import.meta.env.VITE_FACTORY_ADDRESS as `0x${string}`) ??
  "0x0000000000000000000000000000000000000000";

interface Props {
  onCreated: (address: string) => void;
}

export function CreateAgreement({ onCreated }: Props) {
  const [payee, setPayee] = useState("");
  const [oracle, setOracle] = useState("");
  const [token, setToken] = useState("ETH");
  const [tokenAddress, setTokenAddress] = useState("");
  const [amount, setAmount] = useState("");
  const [conditionUrl, setConditionUrl] = useState("");
  const [deadlineHours, setDeadlineHours] = useState("168");
  const [error, setError] = useState("");
  const [createdAddress, setCreatedAddress] = useState("");

  const { data: hash, writeContract, isPending, reset } = useWriteContract();
  const { isLoading: isConfirming, isSuccess, data: receipt } =
    useWaitForTransactionReceipt({ hash });

  // Parse agreement address from receipt logs
  useEffect(() => {
    if (!receipt || !isSuccess) return;
    for (const log of receipt.logs) {
      try {
        const decoded = decodeEventLog({
          abi: AgreementFactoryABI,
          data: log.data,
          topics: log.topics,
        });
        if (decoded.eventName === "AgreementCreated") {
          const addr = (decoded.args as any).agreement as string;
          setCreatedAddress(addr);
          return;
        }
      } catch {
        // not our event, skip
      }
    }
  }, [receipt, isSuccess]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setCreatedAddress("");

    if (!payee || !oracle || !amount || !conditionUrl) {
      setError("All fields are required");
      return;
    }

    if (token === "ERC20" && !tokenAddress) {
      setError("Token address is required for ERC-20");
      return;
    }

    const isEth = token === "ETH";
    const resolvedToken = isEth
      ? "0x0000000000000000000000000000000000000000"
      : tokenAddress;

    const conditionSpec = JSON.stringify(
      { params: { url: conditionUrl }, type: "URL_RETURNS_200" },
    );
    const conditionHash = keccak256(toHex(conditionSpec));

    const deadlineTimestamp = BigInt(
      Math.floor(Date.now() / 1000) + parseInt(deadlineHours) * 3600
    );

    const parsedAmount = isEth ? parseEther(amount) : parseUnits(amount, 6);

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

  const handleNewAgreement = () => {
    setPayee("");
    setOracle("");
    setAmount("");
    setConditionUrl("");
    setDeadlineHours("168");
    setCreatedAddress("");
    setError("");
    reset();
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  // Show success state
  if (createdAddress) {
    const shareUrl = `${window.location.origin}${window.location.pathname}?agreement=${createdAddress}`;
    return (
      <div className="card">
        <h2>Agreement Created</h2>
        <p className="success-msg" style={{ marginBottom: "1rem" }}>
          Your escrow contract has been deployed.
        </p>

        <div className="detail-row">
          <span className="detail-label">Contract Address</span>
          <span className="detail-value">
            {createdAddress.slice(0, 10)}...{createdAddress.slice(-8)}
            <button
              className="btn-copy"
              onClick={() => copyToClipboard(createdAddress)}
              title="Copy address"
            >
              Copy
            </button>
          </span>
        </div>

        <div className="detail-row">
          <span className="detail-label">Share Link</span>
          <span className="detail-value">
            <button
              className="btn-copy"
              onClick={() => copyToClipboard(shareUrl)}
              title="Copy shareable link"
            >
              Copy Link
            </button>
          </span>
        </div>

        <p className="help-text" style={{ marginTop: "1rem" }}>
          Send the share link to your counterparty so they can view the agreement
          and confirm the terms. You still need to fund the agreement before the
          escrow is active.
        </p>

        <div className="btn-group">
          <button
            className="btn-primary"
            onClick={() => onCreated(createdAddress)}
            style={{ flex: 1 }}
          >
            View & Fund Agreement
          </button>
          <button
            className="btn-secondary"
            onClick={handleNewAgreement}
            style={{ flex: 1 }}
          >
            Create Another
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <h2>New Agreement</h2>
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label>Payee Address</label>
          <p className="help-text">Who gets paid when the condition is met?</p>
          <input
            type="text"
            placeholder="0x..."
            value={payee}
            onChange={(e) => setPayee(e.target.value)}
          />
        </div>

        <div className="form-group">
          <label>Oracle Address</label>
          <p className="help-text">
            The address authorized to verify the condition. For testing, use your
            own address and run the oracle service yourself.
          </p>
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
              <option value="ERC20">ERC-20 (USDC, etc.)</option>
            </select>
          </div>
          <div className="form-group">
            <label>Amount</label>
            <input
              type="text"
              placeholder={token === "ETH" ? "0.05" : "500"}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
        </div>

        {token === "ERC20" && (
          <div className="form-group">
            <label>Token Contract Address</label>
            <input
              type="text"
              placeholder="0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"
              value={tokenAddress}
              onChange={(e) => setTokenAddress(e.target.value)}
            />
          </div>
        )}

        <div className="form-group">
          <label>Condition URL</label>
          <p className="help-text">
            When this URL returns HTTP 200 (page loads successfully), the oracle
            will release the funds. Use the URL where the deliverable will be
            published.
          </p>
          <input
            type="text"
            placeholder="https://mypodcast.com/episodes/47"
            value={conditionUrl}
            onChange={(e) => setConditionUrl(e.target.value)}
          />
        </div>

        <div className="form-group">
          <label>Deadline</label>
          <p className="help-text">
            Hours from now. After the deadline, the payer can reclaim funds if the
            condition hasn't been met. (168 hours = 7 days)
          </p>
          <input
            type="number"
            placeholder="168"
            value={deadlineHours}
            onChange={(e) => setDeadlineHours(e.target.value)}
            min="1"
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
            ? "Deploying contract..."
            : "Create Agreement"}
        </button>

        {error && <p className="error-msg">{error}</p>}
      </form>
    </div>
  );
}
