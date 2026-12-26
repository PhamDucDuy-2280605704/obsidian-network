
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ts = require("typescript");

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);

const read = (relativePath) =>
  readFile(path.join(root, relativePath), "utf8");

test(
  "Register đọc next đã kiểm tra và truyền returnTo xuống AuthForm",
  async () => {
    const page = await read("src/app/register/page.tsx");

    assert.match(
      page,
      /safeInternalPath\(nextValue, DEFAULT_RETURN_PATH\)/
    );

    assert.match(
      page,
      /<AuthForm mode="register" returnTo=\{returnTo\} \/>/
    );

    assert.match(page, /redirect\(returnTo\)/);
    assert.doesNotMatch(page, /redirect\("\/workspaces"\)/);
  }
);

test(
  "AuthForm giữ return path khi chuyển login và register",
  async () => {
    const form = await read("src/components/auth/auth-form.tsx");

    assert.match(form, /authLink\("\/register", returnTo\)/);
    assert.match(form, /authLink\("\/login", returnTo\)/);
    assert.match(form, /router\.replace\(returnTo\)/);
  }
);

test(
  "authLink luôn kiểm tra returnTo bằng safeInternalPath",
  async () => {
    const helper = await read("src/lib/auth/return-path.ts");

    assert.match(
      helper,
      /safeInternalPath\(returnTo, DEFAULT_RETURN_PATH\)/
    );

    assert.match(helper, /encodeURIComponent\(safe\)/);
    assert.match(helper, /safe === DEFAULT_RETURN_PATH \? path/);
  }
);

test(
  "safeInternalPath giữ route private hợp lệ và chặn open redirect",
  async () => {
    const source = await read("src/lib/auth/redirects.ts");
    const compiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText;

    const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`;
    const { safeInternalPath } = await import(moduleUrl);

    const invite = "/workspace-invitations/accept?token=AbC_123-xyz";
    const allowed = [invite, "/notifications?filter=unread"];
    const blocked = [
      "//evil.com",
      "/\\\\evil.com",
      "/\\t/evil.com",
      "https://evil.com",
      "javascript:alert(1)",
      "/login",
      "/register",
      "/auth/callback?code=1",
      "",
      null,
    ];

    for (const value of allowed) {
      assert.equal(safeInternalPath(value), value, `Phải giữ nguyên route hợp lệ: ${value}`);
    }

    for (const value of blocked) {
      assert.equal(safeInternalPath(value), "/overview", `Phải chặn: ${String(value)}`);
    }

    assert.equal(safeInternalPath(undefined), "/overview");
  },
);
