import assert from 'node:assert/strict';
import test from 'node:test';
import { isRenovateRelease } from '../scripts/renovate-release.mjs';

const sha = 'a'.repeat(40);
const repo = 'forbish/mega-dl-webui';
const bot = { id: 29139614, type: 'Bot' };
const pull = {
  number: 137, merged: true, merged_at: '2026-12-10T05:32:33Z', merge_commit_sha: sha,
  base: { ref: 'main', repo: { full_name: repo } },
  user: bot, merged_by: bot, changed_files: 1,
};
const dockerfile = { filename: 'Dockerfile', status: 'modified' };

function qualify({ association = [pull], detail = pull, files = [dockerfile] } = {}) {
  return isRenovateRelease(repo, sha, async (path) => {
    if (path === `commits/${sha}/pulls`) return association;
    if (path === 'pulls/137') return detail;
    if (path === 'pulls/137/files') return files;
    throw new Error(`Unexpected request: ${path}`);
  });
}

test('qualifies an exact Renovate automerge that changes a dependency file', async () => {
  assert.equal(await qualify(), true);
});

test('requires a unique, exact association with a main merge', async () => {
  assert.equal(await qualify({ association: [] }), false);
  assert.equal(await qualify({ association: [pull, pull] }), false);
  assert.equal(await qualify({ detail: { ...pull, merge_commit_sha: 'b'.repeat(40) } }), false);
  assert.equal(await qualify({ detail: { ...pull, merged: false } }), false);
  assert.equal(await qualify({ detail: { ...pull, base: { ...pull.base, ref: 'dev' } } }), false);
});

test('rejects human merges, other bot PRs, and changed sources or workflows', async () => {
  assert.equal(await qualify({ detail: { ...pull, merged_by: { id: 1, type: 'User' } } }), false);
  assert.equal(await qualify({ detail: { ...pull, user: { ...bot, id: 9 } } }), false);
  for (const filename of ['server/index.js', '.github/workflows/ci.yml', 'renovate.json']) {
    assert.equal(await qualify({ files: [{ ...dockerfile, filename }] }), false);
  }
});

test('rejects incomplete file lists and renamed dependency files', async () => {
  assert.equal(await qualify({ files: [] }), false);
  assert.equal(await qualify({ files: [{ ...dockerfile, status: 'renamed' }] }), false);
});
