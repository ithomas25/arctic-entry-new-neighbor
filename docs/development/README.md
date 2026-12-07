# How the game was developed

The New Neighbor was developed **iteratively with Claude** (Anthropic's AI assistant), inside a
Claude.ai artifact. The design team described the game, played each version, and asked for
changes, round after round. The rules, steps, scoring, wording and content were shaped through
community-centered design; Claude wrote the code to match.

The repository's first commit is the unmodified export of that artifact (tag
`v0.0-claude-artifact`, once it has been created on GitHub). Everything after it was a set of
small, separate changes to turn it into the one-shared-device edition; each change has its own
commit with a plain-language message.

## The documents

- **The game-development document:**
  `[Isabella: add the game-development document used to generate the game here]`
- **[publish-prompt.md](publish-prompt.md):** the instructions given to Claude Code to prepare
  this repository for publishing (removing Four Households, one-device play, credits, the offline
  build, the licensing memo, and these docs).

## For whoever works on it next

- The game itself is in `src/v2/` (start at `app.js`); its content is in `content/v2/neighbor.json`
  and `content/fixtures.json`. The landing page is `src/home.js`.
- Keep changes small, and keep the wording and rules as they are unless the team decides
  otherwise with the communities.
- three.js and the IBM Plex fonts are served from `vendor/`, not a CDN. If you upgrade three.js in
  `package.json`, copy `node_modules/three/build/three.module.js` into `vendor/three/` as well.
- After any change, run `npm run build:offline` and `npm run test:play`, and commit the rebuilt
  offline file. See the main [README](../../README.md#for-the-team-keeping-the-repository-up-to-date).
