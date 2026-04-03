import { http, createConfig } from "wagmi";
import { mainnet, sepolia, foundry } from "wagmi/chains";

export const config = createConfig({
  chains: [mainnet, sepolia, foundry],
  transports: {
    [mainnet.id]: http(),
    [sepolia.id]: http(),
    [foundry.id]: http("http://localhost:8545"),
  },
});
