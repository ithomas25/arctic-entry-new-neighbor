# Publishing prompt

> **Archived record:** this is the original prompt, kept as written. The `[PLACEHOLDER]`-style notes below have since been answered and aren't open items.

The instructions given to Claude Code to prepare this repository for publishing, saved as
written (task 11 asked for this). A later reply also said: fix the separate word-freeze bug as
part of task 4, and remove the "where are you playing" field.

---

## Who we are

We're **Isabella Thomas** and **Curtis Trueblood**, designers on the **Co-Designing Arctic Entryways** project at the AK Design Collaboratory (akcollaboratory.org). It's NSF-funded research building climate-planning tools *with* Alaska Native communities, supervised by **Todd Nicewonger**. We're designers, not software engineers, so explain technical choices in plain language, and tell us before you do anything public, irreversible, or that costs money.

## What this repo is

The repo's first commit is the **unmodified export** of a game built inside a Claude.ai artifact. It holds two games that share some files:
- **The New Neighbor** (`src/v2/`, `content/v2/neighbor.json`, `content/fixtures.json`): **this repo's game.**
- **Four Households** (`src/ui/`, `src/core/`, `src/rules/`, `src/render/`, `src/content/loader.js`, most of `content/*.json`, `tests/`): the first version. It's getting **its own separate repo**, so remove it from this one.

The Claude.ai version stays live as the "online edition." **This GitHub copy is the one-shared-device edition.**

## The most important rule: minimal changes

**Do not rewrite, refactor, rename, reformat, or "clean up" the game.** Rules, steps, scoring, wording, drawings, and content were shaped through community-centered design and must play exactly the same. Make only the changes listed below, each in its own small commit with a plain-language message. If you spot something else worth changing, add it to a **"Suggestions (not done)"** list in your final summary instead of doing it.

Before changing anything, tag the first commit `v0.0-claude-artifact` and push the tag, so the original is always recoverable.

## Tasks

### 1. Separate The New Neighbor from Four Households
- Find every file The New Neighbor actually needs by following the imports from `src/v2/app.js` and `src/home.js`. Note that it reaches into shared files such as `src/ui/net.js`, `src/ui/axon.js`, `src/home-nav.js`, and `src/core/` via `net.js`.
- Remove only the Four Households files nothing in The New Neighbor imports. Keep shared files where they are, and don't move files around just to tidy up.
- Remove the Four Households card from the home page. Show us the list of deleted files before committing.

### 2. Single shared device only (no Claude.ai dependencies)
- Online multiplayer uses `window.claude.use('db')` in `src/ui/net.js`, which exists only on Claude.ai. Off Claude.ai, `initNet()` returns false and the game should already fall back to one device.
- **Prefer the least invasive fix:** confirm that with no `window.claude`, no host/join/online option or "play on your own phone" wording appears anywhere. Only if something does show, hide it (a small guard, not a rewrite). Update the home/landing text that advertises phone play.
- `window.claude.use('downloads')` in `home.js` and `feedback.js` already has a normal-download fallback, so confirm it works.
- Report every remaining `window.claude` reference and why it's harmless (or remove it).

### 3. Remove the feedback form; add Credits & Contact
- For research-privacy reasons, the in-game feedback step comes out of the public game. Remove the feedback step from the game flow and from any setup toggle (`feedbackOn` / `G.ui.feedback` / the `feedback` phase in `src/v2/model.js`) in the smallest way that keeps the game working end to end. Delete `feedback.js`, `archive.js`, and `xlsx.js` only if nothing else uses them.
- In its place, at the end of the game and reachable from the menu, add a **Credits & Contact** screen: contributors, project, NSF acknowledgment, contact, how to cite, and a link to the GitHub repo (content in task 6).
- Feedback data must never be written to the repo. See `.gitignore` below.

### 4. Fix the Firefox crash (targeted fix only)
The game crashes in Firefox and works in Chrome. **Reproduce it first** (Playwright with Firefox), find the root cause, and explain it to us in plain language before fixing. Don't guess. Things to *check*, not conclusions: the MutationObserver in `src/v2/term.js` rewriting text it observes, three.js/WebGL setup in `src/v2/scene.js`, pointer/drag events, `<dialog>.showModal()` timing, CSS differences. Make the smallest fix, then confirm a full playthrough in Chrome, Firefox, and Safari/WebKit.

