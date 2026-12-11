import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const renovateBotId = 29139614;
const dependencyFiles = new Set(['.node-version', 'Dockerfile', 'package.json', 'package-lock.json']);

export async function isRenovateRelease(repo, sha, get) {
  const associated = await get(`commits/${sha}/pulls`);
  const matches = associated.filter(
    (pr) => pr.merged_at && pr.merge_commit_sha === sha &&
      pr.base.ref === 'main' && pr.base.repo.full_name === repo && pr.user.id === renovateBotId,
  );
  if (matches.length !== 1) return false;

  const pr = await get(`pulls/${matches[0].number}`);
  if (!pr.merged || pr.merge_commit_sha !== sha || pr.base.ref !== 'main' ||
      pr.base.repo.full_name !== repo || pr.user.id !== renovateBotId ||
      pr.merged_by?.id !== renovateBotId || !Number.isInteger(pr.changed_files) ||
      pr.changed_files < 1 || pr.changed_files > dependencyFiles.size) return false;

  const files = await get(`pulls/${pr.number}/files`);
  return files.length === pr.changed_files &&
    files.every((file) => file.status === 'modified' && dependencyFiles.has(file.filename));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { GITHUB_ACTOR_ID, GITHUB_API_URL, GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_OUTPUT, GH_TOKEN } = process.env;
  const get = async (path) => {
    const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/${path}`, {
      headers: { Authorization: `Bearer ${GH_TOKEN}`, Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`GitHub GET ${path} returned ${response.status}`);
    return response.json();
  };
  const eligible = Number(GITHUB_ACTOR_ID) === renovateBotId &&
    await isRenovateRelease(GITHUB_REPOSITORY, GITHUB_SHA, get);
  appendFileSync(GITHUB_OUTPUT, `eligible=${eligible}\n`);
}
