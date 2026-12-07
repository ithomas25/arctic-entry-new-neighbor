# Licensing options for The New Neighbor

**For:** PSU legal (PDX) and Todd Nicewonger
**From:** The New Neighbor design team (Isabella Thomas, Curtis Trueblood)
**Status:** A neutral comparison to support a decision. **This is not legal advice**, and no
license has been chosen. The repository has no `LICENSE` file yet; the README says
"License: to be determined."

---

## 1. What needs a license

| Part | Where | What it is |
|---|---|---|
| **Code** | `src/`, `scripts/`, `index.html`, `styles.css`, `.github/` | The game's software |
| **Game content** | `content/` (goals, items, fixtures, rules data), help and rules text inside `src/v2/help.js` and `src/v2/bear.js`, item drawings in `content/art/`, screenshots in `docs/` | What the game says and shows; some of it came from community input |
| **Offline file** | `offline/new-neighbor-offline.html` | A build of the code + content + three.js in one file. It would carry whatever licenses its parts carry. |

Code and content can be licensed **separately** (see section 5).

## 2. Do our dependencies rule anything out?

**No.** Details are in [THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md).

- **three.js (MIT)** is shipped in `vendor/three/` and inside the offline file. MIT is permissive and can be combined
  with every option below, including the GPL family. Its one condition: keep its copyright and
  license notice (already done in THIRD-PARTY-NOTICES.md).
- **IBM Plex fonts (SIL OFL 1.1)** are shipped in `vendor/fonts/`. The OFL allows bundling them
  alongside software under any license, as long as the license travels with them.
- **Playwright (Apache 2.0)** is a development tool only; it isn't part of what players get.

## 3. Our goals, and one thing to know up front

- **Welcome:** academic and community reuse, adaptation and study.
- **Todd's concern:** a company taking the game, making it private, and charging for it.

**No open-source license forbids charging money.** The Open Source Definition requires that
anyone may use and sell the software, including companies. What licenses *can* control is
whether a company may **keep its changes secret**:

- **Permissive licenses** (MIT, BSD, Apache) let anyone make a modified version, keep it closed,
  and sell it. They only require credit.
- **Copyleft licenses** (GPL family) let anyone sell it too, but anyone who passes on a modified
  version must release it **under the same license, with its source code**. A company could
  charge, but it couldn't make the game proprietary, and anyone who received it could share it
  for free. In practice that removes most of the incentive to "take it private."

**The web question.** Plain GPL obligations are triggered by *distributing* ("conveying") the
software. For server software, running a modified copy on a website isn't distribution, so a
company could host a changed version without sharing its changes. That's the well-known gap
that **AGPLv3** closes: it also applies when people use the software over a network.

A nuance for legal to weigh: **this game runs entirely in the player's browser.** Visiting a
hosted copy sends the game's code itself to the player's computer, which the Free Software
Foundation treats as conveying under GPLv3. So plain GPLv3 may already cover a hosted copy of
*this* game. AGPLv3 removes the doubt, and would also cover any future server-side part (for
example, a hosted online multiplayer service). `[Question for legal]`

## 4. The options side by side

| | Kind | Closed, paid versions allowed? | Must modified versions share source? | Covers hosting online? | Explicit patent grant | Notes |
|---|---|---|---|---|---|---|
| **MIT** | Permissive | Yes | No | n/a | No | Shortest and most widely used. Same license as three.js. |
| **BSD 3-Clause** | Permissive | Yes | No | n/a | No | Like MIT, plus: you can't use the authors' or university's names to promote a derivative without permission. |
| **Apache 2.0** | Permissive | Yes | No | n/a | **Yes** | Like MIT, plus an explicit patent license from contributors and a requirement to mark changed files. Common in institutional and research software. |
| **LGPL (2.1 / 3)** | Weak copyleft | Mostly yes | Only for changes to the library itself | No | v3 only | Designed for **libraries** that closed programs can use. A game isn't a library, so it doesn't fit our goal. |
| **GPLv2** | Copyleft | No closed versions | Yes, when distributed | Unclear | No | **Outdated for this use:** written before the web, no explicit patent terms, and not compatible with Apache 2.0 code. |
| **GPLv3** | Copyleft | No closed versions | Yes, when distributed | Probably, for an in-browser game (see section 3) | Yes | Modern GPL. |
| **AGPLv3** | Strong copyleft | No closed versions | Yes, when distributed **or offered over a network** | **Yes** | Yes | Closes the hosting gap explicitly. Some companies avoid AGPL code altogether, which reduces corporate reuse. That may be either a feature or a cost, depending on goals. |