### 5. Landing page: How to Play, with screenshots
Replace the version-picker home page with a landing page:
- What the game is (keep the existing description text), who it's for, and time needed (~45 min)
- **How to play: make the "together vs. alone" question unmistakable.** Read `src/v2/model.js` and `src/v2/help.js` to see exactly how it works, then explain: everyone around **one shared screen** (who taps when, how seats or roles are chosen, the new neighbor vs. community members) and **playing solo** (what changes). This was the biggest confusion our tech advisor raised.
- The six steps (Set goals → Sort what comes in → Orient → Design → Place → Score), one short line + one screenshot each
- **Play now** button and **Download the offline version** button, plus 3 lines on using the offline file with no internet
- Write a Playwright script, `npm run screenshots`, that plays a seeded demo game and saves a screenshot of each step to `docs/screenshots/`, so they can be regenerated any time the game changes.
- Use `[PLACEHOLDER]` for anything about communities, culture, or places. **Don't write cultural content, community names, or Indigenous-language terms.**

### 6. Credits, footer, and citation
- **Footer** on the landing page and a small, unobtrusive one in-game (collapsible so it doesn't crowd play): *Isabella Thomas · Curtis Trueblood · Todd Nicewonger · Co-Designing Arctic Entryways, AK Design Collaboratory · Credits · Source on GitHub*
- **`CONTRIBUTORS.md`** (our "memories" file):
  - Isabella Thomas: Design & development, `[title / affiliation]`
  - Curtis Trueblood: Design & development, `[title / affiliation]`
  - Todd Nicewonger: Project supervisor, `[title / affiliation]`
  - *Community partners and collaborators:* `[TO BE WRITTEN WITH TODD]`. Leave this blank; how community members are named is the community's and research team's call.
  - *AI assistance:* `[Ask us whether to note that the code was developed with Anthropic's Claude.]`
- **`CITATION.cff`**: title, authors (the three above), version `1.0.0`, date, repo URL, license `[TBD]`, DOI blank. GitHub reads this file to show a **"Cite this repository"** button.
- **How to cite** at the bottom of the README and on the Credits screen, generated from `CITATION.cff` in APA and BibTeX, in copyable code blocks, introduced with: *"If you use this work in your research, please cite the following:"*
- **Funding:** `This material is based upon work supported by the National Science Foundation under Award No. [NSF AWARD #].` plus NSF's standard line that opinions and findings are the authors' and don't necessarily reflect NSF's views.
- **Contact:** `[PROJECT CONTACT]` placeholder. In the summary, recommend the most durable option (GitHub Discussions on the repo, a project role address, or the Collaboratory website contact page); team emails will change when the project ends.

### 7. Offline file: in the repo and always up to date
- The existing `offline/new-neighbor-offline.html` (~1 MB, everything inlined, `window.AE_OFFLINE` / `window.AE_CONTENT`) was made by hand, so it won't include tasks 1–6.
- Study how it's built, then write **one script** (`npm run build:offline`, e.g. esbuild + a small Node script) that regenerates it from the current source the same way. Verify by opening the result from `file://` with networking off and playing through all steps.
- Commit the regenerated file at `offline/new-neighbor-offline.html` so it's always in the repo.

### 8. GitHub Pages + auto-sync (set up now, goes live when public)
- Add `.github/workflows/deploy.yml`: on every push to `main`, run `build:offline`, then deploy the site (including the fresh offline file) to **GitHub Pages**. If the regenerated offline file differs from the committed one, commit it back, so the download link and the repo never drift. Explain where to watch it run and what a red ❌ means.
- Use relative paths so it works at `https://<owner>.github.io/arctic-entry-new-neighbor/`.
- Don't make the repo public or turn on Pages; we'll do that after the license is settled.

### 9. `.gitignore`: what to leave OUT, and what must stay IN
Write a `.gitignore` with a plain-language comment header.
- **Ignore:** `node_modules/`, `test-results/`, `playwright-report/`, `.DS_Store`, `Thumbs.db`, editor folders, logs, `.env*` and any secrets.
- **Ignore for research privacy:** any exported participant data (`*.xlsx`, `*feedback*.json`, `feedback-exports/`, `session-data/`). Participant responses must never be committed, even to a private repo.
- **Must NOT be ignored**, so verify with `git ls-files` after committing: `content/**`, `src/**`, `index.html`, `styles.css`, `offline/new-neighbor-offline.html`, `package.json` **and** `package-lock.json`, `scripts/**`, `docs/**` (including screenshots), `.github/**`, `README.md`, `LICENSE` (when added), `CONTRIBUTORS.md`, `CITATION.cff`.
- Finish by printing every file in the folder that is ignored, so we can eyeball that nothing important is missing.

### 10. License: recommend, but don't decide
Scan the code and list every third-party dependency and its license (we expect three.js — MIT, IBM Plex fonts via Google Fonts — SIL OFL 1.1; the .xlsx/zip writers are hand-written). Write `THIRD-PARTY-NOTICES.md`.

Then write `docs/LICENSING-OPTIONS.md`, a neutral memo for **PDX (PSU) legal** and Todd comparing MIT, Apache 2.0, BSD 3-Clause, GPLv2, GPLv3, LGPL, and AGPLv3, covering:
- Whether the dependencies rule anything out
- Our goals: academic reuse is welcome, but Todd wants to stop a company from taking the game private and charging for it. Explain plainly: **no open-source license forbids charging**. Copyleft forces modified versions to stay open source. For a **web game**, plain GPL has a gap (hosting a modified copy online isn't "distribution"), and **AGPLv3** closes it. LGPL is meant for libraries, and GPLv2 is outdated for this use.
- Permissive options (MIT/BSD/Apache): simplest, widest adoption, allow closed commercial forks. Apache 2.0 adds an explicit patent grant over MIT.
- Option to license **code** and **game content** (`content/`, rules text, art) separately, e.g. code under AGPLv3 or Apache 2.0, content under Creative Commons (CC BY-SA 4.0; note that NC variants aren't "open source")
- A flag for the research team (not a legal conclusion): some content came from community input, so should Indigenous data sovereignty principles (e.g., the CARE Principles) or community agreements shape how content is licensed and credited?
- `[Todd: NSF Arctic research archiving / open-access requirements]`
- Questions to bring to legal

Don't add a `LICENSE` file yet. Put `License: to be determined` in the README.

### 11. README and docs
- **`README.md`:** name + one line; screenshot; Play / Download offline links; How to play (short version of the landing page, especially one-device vs. solo); Running it locally (`npx serve .` or the npm script); Project background with a link to akcollaboratory.org; "Online edition" note (an online multi-device version exists on Claude.ai, link `[PLACEHOLDER]`); link to the sister repo `arctic-entry-four-households` as "the first version"; Credits; Funding; How to cite; License (TBD); Contact.
- **`docs/development/`:** a `README.md` explaining the game was developed iteratively with Claude, plus a placeholder `[Isabella: add the game-development document used to generate the game here]`. Also save this prompt there as `publish-prompt.md`.
- **`docs/DATA-HANDLING.md`:** short. No participant data in this repo; where research data does go is `[per Todd / research protocol]`.
- **Issue templates** (`.github/ISSUE_TEMPLATE/`): "Something broke" (browser, device, which step, what happened) and "Suggestion". **No fields asking for names, emails, or personal info.**

## How to work
1. **First,** read the whole codebase and send us a plan: the file list for task 1, your Firefox findings, and anything that worries you. Wait for our OK.
2. Work on a branch called `publish`, one commit per task, then open a **pull request** with a plain-language description.
3. Test: full playthrough in Chromium, Firefox, and WebKit (mouse + touch emulation), solo and with several seats, plus the offline file from `file://` with networking off.
4. **Final summary:** what changed (by task), test results, the Firefox root cause, every `[PLACEHOLDER]` we need to fill, the contact recommendation, and the "Suggestions (not done)" list.

## Ground rules
- Minimal changes, as above.
- Don't make anything public, enable Pages, or add a license without asking.
- Never commit secrets or participant data. If you find any in the export, stop and tell us.
- Mark anything you're unsure of about our communities, NSF, or legal matters as `[TO VERIFY]`.
