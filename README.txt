LABORATORY 10 - GRADES MANAGER

Copy these files into the root of your existing project folder (se2-lab9-app), keeping the directory structure:

packages/hardhat/contracts/GradesManager.sol
packages/hardhat/deploy/01_deploy_grades.ts
packages/nextjs/app/page.tsx

The page.tsx replaces the current homepage with the Grades Manager UI.

Then, with the local Hardhat chain still running, run in a project terminal:
  corepack yarn deploy

Then keep/restart the frontend:
  corepack yarn start

For setting grades, connect MetaMask using the same local Hardhat deployer account that deployed the contracts (teacher). Use another local account as the student.
