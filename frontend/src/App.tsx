import { useState, useEffect } from "react";
import { useAccount, useConnect, useDisconnect } from "wagmi";
import { injected } from "wagmi/connectors";
import { CreateAgreement } from "./components/CreateAgreement";
import { ViewAgreement } from "./components/ViewAgreement";
import { MyAgreements } from "./components/MyAgreements";

type Tab = "create" | "view" | "my";

function App() {
  const { address, isConnected, chain } = useAccount();
  const { connect } = useConnect();
  const { disconnect } = useDisconnect();
  const [tab, setTab] = useState<Tab>("create");

  // Deep link: if URL has ?agreement=0x..., open View tab with that address
  const [deepLinkAddress, setDeepLinkAddress] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const addr = params.get("agreement");
    if (addr) {
      setDeepLinkAddress(addr);
      setTab("view");
    }
  }, []);

  const handleViewAgreement = (addr: string) => {
    setDeepLinkAddress(addr);
    setTab("view");
    window.history.replaceState(null, "", `?agreement=${addr}`);
  };

  if (!isConnected) {
    return (
      <div className="connect-section">
        <h1>Handshake</h1>
        <p className="subtitle">Conditional payments on Ethereum</p>
        <p className="subtitle" style={{ fontSize: "0.85rem", maxWidth: "480px", margin: "0 auto 2rem" }}>
          Create payment agreements that enforce themselves. Deposit funds into escrow,
          and they release automatically when a verifiable condition is met.
        </p>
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
          Create
        </button>
        <button
          className={`tab ${tab === "my" ? "active" : ""}`}
          onClick={() => setTab("my")}
        >
          My Agreements
        </button>
        <button
          className={`tab ${tab === "view" ? "active" : ""}`}
          onClick={() => setTab("view")}
        >
          Look Up
        </button>
      </div>

      {tab === "create" && <CreateAgreement onCreated={handleViewAgreement} />}
      {tab === "my" && <MyAgreements onSelect={handleViewAgreement} />}
      {tab === "view" && <ViewAgreement initialAddress={deepLinkAddress} />}
    </div>
  );
}

export default App;
