import { useState } from "react";
import {
  useAccount,
  useReadContracts,
  useWriteContract,
  useWaitForTransactionReceipt,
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

export function ViewAgreement() {
  const { address } = useAccount();
  const [agreementAddress, setAgreementAddress] = useState("");
  const [lookupAddress, setLookupAddress] = useState<`0x${string}` | "">("");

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
  } = useWriteContract();
  const { isLoading: isConfirming, isSuccess: txSuccess } =
    useWaitForTransactionReceipt({
      hash: txHash,
    });

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (agreementAddress) {
      setLookupAddress(agreementAddress as `0x${string}`);
    }
  };

  const payer = data?.[0]?.result as string | undefined;
  const payee = data?.[1]?.result as string | undefined;
  const oracle = data?.[2]?.result as string | undefined;
  const token = data?.[3]?.result as string | undefined;
  const amount = data?.[4]?.result as bigint | undefined;
  const conditionHash = data?.[5]?.result as string | undefined;
  const deadline = data?.[6]?.result as bigint | undefined;
  const state = data?.[7]?.result as number | undefined;
  const payerApprovedRelease = data?.[8]?.result as boolean | undefined;
  const payeeApprovedRelease = data?.[9]?.result as boolean | undefined;
  const payerApprovedRefund = data?.[10]?.result as boolean | undefined;
  const payeeApprovedRefund = data?.[11]?.result as boolean | undefined;

  const isEth =
    token === "0x0000000000000000000000000000000000000000";
  const isPayer =
    address && payer && address.toLowerCase() === payer.toLowerCase();
  const isPayee =
    address && payee && address.toLowerCase() === payee.toLowerCase();
  const isFunded = state === 1;

  const formatAmount = () => {
    if (amount === undefined) return "...";
    if (isEth) return `${formatEther(amount)} ETH`;
    return `${formatUnits(amount, 6)} tokens`; // assume 6 decimals
  };

  const formatDeadline = () => {
    if (deadline === undefined) return "...";
    const d = new Date(Number(deadline) * 1000);
    const now = Date.now();
    const remaining = Number(deadline) * 1000 - now;
    const hoursLeft = Math.max(0, remaining / 3_600_000);
    return `${d.toLocaleString()} (${hoursLeft.toFixed(1)}h remaining)`;
  };

  const handleFund = () => {
    if (!lookupAddress || amount === undefined) return;
    writeContract({
      address: lookupAddress as `0x${string}`,
      abi: AgreementABI,
      functionName: "fund",
      value: isEth ? amount : 0n,
    });
  };

  const handleClaimTimeout = () => {
    if (!lookupAddress) return;
    writeContract({
      address: lookupAddress as `0x${string}`,
      abi: AgreementABI,
      functionName: "claimTimeout",
    });
  };

  const handleMutualRelease = () => {
    if (!lookupAddress) return;
    writeContract({
      address: lookupAddress as `0x${string}`,
      abi: AgreementABI,
      functionName: "approveMutualRelease",
    });
  };

  const handleMutualRefund = () => {
    if (!lookupAddress) return;
    writeContract({
      address: lookupAddress as `0x${string}`,
      abi: AgreementABI,
      functionName: "approveMutualRefund",
    });
  };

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

      {lookupAddress && data && state !== undefined && (
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
            <h2 style={{ marginBottom: 0 }}>Agreement Details</h2>
            <span className={`status-badge ${STATE_CLASSES[state]}`}>
              {STATE_NAMES[state]}
            </span>
          </div>

          <div className="detail-row">
            <span className="detail-label">Payer</span>
            <span className="detail-value">
              {payer}
              {isPayer && " (you)"}
            </span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Payee</span>
            <span className="detail-value">
              {payee}
              {isPayee && " (you)"}
            </span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Oracle</span>
            <span className="detail-value">{oracle}</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Amount</span>
            <span className="detail-value">{formatAmount()}</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Token</span>
            <span className="detail-value">
              {isEth ? "Native ETH" : token}
            </span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Deadline</span>
            <span className="detail-value">{formatDeadline()}</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Condition Hash</span>
            <span className="detail-value">{conditionHash}</span>
          </div>

          {state === 0 && isPayer && (
            <div className="btn-group">
              <button
                className="btn-primary"
                onClick={handleFund}
                disabled={isPending || isConfirming}
                style={{ flex: 1 }}
              >
                {isPending ? "Confirm in wallet..." : isConfirming ? "Funding..." : "Fund Agreement"}
              </button>
            </div>
          )}

          {isFunded && (
            <>
              <div className="detail-row">
                <span className="detail-label">Mutual Release</span>
                <span className="detail-value">
                  Payer: {payerApprovedRelease ? "Yes" : "No"} / Payee:{" "}
                  {payeeApprovedRelease ? "Yes" : "No"}
                </span>
              </div>
              <div className="detail-row">
                <span className="detail-label">Mutual Refund</span>
                <span className="detail-value">
                  Payer: {payerApprovedRefund ? "Yes" : "No"} / Payee:{" "}
                  {payeeApprovedRefund ? "Yes" : "No"}
                </span>
              </div>

              <div className="btn-group">
                {(isPayer || isPayee) && (
                  <button
                    className="btn-secondary btn-small"
                    onClick={handleMutualRelease}
                    disabled={isPending || isConfirming}
                  >
                    Approve Release
                  </button>
                )}
                {(isPayer || isPayee) && (
                  <button
                    className="btn-secondary btn-small"
                    onClick={handleMutualRefund}
                    disabled={isPending || isConfirming}
                  >
                    Approve Refund
                  </button>
                )}
                {isPayer && (
                  <button
                    className="btn-secondary btn-small"
                    onClick={handleClaimTimeout}
                    disabled={isPending || isConfirming}
                  >
                    Claim Timeout
                  </button>
                )}
                <button
                  className="btn-secondary btn-small"
                  onClick={() => refetch()}
                >
                  Refresh
                </button>
              </div>
            </>
          )}

          {txSuccess && txHash && (
            <div>
              <p className="success-msg">Transaction confirmed!</p>
              <p className="tx-hash">Tx: {txHash}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
