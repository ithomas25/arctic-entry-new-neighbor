# Third-party notices

The New Neighbor uses a small amount of other people's work. This file lists every piece,
its license, and how the game uses it. (The game's own license is still to be decided; see
[docs/LICENSING-OPTIONS.md](docs/LICENSING-OPTIONS.md).)

| What | Version | License | How it's used | Shipped in this repo? |
|---|---|---|---|---|
| [three.js](https://threejs.org) | r160 (0.160.0) | MIT | Draws the turning 3D view of the room | **Yes**: `vendor/three/` (served by the web version) and inside `offline/new-neighbor-offline.html`. |
| [IBM Plex](https://github.com/IBM/plex) fonts (Sans, Serif, Mono) | Fontsource 5.3 builds; only the weights used (Sans 400/500/600, Serif 400/500, Mono 400/500), Latin and Latin Extended | SIL Open Font License 1.1 | The game's typefaces | **Yes**: `vendor/fonts/`, served by the web version. The offline file uses the device's own fonts. |
| [Playwright](https://playwright.dev) | 1.63.0 | Apache 2.0 | Development only: takes the screenshots and runs the playthrough tests | **No**: installed by `npm install`, never part of the game. |

**Written for this project, not third-party:** all of the game's code in `src/` and `scripts/`.
The spreadsheet (.xlsx) and zip writers in the original export were also hand-written; they
were removed along with the feedback form.

**Item drawings** in `content/art/` (bottle, bucket, chainsaw, jerrycan, toolbox, tote): simple
line drawings that appear to have been made for this game. `[TO VERIFY]`: confirm their source.

---

## three.js: MIT License

```text
The MIT License

Copyright © 2010-2023 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## IBM Plex: SIL Open Font License 1.1

Copyright © 2017 IBM Corp. with Reserved Font Name "Plex". Licensed under the SIL Open Font
License, Version 1.1: <https://openfontlicense.org>. The font files in `vendor/fonts/` are
redistributed unmodified, with the full license text in `vendor/fonts/OFL.txt`.

## Playwright: Apache License 2.0

Copyright (c) Microsoft Corporation. Licensed under the Apache License, Version 2.0:
<https://www.apache.org/licenses/LICENSE-2.0>. Used only as a development tool.
