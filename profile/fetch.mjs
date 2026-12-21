// Reads public profile data from the GitHub GraphQL API into profile/data/.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN is not set: skipping fetch. Cards will use sample data.');
  process.exit(0);
}

const root = new URL('.', import.meta.url);
const { username } = JSON.parse(await readFile(new URL('config.json', root), 'utf8'));

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${token}`, 'user-agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.errors) throw new Error(`GitHub API ${res.status}: ${JSON.stringify(body.errors ?? body.message)}`);
  return body.data;
}

const { user } = await gql(`query($login: String!) {
  user(login: $login) {
    avatarUrl(size: 460)
    followers { totalCount }
    pullRequests { totalCount }
    issues { totalCount }
    contributionsCollection {
      totalCommitContributions
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount contributionLevel } }
      }
    }
  }
}`, { login: username });

const repos = [];
let after = null;
do {
  const page = (await gql(`query($login: String!, $after: String) {
    user(login: $login) {
      repositories(first: 100, after: $after, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false) {
        pageInfo { hasNextPage endCursor }
        nodes { stargazerCount languages(first: 20) { edges { size node { name } } } }
      }
    }
  }`, { login: username, after })).user.repositories;
  repos.push(...page.nodes);
  after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
} while (after);

const languages = {};
for (const repo of repos) for (const { size, node } of repo.languages.edges) languages[node.name] = (languages[node.name] ?? 0) + size;

const levels = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];
const calendar = user.contributionsCollection.contributionCalendar;
const data = {
  commits: user.contributionsCollection.totalCommitContributions,
  pullRequests: user.pullRequests.totalCount,
  issues: user.issues.totalCount,
  stars: repos.reduce((n, r) => n + r.stargazerCount, 0),
  repos: repos.length,
  followers: user.followers.totalCount,
  totalContributions: calendar.totalContributions,
  days: calendar.weeks.flatMap(w => w.contributionDays).map(d => ({
    date: d.date, count: d.contributionCount, level: levels.indexOf(d.contributionLevel),
  })),
  languages,
};

await mkdir(new URL('data/', root), { recursive: true });
await writeFile(new URL('data/github.json', root), JSON.stringify(data, null, 2) + '\n');

// The avatar is the fallback photo when config.photo does not exist.
const avatar = await fetch(user.avatarUrl);
if (avatar.ok) await writeFile(new URL('data/avatar', root), Buffer.from(await avatar.arrayBuffer()));
console.log(`Saved ${data.days.length} days and ${data.repos} repos for ${username}.`);
