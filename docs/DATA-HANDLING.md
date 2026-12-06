# Data handling

**This repository holds no participant data, and must never hold any**, even while it's private.

## What the game keeps

- The game sends nothing anywhere: no accounts, no analytics, no tracking.
- A game lives in the browser tab only, and is gone when the tab is closed. The only thing the
  browser keeps is a note of which help pages were already shown and which game was open (in
  session storage, cleared when the tab closes). Nothing typed in the game is saved or sent.
- The feedback form and the spreadsheet download from the original export were **removed**, so
  the game no longer produces files of player responses.
- The web version loads three.js from jsDelivr and the fonts from Google Fonts, so those services
  see the visitor's IP address, as with any website. The offline file loads nothing.

## What must never be committed

Workshop notes, recordings, photos, spreadsheets, exported responses or anything else from
sessions with participants. `.gitignore` blocks the common file types (`*.xlsx`, `*.xls`, `*.csv`,
`*feedback*.json`, `feedback-exports/`, `session-data/`) as a safety net, but it can't catch
everything: check what you're adding before each commit.

If participant data is ever committed by mistake, **don't just delete it in a new commit** (it
stays in the history). Tell the project lead straight away.

## Where research data does go

`[per Todd / research protocol]`
