import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function checkReleaseImage(release, tag, image, digest, expected) {
  if (release.tag_name !== tag || release.draft !== false || release.prerelease !== false) {
    throw new Error('Expected a published stable release for the requested tag');
  }
  if (!/^sha256:[0-9a-f]{64}$/.test(digest) || (expected && digest !== expected)) {
    throw new Error('Unexpected GHCR index digest');
  }

  // Standalone backfills can predate the release writer's image record.
  const records = (release.body ?? '').split(/\r?\n/).filter(line => line.startsWith('Container image:'));
  if (!records.length && expected === '' && /^v1\.[01]\.[0-9]+$/.test(tag)) return;
  if (records.length !== 1 || records[0] !== `Container image: \`${image}@${digest}\``) {
    throw new Error('GHCR index does not match the release image record');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  checkReleaseImage(JSON.parse(readFileSync(0, 'utf8')), ...process.argv.slice(2));
}
