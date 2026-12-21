// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

/// @title BlockCert
/// @notice Stores document fingerprints and issuer metadata without storing the documents themselves.
contract BlockCert {
    struct Certificate {
        address issuer;
        uint256 issuedAt;
        bool exists;
        bool revoked;
    }

    address public immutable owner;
    mapping(bytes32 => Certificate) private certificates;

    event CertificateRegistered(bytes32 indexed certificateHash, address indexed issuer, uint256 issuedAt);
    event CertificateRevoked(bytes32 indexed certificateHash, address indexed issuer);

    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner");
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    /// @notice Registers a document fingerprint. A registered fingerprint can never be reused.
    function registerCertificate(bytes32 certificateHash) external onlyOwner {
        require(certificateHash != bytes32(0), "Certificate hash cannot be zero");
        require(!certificates[certificateHash].exists, "Certificate already exists");

        uint256 issuedAt = block.timestamp;
        certificates[certificateHash] = Certificate({
            issuer: msg.sender,
            issuedAt: issuedAt,
            exists: true,
            revoked: false
        });

        emit CertificateRegistered(certificateHash, msg.sender, issuedAt);
    }

    /// @notice Revokes a registered certificate permanently.
    function revokeCertificate(bytes32 certificateHash) external onlyOwner {
        Certificate storage certificate = certificates[certificateHash];
        require(certificate.exists, "Certificate does not exist");
        require(!certificate.revoked, "Certificate already revoked");

        certificate.revoked = true;
        emit CertificateRevoked(certificateHash, msg.sender);
    }

    /// @notice Returns true only for a registered, non-revoked certificate.
    function verifyCertificate(bytes32 certificateHash) external view returns (bool) {
        Certificate storage certificate = certificates[certificateHash];
        return certificate.exists && !certificate.revoked;
    }

    /// @notice Returns issuer, registration time, existence, and revocation status.
    function getCertificate(
        bytes32 certificateHash
    ) external view returns (address issuer, uint256 issuedAt, bool exists, bool revoked) {
        Certificate storage certificate = certificates[certificateHash];
        return (certificate.issuer, certificate.issuedAt, certificate.exists, certificate.revoked);
    }
}
