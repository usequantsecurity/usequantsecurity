"use client";

import Link from "next/link";
import { useJson } from "@/lib/useJson";
import { age } from "@/lib/format";
import type { Health } from "@/lib/types";

/* Header chip: age of the team publisher's latest snapshot read from QsecIndex, or the owner step that is still missing. */
export function HeartbeatChip() {
  const { data } = useJson<Health>("/api/health", 60_000);
  if (!data) return <span className="chip"><span className="qs-dot bg-dim" />reading chain</span>;
  const map: Record<string, string> = {
    "not-deployed": "contracts not deployed yet",
    "no-publisher": "publisher not configured yet",
    "no-snapshot": "no snapshot yet",
  };
  if (data.state in map) {
    return (
      <Link href="/evidence" className="chip" data-testid="hb-chip">
        <span className="qs-dot bg-dim" />
        {map[data.state]}
      </Link>
    );
  }
  const late = data.state === "late";
  return (
    <Link href="/index" className={`chip ${late ? "chip-warn" : "chip-lime"}`} data-testid="hb-chip">
      <span className={`qs-dot ${late ? "bg-warn" : "bg-lime"}`} />
      {late ? "late, last snapshot " : "last snapshot "}
      {age(data.latestSnapshot?.ageSec)} ago
    </Link>
  );
}
