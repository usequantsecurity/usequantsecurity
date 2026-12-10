#!/usr/bin/env node
// Copies ABIs, creation bytecode, runtime bytecode and their sha256 from the forge build (contracts/out) into
// src/lib/contracts/ for the site, the publisher, the local deploy script and verify-deployment. Run after `forge build`.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "contracts", "out");
const sha = (hex) => createHash("sha256").update(Buffer.from(hex.slice(2), "hex")).digest("hex");
const pick = (name) => {
  const j = JSON.parse(readFileSync(join(out, `${name}.sol`, `${name}.json`), "utf8"));
  const imm = Object.values(j.deployedBytecode.immutableReferences ?? {}).flat().map((r) => [r.start, r.length]);
  return { abi: j.abi, bytecode: j.bytecode.object, runtime: j.deployedBytecode.object, immutables: imm };
};
const proof = pick("QsecExposureProof");
const index = pick("QsecIndex");
const dir = join(root, "src", "lib", "contracts");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "proof-abi.json"), JSON.stringify(proof.abi) + "\n");
writeFileSync(join(dir, "index-abi.json"), JSON.stringify(index.abi) + "\n");
writeFileSync(
  join(dir, "bytecode.json"),
  JSON.stringify(
    {
      QsecExposureProof: { creation: proof.bytecode, runtime: proof.runtime, creationSha256: sha(proof.bytecode), runtimeSha256: sha(proof.runtime) },
      // QsecIndex keeps the QsecExposureProof address as an immutable: these runtime byte ranges hold it after deployment.
      QsecIndex: { creation: index.bytecode, runtime: index.runtime, creationSha256: sha(index.bytecode), immutables: index.immutables },
    },
    null,
    1,
  ) + "\n",
);
console.log(`QsecExposureProof ${proof.bytecode.length / 2 - 1} B sha256 ${sha(proof.bytecode)}`);
console.log(`QsecIndex ${index.bytecode.length / 2 - 1} B sha256 ${sha(index.bytecode)}`);

// Publisher-only helper (never deployed; used through an eth_call state override).
const probe = pick("QsecCodeProbe");
writeFileSync(join(dir, "..", "..", "..", "publisher", "probe-runtime.json"), JSON.stringify({ runtime: probe.runtime, abi: probe.abi }) + "\n");
console.log(`QsecCodeProbe runtime ${probe.runtime.length / 2 - 1} B (publisher only)`);
