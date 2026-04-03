import { useState } from "react";
import { useAccount, useConnect, useDisconnect } from "wagmi";
import { injected } from "wagmi/connectors";
import { CreateAgreement } from "./components/CreateAgreement";
import { ViewAgreement } from "./components/ViewAgreement";

function App() {
  const { address, isConnected, chain } = useAccount();
  const { connect } = useConnect();
  const { disconnect } = useDisconnect();
  const [tab, setTab] = useState<"create" | "view">("create");

  if (!isConnected) {
    return (
      <div className="connect-section">
        <h1>Handshake</h1>
        <p className="subtitle">Conditional payments on Ethereum</p>
        <button
          className="btn-connect"
          onClick={() => connect({ connector: injected() })}
        >
          Connect Wallet
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="connected-header">
        <div>
          <h1>Handshake</h1>
          <span className="wallet-info">
            {address?.slice(0, 6)}...{address?.slice(-4)} / {chain?.name}
          </span>
        </div>
        <button className="btn-secondary btn-small" onClick={() => disconnect()}>
          Disconnect
        </button>
      </div>

      <div className="tabs">
        <button
          className={`tab ${tab === "create" ? "active" : ""}`}
          onClick={() => setTab("create")}
        >
          Create Agreement
        </button>
        <button
          className={`tab ${tab === "view" ? "active" : ""}`}
          onClick={() => setTab("view")}
        >
          View Agreement
        </button>
      </div>

      {tab === "create" && <CreateAgreement />}
      {tab === "view" && <ViewAgreement />}
    </div>
  );
}

export default App;
