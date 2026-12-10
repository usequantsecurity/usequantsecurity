import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { keccak256, type Hex } from "viem";
import { recoverFromRaw, signingHash } from "./txcodec";

// The same vectors QsecExposureProof is tested against (viem-signed + real Robinhood Chain transactions).
const fx = JSON.parse(fs.readFileSync(path.join(process.cwd(), "contracts/test/fixtures/txs.json"), "utf8")) as {
  vectors: { label: string; raw: Hex; hash: Hex; signer: string; pubKey: Hex; digest: Hex; chainId: number; txType: number }[];
};

test("every vector: digest, chain id, type, key and signer match", async () => {
  assert.ok(fx.vectors.length >= 13);
  for (const v of fx.vectors) {
    const s = signingHash(v.raw);
    assert.equal(s.digest, v.digest, v.label);
    assert.equal(s.chainId, v.chainId, v.label);
    assert.equal(s.txType, v.txType, v.label);
    const k = await recoverFromRaw(v.raw);
    assert.equal(k.address.toLowerCase(), v.signer.toLowerCase(), v.label);
    assert.equal(k.pubKey.toLowerCase(), v.pubKey.toLowerCase(), v.label);
    assert.equal(keccak256(v.raw), v.hash, v.label);
  }
});

test("a tampered byte changes the recovered signer or fails", async () => {
  for (const v of fx.vectors.slice(0, 6)) {
    const b = Buffer.from(v.raw.slice(2), "hex");
    // flip a byte in the nonce/fee area (well inside the payload, before the signature)
    b[6] ^= 0x01;
    const t = `0x${b.toString("hex")}` as Hex;
    let other = true;
    try {
      const k = await recoverFromRaw(t);
      other = k.address.toLowerCase() !== v.signer.toLowerCase();
    } catch {
      other = true;
    }
    assert.ok(other, v.label);
  }
});

test("unsupported types are refused", () => {
  assert.throws(() => signingHash("0x6a01" as Hex));
  assert.throws(() => signingHash("0x03c0" as Hex));
});
