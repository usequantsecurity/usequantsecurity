import { test } from "node:test";
import assert from "node:assert/strict";
import { snapshotCopy, NO_SNAPSHOT_YET } from "@/config/snapshotcopy";
import { partStatus } from "@/config/trust";
import { HOME_DESCRIPTION } from "./seo";
import { BRAND } from "@/config/brand";

const NONE = { team: 0, all: 0 };
const SOME = { team: 3, all: 4 };
const RECOMPUTED_NOW = /its leaf in the latest snapshot is recomputed|the address's leaf in the latest snapshot, recomputed/;

test("with no snapshot, nothing about leaves or challenges reads as running", () => {
  const c = snapshotCopy(NONE);
  for (const t of [c.homeCheckCard, c.homeCheckSection, c.addressLead]) {
    assert.doesNotMatch(t, RECOMPUTED_NOW);
    assert.ok(t.includes(NO_SNAPSHOT_YET));
  }
  assert.ok(c.homeChallengeCard.includes("nothing to challenge"));
  assert.match(c.llmsStatus, /No snapshot has been published yet/);
  assert.equal(partStatus("challenge", NONE).live, false);
  assert.equal(partStatus("challenge", NONE).label, "live, nothing to challenge yet");
  assert.equal(partStatus("index", NONE).live, false);
  assert.notEqual(partStatus("challenge", NONE).label, "runs today");
});

test("with snapshots, the present-tense wording returns", () => {
  const c = snapshotCopy(SOME);
  assert.match(c.homeCheckCard, RECOMPUTED_NOW);
  assert.match(c.addressLead, RECOMPUTED_NOW);
  assert.doesNotMatch(c.homeChallengeCard, /nothing to challenge/);
  assert.equal(c.llmsStatus, "QsecIndex holds 4 snapshots, 3 from the team publisher.");
  assert.deepEqual(partStatus("challenge", SOME), { live: true, label: "runs today" });
});

test("an unread count uses wording true in both states", () => {
  const c = snapshotCopy(null);
  for (const t of [c.homeCheckCard, c.homeCheckSection, c.addressLead]) {
    assert.doesNotMatch(t, RECOMPUTED_NOW);
    assert.match(t, /once a snapshot exists/);
  }
  assert.equal(partStatus("challenge", null).live, false);
  assert.equal(partStatus("challenge").live, false);
});

test("the roadmap no longer says QsecIndex still has to be deployed", () => {
  const n = partStatus("publisher", NONE).note ?? "";
  assert.doesNotMatch(n, /once QsecIndex is deployed/);
  assert.match(n, /QsecIndex is live/);
});

test("static descriptions make no present-tense publishing claim", () => {
  assert.doesNotMatch(BRAND.description, /publishes a Merkle root/);
  assert.match(HOME_DESCRIPTION, /once the publisher starts/);
});
