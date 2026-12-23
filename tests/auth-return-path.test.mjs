
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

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

const canImportTs = Boolean(process.features?.typescript);

test(
  "safeInternalPath giữ route private hợp lệ và chặn open redirect",
  { skip: !canImportTs },
  () => {
    const file = pathToFileURL(
      path.join(root, "src/lib/auth/redirects.ts")
    ).href;

    const invite =
      "/workspace-invitations/accept?token=AbC_123-xyz";

    const allowed = [
      invite,
      "/notifications?filter=unread",
    ];

    const blocked = [
      "//evil.com",
      "/\\evil.com",
      "/\t/evil.com",
      "https://evil.com",
      "javascript:alert(1)",
      "/login",
      "/register",
      "/auth/callback?code=1",
      "",
      null,
    ];

    const script = `
      import { safeInternalPath } from ${JSON.stringify(file)};

      const inputs = ${JSON.stringify([...allowed, ...blocked])};

      console.log(
        JSON.stringify([
          ...inputs.map((value) => safeInternalPath(value)),
          safeInternalPath(undefined)
        ])
      );
    `;

    const result = spawnSync(
      process.execPath,
      [
        "--no-warnings",
        "--input-type=module",
        "-e",
        script,
      ],
      {
        encoding: "utf8",
      }
    );

    assert.equal(result.status, 0, result.stderr);

    const outputs = JSON.parse(result.stdout);

    allowed.forEach((value, index) => {
      assert.equal(
        outputs[index],
        value,
        `Phải giữ nguyên route hợp lệ: ${value}`
      );
    });

    blocked.forEach((value, index) => {
      assert.equal(
        outputs[allowed.length + index],
        "/overview",
        `Phải chặn: ${String(value)}`
      );
    });

    assert.equal(
      outputs[outputs.length - 1],
      "/overview",
      "Giá trị undefined phải sử dụng fallback /overview"
    );
  }
);
