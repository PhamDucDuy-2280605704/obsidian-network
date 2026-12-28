import { fileURLToPath } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";
import test from "node:test";
import {
  buildRpcCallsiteReport,
  classifyRpcSource,
  parseRpcCallSites,
  scanRpcCallsites,
} from "../scripts/rpc-callsite-audit.mjs";

const functions = [
  { key: "public.read_profile(uuid)", name: "read_profile", signature: "public.read_profile(uuid)" },
  { key: "public.update_profile(uuid,text)", name: "update_profile", signature: "public.update_profile(uuid, text)" },
];
const acl = [
  { key: "public.read_profile(uuid)", action: "GRANT", roles: ["AUTHENTICATED"], allowed: true },
  { key: "public.update_profile(uuid,text)", action: "REVOKE", roles: ["PUBLIC", "ANON"], allowed: false },
  { key: "public.update_profile(uuid,text)", action: "GRANT", roles: ["AUTHENTICATED"], allowed: true },
];

test("RPC callsite parser reads single-quoted and double-quoted literal names", () => {
  const calls = parseRpcCallSites(`const a = client.rpc('read_profile', { id });\nconst b = client.rpc("update_profile", args);`, "src/app/actions/profile.ts");
  assert.deepEqual(calls.map((call) => [call.rpcName, call.line, call.kind]), [
    ["read_profile", 1, "literal"],
    ["update_profile", 2, "literal"],
  ]);
});

test("RPC callsite parser accepts comments before a literal argument", () => {
  const calls = parseRpcCallSites("client.rpc(/* safe note */ 'read_profile', { id });", "src/app/actions/profile.ts");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].rpcName, "read_profile");
  assert.equal(calls[0].kind, "literal");
});

test("RPC callsite parser flags dynamic expressions and template interpolation", () => {
  const calls = parseRpcCallSites("client.rpc(methodName, args);\nclient.rpc(`rpc_${suffix}`, args);", "src/lib/rpc.ts");
  assert.equal(calls.length, 2);
  assert.ok(calls.every((call) => call.kind === "dynamic"));
});

test("RPC caller classification recognizes client, server action, route handler and Server Component", () => {
  assert.equal(classifyRpcSource("src/components/example.tsx", '"use client";\nexport default function X() {}'), "client-component");
  assert.equal(classifyRpcSource("src/app/actions/profile.ts", '"use server";\nexport async function save() {}'), "server-action-module");
  assert.equal(classifyRpcSource("src/app/api/example/route.ts", "export async function GET() {}"), "route-handler");
  assert.equal(classifyRpcSource("src/app/profile/page.tsx", "export default function Page() {}"), "server-component");
});

test("RPC report highlights browser callsites and unknown dynamic names", () => {
  const calls = [
    ...parseRpcCallSites('"use client";\nclient.rpc("read_profile", {});', "src/components/profile.tsx"),
    ...parseRpcCallSites("client.rpc(name, {});", "src/lib/dynamic.ts"),
  ];
  const report = buildRpcCallsiteReport(calls, functions, acl);
  assert.equal(report.summary.clientCallsites, 1);
  assert.equal(report.summary.dynamicCallsites, 1);
  assert.match(report.markdown, /Kiểm tra ranh giới client\/server/);
  assert.match(report.markdown, /Cần review thủ công RPC động/);
});

test("RPC report keeps missing source caller as review-needed, not an unused-function verdict", () => {
  const calls = parseRpcCallSites('client.rpc("read_profile", {});', "src/app/profile/page.tsx");
  const report = buildRpcCallsiteReport(calls, functions, acl);
  assert.match(report.markdown, /không kết luận là không sử dụng/);
  assert.match(report.markdown, /public.update_profile\(uuid, text\)/);
});


test("project RPC audit has no client, dynamic, or statically uncalled authenticated RPCs", async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const report = await scanRpcCallsites(root);
  assert.equal(report.summary.clientCallsites, 0);
  assert.equal(report.summary.dynamicCallsites, 0);
  assert.equal(report.summary.callableWithoutSourceCaller, 0);
  assert.equal(report.summary.unmatchedCallsites, 0);
});
