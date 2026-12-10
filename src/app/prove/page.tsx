import { CHAIN } from "@/config/brand";
import { ProveConsole } from "@/components/qs/ProveConsole";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/prove",
  title: "Prove an exposure | QuantSecurity",
  description: `Recover a sender's public key from a real ${CHAIN.name} transaction in your browser, ask QsecExposureProof to check it, and record it on chain.`,
});

const RULES = [
  ["What it takes", "The raw signed transaction and the 64-byte public key. The site rebuilds the raw bytes from the RPC's fields (this RPC has no raw-transaction method) and uses them only when they hash to the transaction hash."],
  ["What the contract checks", "It decodes the transaction (legacy, EIP-2930, EIP-1559 or EIP-7702), rebuilds the digest the sender signed, recovers the signer with ecrecover, checks that the key is on the secp256k1 curve and that keccak256(key) gives the same address, and rejects a high-s signature."],
  ["What it records", "One proof per address: the key, the transaction hash, the chain id the transaction was signed for and the Robinhood Chain block of the proof (read from ArbSys, not the L1 block number). A second valid transaction for the same address is accepted as an extra proof event; a transaction can be used once."],
  ["What it cannot do", "Prove a key that is not already public: the key is recovered from a signature the owner already broadcast. It does not say a transaction was broadcast on the chain id it was signed for, and it holds no funds. Arbitrum system transactions (types 0x64 to 0x6a) carry no user signature and are rejected."],
];

export default function ProvePage() {
  return (
    <div className="wrap pt-14 md:pt-20">
      <p className="eyebrow rise">Exposure proof · QsecExposureProof</p>
      <h1 className="display rise mt-4 max-w-[980px]" style={{ ["--d" as string]: "100ms" }}>Recover a key from a signature, then let the contract decide.</h1>
      <p className="lead rise mt-6 max-w-[780px] text-mute" style={{ ["--d" as string]: "200ms" }}>
        Pick the newest transactions on {CHAIN.name} or paste any hash. Your browser recovers the sender&apos;s public key; the same raw bytes then go to the contract&apos;s view function. No wallet is needed to check. Recording a proof costs only gas and is open to anyone.
      </p>
      <div className="rise mt-10" style={{ ["--d" as string]: "300ms" }}>
        <ProveConsole />
      </div>
      <section className="mt-20 grid grid-cols-1 gap-x-10 gap-y-12 md:grid-cols-2" data-stagger>
        {RULES.map(([h, p]) => (
          <div key={h} className="grid content-start gap-3" data-reveal>
            <h2 className="h3 m-0">{h}</h2>
            <p className="m-0 text-[16px] leading-relaxed text-mute">{p}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
