import { useState, useEffect } from "react";
import {
  useAccount,
  useReadContracts,
  useWriteContract,
  useWaitForTransactionReceipt,
  useChainId,
} from "wagmi";
import { formatEther, formatUnits } from "viem";
import { AgreementABI } from "../abi/Agreement";

const STATE_NAMES = ["Created", "Funded", "Released", "Refunded"] as const;
const STATE_CLASSES = [
  "status-created",
  "status-funded",
  "status-released",
  "status-refunded",
];

const ETHERSCAN_URLS: Record<number, string> = {
  1: "https://etherscan.io",
  11155111: "https://sepolia.etherscan.io",
};

interface Props {
  initialAddress?: string;
}

export function ViewAgreement({ initialAddress = "" }: Props) {
  const { address } = useAccount();
  const chainId = useChainId();
  const [agreementAddress, setAgreementAddress] = useState(initialAddress);
  const [lookupAddress, setLookupAddress] = useState<`0x${string}` | "">(
    initialAddress ? (initialAddress as `0x${string}`) : ""
  );

  // Update if initialAddress changes (e.g., from deep link or navigation)
  useEffect(() => {
    if (initialAddress) {
      setAgreementAddress(initialAddress);
      setLookupAddress(initialAddress as `0x${string}`);
    }
  }, [initialAddress]);

  const contractConfig = {
    address: lookupAddress as `0x${string}`,
    abi: AgreementABI,
  };

  const { data, isLoading, refetch } = useReadContracts({
    contracts: lookupAddress
      ? [
          { ...contractConfig, functionName: "payer" },
          { ...contractConfig, functionName: "payee" },
          { ...contractConfig, functionName: "oracle" },
          { ...contractConfig, functionName: "token" },
          { ...contractConfig, functionName: "amount" },
          { ...contractConfig, functionName: "conditionHash" },
          { ...contractConfig, functionName: "deadline" },
          { ...contractConfig, functionName: "state" },
          { ...contractConfig, functionName: "payerApprovedRelease" },
          { ...contractConfig, functionName: "payeeApprovedRelease" },
          { ...contractConfig, functionName: "payerApprovedRefund" },
          { ...contractConfig, functionName: "payeeApprovedRefund" },
        ]
      : [],
  });

  const {
    data: txHash,
    writeContract,
    isPending,
    reset: resetTx,
  } = useWriteContract();
  const { isLoading: isConfirming, isSuccess: txSuccess } =
    useWaitForTransactionReceipt({ hash: txHash });

  // Refetch contract state after tx confirms
  useEffect(() => {
    if (txSuccess) {
      refetch();
    }
  }, [txSuccess, refetch]);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (agreementAddress) {
      setLookupAddress(agreementAddress as `0x${string}`);
      window.history.replaceState(null, "", `?agreement=${agreementAddress}`);
    }
  };

  const payer = data?.[0]?.result as string | undefined;
  const payee = data?.[1]?.result as string | undefined;
  const oracle = data?.[2]?.result as string | undefined;
  const token = data?.[3]?.result as string | undefined;
  const amount = data?.[4]?.result as bigint | undefined;
  const conditionHash = data?.[5]?.result as `0x${string}` | undefined;
  const deadline = data?.[6]?.result as bigint | undefined;
  const state = data?.[7]?.result as number | undefined;
  const payerApprovedRelease = data?.[8]?.result as boolean | undefined;
  const payeeApprovedRelease = data?.[9]?.result as boolean | undefined;
  const payerApprovedRefund = data?.[10]?.result as boolean | undefined;
  const payeeApprovedRefund = data?.[11]?.result as boolean | undefined;

  const isEth = token === "0x0000000000000000000000000000000000000000";
  const isPayer = address && payer && address.toLowerCase() === payer.toLowerCase();
  const isPayee = address && payee && address.toLowerCase() === payee.toLowerCase();
  const isFunded = state === 1;
  const isTerminal = state === 2 || state === 3;
  const etherscanBase = ETHERSCAN_URLS[chainId] || ETHERSCAN_URLS[11155111];

  const deadlinePassed = deadline
    ? Number(deadline) * 1000 < Date.now()
    : false;

  const formatAmount = () => {
    if (amount === undefined) return "...";
    if (isEth) return `${formatEther(amount)} ETH`;
    return `${formatUnits(amount, 6)} tokens`;
  };

  const formatDeadline = () => {
    if (deadline === undefined) return "...";
    const d = new Date(Number(deadline) * 1000);
    const now = Date.now();
    const remaining = Number(deadline) * 1000 - now;
    if (remaining <= 0) return `${d.toLocaleString()} (expired)`;
    const hours = remaining / 3_600_000;
    if (hours < 24) return `${d.toLocaleString()} (${hours.toFixed(1)}h remaining)`;
    return `${d.toLocaleString()} (${(hours / 24).toFixed(1)} days remaining)`;
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  const etherscanLink = (addr: string) => `${etherscanBase}/address/${addr}`;

  const handleFund = () => {
    if (!lookupAddress || amount === undefined) return;
    resetTx();
    writeContract({
      address: lookupAddress as `0x${string}`,
      abi: AgreementABI,
      functionName: "fund",
      value: isEth ? amount : 0n,
    });
  };

  const handleClaimTimeout = () => {
    if (!lookupAddress) return;
    resetTx();
    writeContract({
      address: lookupAddress as `0x${string}`,
      abi: AgreementABI,
      functionName: "claimTimeout",
    });
  };

  const handleMutualRelease = () => {
    if (!lookupAddress) return;
    resetTx();
    writeContract({
      address: lookupAddress as `0x${string}`,
      abi: AgreementABI,
      functionName: "approveMutualRelease",
    });
  };

  const handleMutualRefund = () => {
    if (!lookupAddress) return;
    resetTx();
    writeContract({
      address: lookupAddress as `0x${string}`,
      abi: AgreementABI,
      functionName: "approveMutualRefund",
    });
  };

  const shareUrl = lookupAddress
    ? `${window.location.origin}${window.location.pathname}?agreement=${lookupAddress}`
    : "";

  // Check if data loaded but contract doesn't exist (all results errored)
  const contractNotFound =
    lookupAddress && data && data.every((d) => d.status === "failure");

  return (
    <div>
      <div className="card">
        <h2>Look Up Agreement</h2>
        <form onSubmit={handleLookup}>
          <div className="form-group">
            <label>Agreement Address</label>
            <input
              type="text"
              placeholder="0x..."
              value={agreementAddress}
              onChange={(e) => setAgreementAddress(e.target.value)}
            />
          </div>
          <button type="submit" className="btn-primary" disabled={isLoading}>
            {isLoading ? "Loading..." : "Look Up"}
          </button>
        </form>
      </div>

      {contractNotFound && (
        <div className="card">
          <p className="error-msg">
            No agreement found at this address. Double-check the address and make
            sure you're on the correct network.
          </p>
        </div>
      )}

      {lookupAddress && data && state !== undefined && !contractNotFound && (
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
            <h2 style={{ marginBottom: 0 }}>Agreement Details</h2>
            <span className={`status-badge ${STATE_CLASSES[state]}`}>
              {STATE_NAMES[state]}
            </span>
          </div>

          {/* Contextual status message */}
          <p className="help-text" style={{ marginBottom: "1rem" }}>
            {state === 0 && isPayer && "This agreement needs to be funded before the escrow is active."}
            {state === 0 && isPayee && "Waiting for the payer to deposit funds."}
            {state === 0 && !isPayer && !isPayee && "This agreement has not been funded yet."}
            {state === 1 && "Funds are locked in escrow. Waiting for the oracle to verify the condition."}
            {state === 2 && "Funds have been released to the payee. This agreement is complete."}
            {state === 3 && "Funds have been returned to the payer. This agreement is complete."}
          </p>

          <div className="detail-row">
            <span className="detail-label">Contract</span>
            <span className="detail-value">
              <a href={etherscanLink(lookupAddress)} target="_blank" rel="noopener noreferrer" className="etherscan-link">
                {lookupAddress.slice(0, 8)}...{lookupAddress.slice(-6)}
              </a>
              <button className="btn-copy" onClick={() => copyToClipboard(lookupAddress)} title="Copy">Copy</button>
            </span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Payer</span>
            <span className="detail-value">
              <a href={etherscanLink(payer!)} target="_blank" rel="noopener noreferrer" className="etherscan-link">
                {payer?.slice(0, 8)}...{payer?.slice(-6)}
              </a>
              {isPayer && <span className="you-badge">you</span>}
            </span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Payee</span>
            <span className="detail-value">
              <a href={etherscanLink(payee!)} target="_blank" rel="noopener noreferrer" className="etherscan-link">
                {payee?.slice(0, 8)}...{payee?.slice(-6)}
              </a>
              {isPayee && <span className="you-badge">you</span>}
            </span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Oracle</span>
            <span className="detail-value">
              <a href={etherscanLink(oracle!)} target="_blank" rel="noopener noreferrer" className="etherscan-link">
                {oracle?.slice(0, 8)}...{oracle?.slice(-6)}
              </a>
            </span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Amount</span>
            <span className="detail-value">{formatAmount()}</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Token</span>
            <span className="detail-value">{isEth ? "Native ETH" : token?.slice(0, 8) + "..." + token?.slice(-6)}</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Deadline</span>
            <span className="detail-value" style={{ color: deadlinePassed && isFunded ? "var(--warning)" : undefined }}>
              {formatDeadline()}
            </span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Condition Hash</span>
            <span className="detail-value">
              {conditionHash?.slice(0, 10)}...{conditionHash?.slice(-8)}
              <button className="btn-copy" onClick={() => copyToClipboard(conditionHash || "")} title="Copy">Copy</button>
            </span>
          </div>

          {/* Share link */}
          {!isTerminal && (
            <div className="detail-row">
              <span className="detail-label">Share</span>
              <span className="detail-value">
                <button className="btn-copy" onClick={() => copyToClipboard(shareUrl)} title="Copy shareable link">
                  Copy Link
                </button>
              </span>
            </div>
          )}

          {/* Actions: Created state - Fund */}
          {state === 0 && isPayer && (
            <div className="btn-group">
              <button
                className="btn-primary"
                onClick={handleFund}
                disabled={isPending || isConfirming}
                style={{ flex: 1 }}
              >
                {isPending ? "Confirm in wallet..." : isConfirming ? "Funding..." : `Fund ${formatAmount()}`}
              </button>
            </div>
          )}

          {/* Actions: Funded state */}
          {isFunded && (
            <>
              <div className="detail-row" style={{ marginTop: "0.5rem" }}>
                <span className="detail-label">Mutual Release</span>
                <span className="detail-value">
                  Payer: {payerApprovedRelease ? "Approved" : "Pending"} / Payee:{" "}
                  {payeeApprovedRelease ? "Approved" : "Pending"}
                </span>
              </div>
              <div className="detail-row">
                <span className="detail-label">Mutual Refund</span>
                <span className="detail-value">
                  Payer: {payerApprovedRefund ? "Approved" : "Pending"} / Payee:{" "}
                  {payeeApprovedRefund ? "Approved" : "Pending"}
                </span>
              </div>

              {(isPayer || isPayee) && (
                <div className="btn-group">
                  <button
                    className="btn-secondary btn-small"
                    onClick={handleMutualRelease}
                    disabled={isPending || isConfirming}
                    title="Both parties must approve to release funds to payee"
                  >
                    {isPending ? "..." : "Approve Release"}
                  </button>
                  <button
                    className="btn-secondary btn-small"
                    onClick={handleMutualRefund}
                    disabled={isPending || isConfirming}
                    title="Both parties must approve to refund funds to payer"
                  >
                    {isPending ? "..." : "Approve Refund"}
                  </button>
                  {isPayer && deadlinePassed && (
                    <button
                      className="btn-secondary btn-small"
                      onClick={handleClaimTimeout}
                      disabled={isPending || isConfirming}
                      title="Deadline has passed — reclaim escrowed funds"
                    >
                      {isPending ? "..." : "Claim Timeout"}
                    </button>
                  )}
                  <button
                    className="btn-secondary btn-small"
                    onClick={() => { resetTx(); refetch(); }}
                  >
                    Refresh
                  </button>
                </div>
              )}

              {isPayer && !deadlinePassed && (
                <p className="help-text" style={{ marginTop: "0.5rem" }}>
                  Timeout claim will be available after the deadline passes.
                </p>
              )}
            </>
          )}

          {/* Tx feedback */}
          {txSuccess && txHash && (
            <div style={{ marginTop: "0.75rem" }}>
              <p className="success-msg">Transaction confirmed!</p>
              <p className="tx-hash">
                <a href={`${etherscanBase}/tx/${txHash}`} target="_blank" rel="noopener noreferrer">
                  {txHash.slice(0, 12)}...{txHash.slice(-10)}
                </a>
              </p>
            </div>
          )}
          {isConfirming && (
            <p className="help-text" style={{ marginTop: "0.75rem" }}>
              Waiting for transaction confirmation...
            </p>
          )}
        </div>
      )}
    </div>
  );
}
