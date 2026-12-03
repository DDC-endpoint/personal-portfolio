// Snapshots the GitHub contribution calendar for § 03's skyline into
// lib/contributions.json. .github/workflows/contributions.yml runs it daily and
// deploys; `npm run contributions` runs it by hand. The site itself never
// calls GitHub.
//
// Needs a GitHub token to call the GraphQL API (any token works, no scopes):
// GITHUB_TOKEN from the environment, else the gh CLI's (`gh auth token`).
// The token is only sent to api.github.com and never written anywhere.
// The file holds only what the public profile already shows: one count per
// day for the last year.
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const USER = "DDC-endpoint";
const OUT = fileURLToPath(new URL("../lib/contributions.json", import.meta.url));

function token() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  try {
    return execSync("gh auth token", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    throw new Error("No token: set GITHUB_TOKEN or log in with `gh auth login`.");
  }
}

const query = `query($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        weeks { contributionDays { date contributionCount } }
      }
    }
  }
}`;

const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json", "User-Agent": "portfolio-skyline" },
  body: JSON.stringify({ query, variables: { login: USER } }),
});
if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
const json = await res.json();
if (json.errors) throw new Error(json.errors.map((e) => e.message).join("; "));

const days = json.data.user.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
const snapshot = {
  user: USER,
  // The calendar's first day is a Sunday; day i is start + i days.
  start: days[0].date,
  counts: days.map((d) => d.contributionCount),
};
writeFileSync(OUT, JSON.stringify(snapshot) + "\n");
const total = snapshot.counts.reduce((a, b) => a + b, 0);
console.log(`Wrote ${snapshot.counts.length} days (${snapshot.start} on), ${total} contributions, to lib/contributions.json`);
