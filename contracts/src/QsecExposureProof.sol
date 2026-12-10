// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {QsecTxSigner} from "./QsecTxSigner.sol";
import {QsecBlock} from "./QsecBlock.sol";

/// @title QsecExposureProof
/// @notice Records, once per address, a cryptographic proof that the address's full secp256k1 public key can be read
///         from public data: a signed transaction. The contract rebuilds the signed digest from the raw transaction,
///         runs ecrecover, and accepts a 64-byte public key only if keccak256(pubKey)[12:] equals the recovered signer
///         and the point lies on the curve. Nobody can record an address whose key is not already recoverable from a
///         signature, so a record never needs trust in whoever sent it.
/// @dev What a record does NOT say: it does not show the transaction was ever included in a block, and it does not say
///      when the key first became visible. `provenAtBlock` is the Robinhood Chain block in which the proof was recorded.
///      No owner, no admin, no upgrade, no fees, holds no funds.
contract QsecExposureProof {
    struct Exposure {
        uint64 provenAtBlock; // Robinhood Chain block (ArbSys) of the first recorded proof; 0 = none
        uint64 chainIdTx; // chain id the transaction was signed for (0 = pre-EIP-155 legacy, no chain id)
        uint8 txType;
        bytes32 txHash; // keccak256 of the raw signed transaction
    }

    /// @notice checkProof status codes.
    uint8 public constant STATUS_NEW = 0; // would create the address's record
    uint8 public constant STATUS_ADDS_PROOF = 1; // address already recorded; this transaction would be counted as an extra proof
    uint8 public constant STATUS_TX_USED = 2; // this exact transaction was already submitted
    uint8 public constant STATUS_KEY_MISMATCH = 3; // the public key does not belong to the signer (or is not on the curve)

    /// @dev secp256k1 field prime.
    uint256 private constant P = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2F;

    mapping(address => Exposure) private _exposures;
    mapping(bytes32 => bool) public txUsed;
    /// @notice Number of distinct addresses with a record.
    uint256 public exposedCount;
    /// @notice Number of accepted proofs (first proofs plus extra proofs for already recorded addresses).
    uint256 public proofCount;

    event Exposed(
        address indexed account,
        bytes32 pubKeyX,
        bytes32 pubKeyY,
        bytes32 indexed txHash,
        uint256 chainIdTx,
        uint8 txType,
        uint64 provenAtBlock,
        address indexed submitter
    );
    event ExposureProofAdded(address indexed account, bytes32 indexed txHash, uint256 chainIdTx, uint8 txType, address indexed submitter);

    error BadPublicKeyLength();
    error KeyDoesNotMatchSigner(address signer, address keyAddress);
    error PointNotOnCurve();
    error RecoverFailed();
    error TxAlreadyUsed(bytes32 txHash);
    error ChainIdTooLarge();

    /// @notice Verifies and records a proof. Gas is paid by the caller; there is no relayer and no fee.
    function submitProof(bytes calldata rawTx, bytes calldata pubKey) external returns (address signer) {
        QsecTxSigner.Signed memory s = QsecTxSigner.decode(rawTx);
        signer = _recover(s);
        address keyAddr = _keyAddress(pubKey);
        if (keyAddr != signer) revert KeyDoesNotMatchSigner(signer, keyAddr);
        if (!_onCurve(pubKey)) revert PointNotOnCurve();
        if (s.chainId > type(uint64).max) revert ChainIdTooLarge();
        bytes32 txHash = keccak256(rawTx);
        if (txUsed[txHash]) revert TxAlreadyUsed(txHash);
        txUsed[txHash] = true;
        proofCount++;

        Exposure storage e = _exposures[signer];
        if (e.provenAtBlock == 0) {
            uint64 at = QsecBlock.current();
            e.provenAtBlock = at;
            e.chainIdTx = uint64(s.chainId);
            e.txType = s.txType;
            e.txHash = txHash;
            exposedCount++;
            emit Exposed(signer, bytes32(pubKey[0:32]), bytes32(pubKey[32:64]), txHash, s.chainId, s.txType, at, msg.sender);
        } else {
            emit ExposureProofAdded(signer, txHash, s.chainId, s.txType, msg.sender);
        }
    }

    /// @notice Dry run of submitProof for any caller and any state: never reverts for an already recorded address or
    ///         a reused transaction (it reports a status instead). Reverts only on malformed transactions.
    function checkProof(bytes calldata rawTx, bytes calldata pubKey)
        external
        view
        returns (address signer, bytes32 txHash, uint256 chainIdTx, uint8 txType, uint8 status)
    {
        QsecTxSigner.Signed memory s = QsecTxSigner.decode(rawTx);
        signer = _recover(s);
        txHash = keccak256(rawTx);
        chainIdTx = s.chainId;
        txType = s.txType;
        if (pubKey.length != 64 || _keyAddressUnchecked(pubKey) != signer || !_onCurve(pubKey) || s.chainId > type(uint64).max) {
            status = STATUS_KEY_MISMATCH;
        } else if (txUsed[txHash]) {
            status = STATUS_TX_USED;
        } else if (_exposures[signer].provenAtBlock != 0) {
            status = STATUS_ADDS_PROOF;
        } else {
            status = STATUS_NEW;
        }
    }

    /// @notice Recovers the signer of a raw signed transaction (no public key needed).
    function recoverSigner(bytes calldata rawTx) external pure returns (address signer, uint256 chainIdTx, uint8 txType) {
        QsecTxSigner.Signed memory s = QsecTxSigner.decode(rawTx);
        return (_recover(s), s.chainId, s.txType);
    }

    function exposureOf(address account) external view returns (Exposure memory) {
        return _exposures[account];
    }

    /// @notice The Robinhood Chain block in which `account`'s first proof was recorded (0 = no record).
    function provenAtBlock(address account) external view returns (uint64) {
        return _exposures[account].provenAtBlock;
    }

    function _recover(QsecTxSigner.Signed memory s) private pure returns (address signer) {
        signer = ecrecover(s.digest, s.v, s.r, s.s);
        if (signer == address(0)) revert RecoverFailed();
    }

    function _keyAddress(bytes calldata pubKey) private pure returns (address) {
        if (pubKey.length != 64) revert BadPublicKeyLength();
        return _keyAddressUnchecked(pubKey);
    }

    function _keyAddressUnchecked(bytes calldata pubKey) private pure returns (address) {
        return address(uint160(uint256(keccak256(pubKey))));
    }

    /// @dev y^2 == x^3 + 7 (mod p), with x, y < p.
    function _onCurve(bytes calldata pubKey) private pure returns (bool) {
        uint256 x = uint256(bytes32(pubKey[0:32]));
        uint256 y = uint256(bytes32(pubKey[32:64]));
        if (x >= P || y >= P) return false;
        uint256 lhs = mulmod(y, y, P);
        uint256 rhs = addmod(mulmod(mulmod(x, x, P), x, P), 7, P);
        return lhs == rhs;
    }
}
