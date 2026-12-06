# The New Neighbor

A co-design game about the **arctic entryway**: a group plans the cold room at the front door of a new neighbor's home, together, on **one shared screen**.

![The New Neighbor landing page](docs/screenshots/landing.png)

**▶ [Play now](https://ithomas25.github.io/arctic-entry-new-neighbor/)** · **⤓ [Download the offline version](offline/new-neighbor-offline.html)** (one file, about 1 MB; open it in any browser, no internet needed)

> The Play link works once the repository is public and GitHub Pages is switched on (see [Publishing](#publishing-the-site)). Until then, run it locally (below) or open the offline file.

---

## How to play

Everyone plays on **one shared screen**: a laptop, tablet or big screen. Nobody needs their own phone. After **Play now**, choose **Play together** or **Play on my own**. It takes about 45 minutes.

### Together, around one screen (2 to 6 people)
- **Choose who's who.** One person is the **new neighbor**, the one moving in. Everyone else (1 to 5 people) is a **community member**, who knows how entryways work here.
- **Tap your tab, then play.** Each player has a tab along the top. Before you do something, tap **your own tab**: it decides who is acting. Pass the device around, or let one person tap for whoever is talking.
- **Shared first, then your own.** Goals and sorting are shared. From the Orient step on, each player designs and fills **their own** entryway.
- **Moving on.** Each player taps **I agree** when ready; the new neighbor can tap **We all agree** to move everyone on.

### On your own
- You play a **community member**, helping a new neighbor who isn't at the table.
- **No tabs**: every tool is on one screen. You design **one** entryway and press **Next step**.

### The six steps
1. **Set goals:** the new neighbor's and the community's.
2. **Sort what comes in:** drag what belongs into the entryway.
3. **Orient:** set where storms come from and find calm air.
4. **Design:** size the entryway and furnish it.
5. **Place:** put everything into the room.
6. **Score:** goals met, and how well the space fits what it holds.

The landing page has the full version with screenshots, and **? Help** in the game explains each step.

## Running it locally

You need [Node.js](https://nodejs.org) (version 18 or newer). In this folder:

```bash
npm start
```

Then open the address it prints (usually <http://localhost:3000>). `npx serve .` does the same thing. (Opening `index.html` straight from your files doesn't work, because browsers block the game's modules there. The offline file is the exception: it opens with a double-click.)

## Project background

The New Neighbor is part of **Co-Designing Arctic Entryways**, an NSF-funded research project at the [AK Design Collaboratory](https://akcollaboratory.org) that builds climate-planning tools *with* Alaska Native communities.

- **Online edition:** an online, multi-device version (everyone on their own phone) is on Claude.ai: `[PLACEHOLDER: link]`. This repository is the **one-shared-device edition**.
- **The first version:** *Four Households* now lives in its own repository, [`arctic-entry-four-households`](https://github.com/ithomas25/arctic-entry-four-households). `[TO VERIFY: link once that repository exists]`

## Credits

- **Isabella Thomas**: Design & development, `[title / affiliation]`
- **Curtis Trueblood**: Design & development, `[title / affiliation]`
- **Todd Nicewonger**: Project supervisor, `[title / affiliation]`

Community partners and collaborators: `[TO BE WRITTEN WITH TODD]`. See [CONTRIBUTORS.md](CONTRIBUTORS.md).

Outside software and fonts are listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Funding

This material is based upon work supported by the National Science Foundation under Award No. `[NSF AWARD #]`. Any opinions, findings, and conclusions or recommendations expressed in this material are those of the author(s) and do not necessarily reflect the views of the National Science Foundation.

## License

License: to be determined. The options are compared in [docs/LICENSING-OPTIONS.md](docs/LICENSING-OPTIONS.md).

## Contact

`[PROJECT CONTACT]`

## Data and privacy

The game doesn't collect, send or store anything about players. No participant data belongs in this repository; see [docs/DATA-HANDLING.md](docs/DATA-HANDLING.md).

---

## For the team: keeping the repository up to date

### The scripts

Run `npm install` once first. Then:

| Command | What it does |
|---|---|
| `npm start` | Runs the game on your computer. |
| `npm run build:offline` | Rebuilds `offline/new-neighbor-offline.html` from the current code. Run it after any change to `src/`, `content/` or `styles.css`, and commit the result. (It also runs `npm run cite`.) |
| `npm run cite` | After editing `CITATION.cff`, updates the citations on the Credits screen and in this README. |
| `npm run screenshots` | Retakes the pictures in `docs/screenshots/` (used on the landing page and here). |
| `npm run test:play` | Plays the whole game automatically in Chrome, Firefox and Safari's engine (mouse and touch, alone and with several players), plus the offline file with no internet. Needs `npx playwright install` once. |

### Publishing the site

`.github/workflows/deploy.yml` runs on every push to `main`. It rebuilds the offline file, commits it back if it changed (so the download link and the repository never drift apart), and publishes the site to GitHub Pages.

- **Where to watch it:** the **Actions** tab at the top of the repository. Each push shows a run; click it to see each step.
- **🟡 / ✅ / ❌:** yellow is running, a green check means it worked, a **red ❌ means a step failed** and the site wasn't updated. Click the run, then the red step, to read the error. The game that's already online keeps working; nothing is broken for players.
- **Until the repository is public**, the publishing step is skipped on purpose (GitHub Pages on a private repository needs a paid plan). To go live: settle the license, make the repository public, then in **Settings → Pages** set **Source** to **GitHub Actions**, and re-run the workflow from the Actions tab.
- **Branch protection (recommended):** in **Settings → Branches**, protect `main` so changes arrive through pull requests. If you do, allow GitHub Actions to push, or the "commit the offline file back" step will fail; alternatively, always run `npm run build:offline` before merging.

### More

- [docs/development/](docs/development/): how the game was developed.
- [docs/LICENSING-OPTIONS.md](docs/LICENSING-OPTIONS.md): the licensing memo.
- Found a problem? Open an issue ("Something broke" or "Suggestion").

## How to cite

<!-- cite:start (made by scripts/cite.js from CITATION.cff) -->
If you use this work in your research, please cite the following:

**APA**

```text
Thomas, I., Trueblood, C., & Nicewonger, T. (2026). The New Neighbor (Version 1.0.0) [Computer software]. https://github.com/ithomas25/arctic-entry-new-neighbor
```

**BibTeX**

```bibtex
@software{thomas_2026_new_neighbor,
  author  = {Thomas, Isabella and Trueblood, Curtis and Nicewonger, Todd},
  title   = {The New Neighbor},
  version = {1.0.0},
  year    = {2026},
  url     = {https://github.com/ithomas25/arctic-entry-new-neighbor}
}
```
<!-- cite:end -->
