import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('SMTP diagnostic CLI is inert when Node.js --test auto-discovers its test- filename', () => {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;

  const result = spawnSync(
    process.execPath,
    ['--test', 'scripts/test-workspace-invitation-smtp.mjs'],
    {
      cwd: projectRoot,
      env,
      encoding: 'utf8',
      timeout: 20000,
      windowsHide: true,
    },
  );

  assert.ifError(result.error);
  assert.equal(result.signal, null, `${result.stdout ?? ''}\n${result.stderr ?? ''}`);
  assert.equal(
    result.status,
    0,
    `Node.js test discovery unexpectedly failed while loading the SMTP CLI.\n${result.stdout ?? ''}\n${result.stderr ?? ''}`,
  );
  assert.doesNotMatch(
    `${result.stdout ?? ''}\n${result.stderr ?? ''}`,
    /Thiếu cấu hình SMTP|Đang kiểm tra kết nối TLS|Sẽ gửi đúng 1 email kiểm thử/i,
    'The interactive SMTP CLI must not start during test discovery.',
  );
});
