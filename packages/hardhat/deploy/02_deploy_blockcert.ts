import { deployScript, artifacts } from "../rocketh/deploy.js";

/** Deploys BlockCert with the deployer as the only issuer. */
export default deployScript(
  async env => {
    const { deployer } = env.namedAccounts;

    await env.deploy("BlockCert", {
      account: deployer,
      artifact: artifacts.BlockCert,
      args: [],
    });
  },
  { tags: ["BlockCert"] },
);
