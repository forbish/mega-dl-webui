import assert from 'node:assert/strict';
import test from 'node:test';
import { checkReleaseImage } from '../scripts/check-release-image.mjs';

const tag = 'v1.2.5';
const image = 'ghcr.io/example/app';
const digest = 'sha256:' + 'a'.repeat(64);
const other = 'sha256:' + 'b'.repeat(64);
const record = `Container image: \`${image}@${digest}\``;
const release = { tag_name: tag, draft: false, prerelease: false, body: `Notes\r\n${record}\r\n` };

test('mirror requires agreement between publisher, GHCR and release notes', () => {
  checkReleaseImage(release, tag, image, digest, digest);
  assert.throws(() => checkReleaseImage(release, tag, image, digest, other));
  assert.throws(() => checkReleaseImage(release, tag, image, other, other));
  assert.throws(() => checkReleaseImage(release, tag, image, digest, 'missing'));
});

test('only standalone backfills allow absent records, never conflicting ones', () => {
  const legacy = { ...release, body: null };
  checkReleaseImage({ ...legacy, tag_name: 'v1.1.25' }, 'v1.1.25', image, digest, '');
  assert.throws(() => checkReleaseImage(legacy, tag, image, digest, ''));
  assert.throws(() => checkReleaseImage(legacy, tag, image, digest, digest));
  assert.throws(() => checkReleaseImage(legacy, tag, image, digest));
  assert.throws(() => checkReleaseImage(legacy, tag, image, 'latest', ''));
  assert.throws(() => checkReleaseImage(release, tag, image, other, ''));
});

test('published recovery requires an unambiguous stable release and original image', () => {
  checkReleaseImage(release, tag, image, digest);
  for (const change of [{ draft: true }, { prerelease: true }, { tag_name: 'v1.2.4' },
    { body: release.body + record }, { body: record.replace(image, 'ghcr.io/example/other') }]) {
    assert.throws(() => checkReleaseImage({ ...release, ...change }, tag, image, digest));
  }
});