**Simplest, widest adoption:** MIT, BSD or Apache 2.0, which allow closed commercial forks.
**Strongest protection against "taking it private":** AGPLv3, then GPLv3.

## 5. Licensing code and content separately

Creative Commons licenses are designed for content (text, drawings, data), not code. A common
pattern is one license for code and another for content. For example:

| Pattern | Code | Content (`content/`, rules text, drawings, screenshots) |
|---|---|---|
| Copyleft throughout | AGPLv3 | **CC BY-SA 4.0**: reuse and adapt with credit; adaptations must stay under the same license |
| Permissive throughout | Apache 2.0 | **CC BY 4.0**: reuse and adapt with credit |
| Mixed | Apache 2.0 or MIT | CC BY-SA 4.0 |

- **CC BY-SA 4.0 is one-way compatible with GPLv3**, so adapted content could flow into a
  GPL-licensed game.
- **"NC" (NonCommercial) variants** (CC BY-NC, CC BY-NC-SA) do forbid commercial use, but
  they are **not "open source"** or "open content." "Commercial" is also not always clear-cut:
  for example, would a community organization charging a workshop fee count?
- Some content may need to be **left out of any open license** (see section 6).

## 6. A flag for the research team (not a legal conclusion)

Some of the game's content (goals, items, practices, words for the room) came from community
input. Open licenses are **irrevocable and worldwide**: once released, anyone may reuse and
adapt that content for any purpose, and the community cannot later withdraw it.

Questions for the research team to consider, before choosing a content license:

- Should **Indigenous data sovereignty** principles shape how this content is licensed and
  credited? Examples are the **CARE Principles** for Indigenous Data Governance (Collective
  benefit, Authority to control, Responsibility, Ethics).
- Do **community agreements, consent terms, or the research protocol** limit how
  community-contributed content may be shared? `[TO VERIFY with the research protocol]`
- Should community-derived content be **separated** from the openly licensed parts, or carry
  its own terms or attribution? Tools such as **Local Contexts** Traditional Knowledge (TK)
  and Biocultural (BC) Labels and Notices exist for this; whether to use them is a decision for
  the communities and the research team.
- How should **community contributors be credited**? (CONTRIBUTORS.md doesn't list community
  partners yet.)

## 7. Funder and university requirements

- `[Todd: NSF Arctic research archiving / open-access requirements]`
- Award number for the acknowledgment: GR1172
- PSU intellectual-property policy: who holds copyright in the code and content? `[Question for legal]`

## 8. Questions to bring to legal

1. Who is the **copyright holder**: the university, the individual authors, or both? Does PSU's
   IP policy or the NSF award terms decide this?
2. Does the **NSF award** (or NSF Arctic Sciences policy) require or favor a particular license,
   open access, or archiving (for example, a DOI)?
3. Given that the game runs **entirely in the browser**, does plain **GPLv3** already cover hosted
   modified copies, or is **AGPLv3** needed for that protection?
4. Is **copyleft (AGPLv3/GPLv3)** consistent with the university's technology-transfer goals, or
   is a permissive license (Apache 2.0 / MIT) preferred?
5. Should **code and content** be licensed separately? Which content license fits?
6. Can community-contributed content be openly licensed at all, under the **research
   protocol and community agreements**? What should be held back or labeled?
7. Do contributors (current and future, including students) need a **contributor agreement**?
8. What **copyright line** should appear (for example, "© 2026 Portland State University" or the
   authors' names)?

## 9. Once a decision is made

- Add a `LICENSE` file (and, if content is separate, a `content/LICENSE`).
- Add the license's SPDX id to `CITATION.cff` (`license:`) and `package.json`, then run
  `npm run build:offline`.
- Replace "License: to be determined" in the README.
- Then the repository can be made public and GitHub Pages switched on.
