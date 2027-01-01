import { readFileSync, writeFileSync } from "node:fs";
import { check } from "./hash-plugin.mjs";
import { json, validateManifest } from "./validate.mjs";

const [, , id, commit, pr, ...notes] = process.argv;
check(/^[a-z0-9-]+\/[a-z0-9-]+$/.test(id) && /^[1-9]\d*$/.test(pr), "Expected owner/slug SHA PR [notes...]");
const path = `plugins/${id}/manifest.json`;
const m = json(readFileSync(path), path);
check(m.artifact.commit === commit, "Review target has moved");
m.review = {
  status: notes.length ? "passed_with_notes" : "passed",
  reviewedCommit: commit,
  reviewedAt: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
  reviewUrl: `https://github.com/hexuai/hexu-plugins/pull/${pr}`,
  notes,
};
validateManifest(m, id, json(readFileSync("categories.json"), "categories.json"));
writeFileSync(path, JSON.stringify(m, null, 2) + "\n");
