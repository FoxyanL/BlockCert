import { deployScript, artifacts } from "../rocketh/deploy.js";

/** Deploys GradesManager. The deployer becomes the teacher. */
export default deployScript(
  async env => {
    const { deployer } = env.namedAccounts;

    await env.deploy("GradesManager", {
      account: deployer,
      artifact: artifacts.GradesManager,
      args: [],
    });
  },
  { tags: ["GradesManager"] },
);
