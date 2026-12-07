import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dir = __dirname;

function dockerfileNodesInclude(): string[] {
  const src = readFileSync(join(dir, "Dockerfile"), "utf8");
  const m = src.match(/NODES_INCLUDE='(\[[^']*\])'/);
  if (!m) throw new Error("NODES_INCLUDE='[...]' not found in n8n/Dockerfile");
  return JSON.parse(m[1]) as string[];
}

function workflowNodeTypes(): string[] {
  const wfDir = join(dir, "workflows");
  const types = new Set<string>();
  for (const f of readdirSync(wfDir).filter((n) => n.endsWith(".json"))) {
    const wf = JSON.parse(readFileSync(join(wfDir, f), "utf8")) as { nodes?: { type: string }[] };
    for (const n of wf.nodes ?? []) types.add(n.type);
  }
  return [...types];
}

describe("n8n Dockerfile NODES_INCLUDE", () => {
  it("matches the node types used by n8n/workflows/*.json", () => {
    expect(dockerfileNodesInclude().sort()).toEqual(workflowNodeTypes().sort());
  });
});
