# Vinyl Shelf

A shelf of records in the browser. Pick one up, read the tracklist on the back,
and put it on the turntable.

**Live site:** https://endorias.github.io/vinyl-shelf/

## What it does

- Records lean on wooden ledges; click one to pick it up and turn it over.
- A turntable with a tonearm you can move, sides you can flip, and a record you
  can scratch.
- Spotify previews for everyone, and full songs with a Spotify Premium login.
- Profiles that save your shelf, volume and vinyl design.
- Add albums by searching, and share a view-only link to your shelf.

## What's where

| Path | What's in it |
| --- | --- |
| `index.html` | The page |
| `css/style.css` | All the styling |
| `fonts/` | Fraunces and DM Sans |
| `supabase/` | The database scripts, for profiles and sharing |
| `server.js`, `package.json` | A small server for running it on your own computer |

The code is plain JavaScript in `js/`, with no build step:

| File | What it does |
| --- | --- |
| `records.js` | The records every shelf starts with |
| `config.js` | Your Supabase address and publishable key |
| `collection.js` | Which records are on your shelf |
| `app.js` | The shelf, and picking records up |
| `search.js` | Adding albums |
| `player.js` | What's on the turntable and the sound coming from it |
| `deck.js` | What the turntable looks like, and the arm, scratching and buttons |
| `scratch.js`, `scratch-worklet.js` | The sound of scratching |
| `vinyl.js` | The Settings window and the vinyl designer |
| `account.js` | Spotify login and full songs |
| `profile.js` | Sign-in and saved profiles |
| `share.js` | View-only links |

The scripts share one global scope and load in the order listed at the bottom of
`index.html`.

## Run it on your computer

With [Node.js](https://nodejs.org) 18 or newer:

```sh
npm start
```

Then open http://127.0.0.1:8765/. There is nothing to install.

## Set up your own copy

**Profiles and sharing** (optional) use [Supabase](https://supabase.com):

1. Create a project.
2. In its SQL Editor, run `supabase/setup.sql`, then `supabase/sharing.sql`.
3. Put the project's address and publishable key in `js/config.js`. Never put the
   secret or `service_role` key there.

**Full songs** need Spotify Premium and your own app in the
[Spotify developer dashboard](https://developer.spotify.com/dashboard). The
"Log in with Spotify" window walks you through it.

## Publishing changes

GitHub Pages serves the `main` branch as it is. When you change a script or the
stylesheet, raise the `?v=` number on all of them in `index.html`, so browsers
don't keep using an old copy.

## Fonts

Fraunces and DM Sans are copyright their project authors and used under the
[SIL Open Font License 1.1](https://openfontlicense.org).
