import { useState, useEffect } from "react";
import { useAccount, usePublicClient } from "wagmi";
import { formatEther, formatUnits, parseAbiItem } from "viem";
import { AgreementABI } from "../abi/Agreement";

const FACTORY_ADDRESS =
  (import.meta.env.VITE_FACTORY_ADDRESS as `0x${string}`) ??
  "0x0000000000000000000000000000000000000000";

const STATE_NAMES = ["Created", "Funded", "Released", "Refunded"] as const;
const STATE_CLASSES = [
  "status-created",
  "status-funded",
  "status-released",
  "status-refunded",
];

interface AgreementSummary {
  address: string;
  role: "Payer" | "Payee";
  counterparty: string;
  amount: bigint;
  token: string;
  state: number;
  deadline: bigint;
}

interface Props {
  onSelect: (address: string) => void;
}

export function MyAgreements({ onSelect }: Props) {
  const { address } = useAccount();
  const publicClient = usePublicClient();
  const [agreements, setAgreements] = useState<AgreementSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!address || !publicClient) return;
    loadAgreements();
  }, [address, publicClient]);

  const loadAgreements = async () => {
    if (!address || !publicClient) return;
    setLoading(true);
    setError("");

    try {
      // Get logs where user is payer
      const payerLogs = await publicClient.getLogs({
        address: FACTORY_ADDRESS,
        event: parseAbiItem(
          "event AgreementCreated(address indexed agreement, address indexed payer, address indexed payee, address token, uint256 amount, bytes32 conditionHash, uint256 deadline)"
        ),
        args: { payer: address },
        fromBlock: 0n,
        toBlock: "latest",
      });

      // Get logs where user is payee
      const payeeLogs = await publicClient.getLogs({
        address: FACTORY_ADDRESS,
        event: parseAbiItem(
          "event AgreementCreated(address indexed agreement, address indexed payer, address indexed payee, address token, uint256 amount, bytes32 conditionHash, uint256 deadline)"
        ),
        args: { payee: address },
        fromBlock: 0n,
        toBlock: "latest",
      });

      // Deduplicate (user could be both payer and payee in theory)
      const seen = new Set<string>();
      const summaries: AgreementSummary[] = [];

      for (const log of payerLogs) {
        const args = log.args as any;
        const addr = args.agreement as string;
        if (seen.has(addr)) continue;
        seen.add(addr);

        const state = await publicClient.readContract({
          address: addr as `0x${string}`,
          abi: AgreementABI,
          functionName: "state",
        });

        summaries.push({
          address: addr,
          role: "Payer",
          counterparty: args.payee,
          amount: args.amount,
          token: args.token,
          state: state as number,
          deadline: args.deadline,
        });
      }

      for (const log of payeeLogs) {
        const args = log.args as any;
        const addr = args.agreement as string;
        if (seen.has(addr)) continue;
        seen.add(addr);

        const state = await publicClient.readContract({
          address: addr as `0x${string}`,
          abi: AgreementABI,
          functionName: "state",
        });

        summaries.push({
          address: addr,
          role: "Payee",
          counterparty: args.payer,
          amount: args.amount,
          token: args.token,
          state: state as number,
          deadline: args.deadline,
        });
      }

      // Sort: active (Funded) first, then Created, then completed
      summaries.sort((a, b) => {
        const order = [1, 0, 2, 3]; // Funded, Created, Released, Refunded
        return order.indexOf(a.state) - order.indexOf(b.state);
      });

      setAgreements(summaries);
    } catch (err: any) {
      setError(err.message || "Failed to load agreements");
    } finally {
      setLoading(false);
    }
  };

  const isEth = (token: string) =>
    token === "0x0000000000000000000000000000000000000000";

  const formatAmount = (amount: bigint, token: string) => {
    if (isEth(token)) return `${formatEther(amount)} ETH`;
    return `${formatUnits(amount, 6)} tokens`;
  };

  const formatDeadline = (deadline: bigint) => {
    const now = Date.now();
    const remaining = Number(deadline) * 1000 - now;
    if (remaining <= 0) return "Expired";
    const hours = remaining / 3_600_000;
    if (hours < 24) return `${hours.toFixed(1)}h left`;
    return `${(hours / 24).toFixed(0)}d left`;
  };

  if (loading) {
    return (
      <div className="card">
        <p className="loading">Loading your agreements...</p>
      </div>
    );
  }

  return (
    <div>
      {error && (
        <div className="card">
          <p className="error-msg">{error}</p>
          <button className="btn-secondary btn-small" onClick={loadAgreements} style={{ marginTop: "0.5rem" }}>
            Retry
          </button>
        </div>
      )}

      {!loading && agreements.length === 0 && !error && (
        <div className="card">
          <p className="help-text" style={{ textAlign: "center", padding: "1rem 0" }}>
            No agreements found for this wallet. Create one to get started.
          </p>
        </div>
      )}

      {agreements.map((a) => (
        <div
          key={a.address}
          className="card agreement-row"
          onClick={() => onSelect(a.address)}
          style={{ cursor: "pointer" }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
            <div>
              <span className="role-badge">{a.role}</span>
              <span className="agreement-address">
                {a.address.slice(0, 8)}...{a.address.slice(-6)}
              </span>
            </div>
            <span className={`status-badge ${STATE_CLASSES[a.state]}`}>
              {STATE_NAMES[a.state]}
            </span>
          </div>
          <div className="agreement-meta">
            <span>{formatAmount(a.amount, a.token)}</span>
            <span className="separator">/</span>
            <span>
              {a.role === "Payer" ? "To" : "From"}:{" "}
              {a.counterparty.slice(0, 6)}...{a.counterparty.slice(-4)}
            </span>
            <span className="separator">/</span>
            <span>{formatDeadline(a.deadline)}</span>
          </div>
        </div>
      ))}

      {agreements.length > 0 && (
        <button
          className="btn-secondary btn-small"
          onClick={loadAgreements}
          style={{ width: "100%" }}
        >
          Refresh
        </button>
      )}
    </div>
  );
}
