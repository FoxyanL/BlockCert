import { expect } from "chai";
import { anyValue } from "@nomicfoundation/hardhat-ethers-chai-matchers/withArgs";
import { network } from "hardhat";
import type { Abi_BlockCert } from "../generated/abis/BlockCert.js";
import { loadAndExecuteDeploymentsFromFiles } from "../rocketh/environment.js";

const { provider, networkHelpers, ethers } = await network.create();

async function deployFixture() {
  const env = await loadAndExecuteDeploymentsFromFiles({ provider });
  const { address, abi } = env.get<Abi_BlockCert>("BlockCert");
  const blockCert = await ethers.getContractAt(abi, address);
  const [owner, other] = await ethers.getSigners();
  const otherBlockCert = await ethers.getContractAt(abi, address, other);
  return { blockCert, owner, other, otherBlockCert };
}

const certificateHash = (label: string) => ethers.keccak256(ethers.toUtf8Bytes(label));

describe("BlockCert", function () {
  it("registers a certificate and stores its issuer, time, and status", async function () {
    const { blockCert, owner } = await networkHelpers.loadFixture(deployFixture);
    const hash = certificateHash("certificate-1");

    await blockCert.registerCertificate(hash);

    const certificate = await blockCert.getCertificate(hash);
    expect(certificate.issuer).to.equal(owner.address);
    expect(certificate.issuedAt).to.be.greaterThan(0n);
    expect(certificate.exists).to.equal(true);
    expect(certificate.revoked).to.equal(false);
    expect(await blockCert.verifyCertificate(hash)).to.equal(true);
  });

  it("emits CertificateRegistered with the hash, issuer, and timestamp", async function () {
    const { blockCert, owner } = await networkHelpers.loadFixture(deployFixture);
    const hash = certificateHash("certificate-event");

    await expect(blockCert.registerCertificate(hash))
      .to.emit(blockCert, "CertificateRegistered")
      .withArgs(hash, owner.address, anyValue);
  });

  it("rejects registration by a non-owner", async function () {
    const { otherBlockCert } = await networkHelpers.loadFixture(deployFixture);

    await expect(otherBlockCert.registerCertificate(certificateHash("unauthorized"))).to.be.revertedWith("Only owner");
  });

  it("rejects a zero hash and duplicate registrations", async function () {
    const { blockCert } = await networkHelpers.loadFixture(deployFixture);

    await expect(blockCert.registerCertificate(ethers.ZeroHash)).to.be.revertedWith("Certificate hash cannot be zero");

    const hash = certificateHash("duplicate");
    await blockCert.registerCertificate(hash);
    await expect(blockCert.registerCertificate(hash)).to.be.revertedWith("Certificate already exists");
  });

  it("returns false for an unknown certificate", async function () {
    const { blockCert } = await networkHelpers.loadFixture(deployFixture);

    expect(await blockCert.verifyCertificate(certificateHash("unknown"))).to.equal(false);
  });

  it("revokes a certificate, emits an event, and rejects a second revocation", async function () {
    const { blockCert, owner } = await networkHelpers.loadFixture(deployFixture);
    const hash = certificateHash("certificate-to-revoke");
    await blockCert.registerCertificate(hash);

    await expect(blockCert.revokeCertificate(hash))
      .to.emit(blockCert, "CertificateRevoked")
      .withArgs(hash, owner.address);

    const certificate = await blockCert.getCertificate(hash);
    expect(certificate.exists).to.equal(true);
    expect(certificate.revoked).to.equal(true);
    expect(await blockCert.verifyCertificate(hash)).to.equal(false);
    await expect(blockCert.revokeCertificate(hash)).to.be.revertedWith("Certificate already revoked");
  });

  it("does not allow another account to revoke a certificate", async function () {
    const { blockCert, otherBlockCert } = await networkHelpers.loadFixture(deployFixture);
    const hash = certificateHash("protected-certificate");
    await blockCert.registerCertificate(hash);

    await expect(otherBlockCert.revokeCertificate(hash)).to.be.revertedWith("Only owner");
  });

  it("does not allow revocation of an unknown certificate", async function () {
    const { blockCert } = await networkHelpers.loadFixture(deployFixture);

    await expect(blockCert.revokeCertificate(certificateHash("missing"))).to.be.revertedWith(
      "Certificate does not exist",
    );
  });
});
