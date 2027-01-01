---
name: endgame-steam-release
description: Update the Steam version of The Endgame (the-endgame-is-me and the-endgame-is-3d, desktop builds and the Remastered DLC) from main. Use when Tim asks to update, ship, push or upload the Steam version or Steam build, asks why Steam is behind the website, or wants a look or change added to or held back from Steam.
---

# Updating The Endgame on Steam

The website and Steam ship separately: a website deploy never reaches Steam. A Steam release is four depots in one
build, made by CI from `main` and uploaded through Steamworks in the browser.

| Depot | What | Zip |
| --- | --- | --- |
| 5629951 | Windows | `endgame-windows` |
| 5629952 | macOS | `endgame-mac` |
| 5629953 | Linux | `endgame-linux` |
| 5866470 | Remastered DLC: artwork only, same for every system | `endgame-dlc3d` |

All the code is in the three launchers. They hide **every** paid look if one art pack is missing, and new code can need
new art, so launchers and DLC art go up together.

**"Release it" from Tim approves the whole release**, setting the build live included: don't stop to ask again. If Tim only
asked for an upload or an update, upload, commit on no branch, verify, then ask. Either way, verify first and never release
a build that fails its checks. This repository is public: keep
account names, hosts and passwords out of this skill. Claude's saved memory (`endgame-steam-desktop`) has those, and the
folders that make up the live build.

## 1. See what is live

- Open `https://partner.steamgames.com/apps/builds/5629950` in Tim's Chrome. Read the build on `default` and every newer
  one. Codex ships here too, from its own folder, so never assume the last build was Claude's.
- Work out which local packages add up to the live build: one full set plus any merge zips laid over it. Memory names
  them. If unsure, compare with the live manifests (step 6 works on any build).
- Fetch, then check that `main` contains everything the live build has.

## 2. Decide what goes in

A build from `main` carries everything since the last release, not only what was just asked for. List it for Tim.

Looks the store does not sell yet are held back by `HELD` in `the-endgame-is-me-desktop/stage.mjs`. Brasswick is there
because the store page promises seven paid looks. Releasing one means: take it out of `HELD`, add its pack in both places
in `app/main.cjs` and in the workflow's pack check, and get Tim's yes to changing the store text.

## 3. Test the staged app

    cd the-endgame-is-me-desktop && npm ci && node node_modules/electron/install.js && node stage.mjs
    node <skill>/scripts/smoke.mjs <checkout> <shots> paid storybook,moonrise,sugar,ashen
    node <skill>/scripts/smoke.mjs <checkout> <shots> paid storm,choir,dust,real
    node <skill>/scripts/smoke.mjs <checkout> <shots> free

Run the three at once and look at the pictures. It uses a throwaway save folder; never start the app without
`--user-data-dir`, because it would open Tim's own saves. `paid` must list every look on sale, `free` must lock all but
Storybook and Classic.

## 4. Build

Pushing a change to either game or the desktop folder to `main` starts the "Endgame desktop builds" workflow (about three
minutes). Windows is signed only on `main` and `endgame-desktop`. Check the run's commit, then download each artifact into
`Downloads/endgame-steam-<date>-<commit>/`:

    gh run download <run> -R TimIam/vibecodedslopware -n endgame-windows -D <dir>/endgame-windows    (and mac, linux, dlc3d)

## 5. Make the small update zips

Usually only the game archive and some art changed, so the update is about 7 MB a system instead of 130 to 230 MB, and
Claude can upload it without Tim.

    python <skill>/scripts/package.py --ci <dir> --live <oldest> --live <newer> ...
    bash <skill>/scripts/sign-mac.sh <user@mac> <dir>/merge/mac-sign <dir>/merge/endgame-mac-merge.zip
    python <skill>/scripts/package.py --ci <dir> --live ... --mac-zip <dir>/merge/endgame-mac-merge.zip

- For a release that went up as merge zips, give its `merge` folder to `--live`, not the folder above it: the full zips
  there hold differently signed files from the ones on Steam.
- It stops if Electron changed or files were dropped. Then the full zips have to go up as **Standard**, and Tim picks
  them in the browser.
- Before uploading, unpack the full live Windows zip, lay the update over it and start the `.exe` with
  `--user-data-dir=<temp>` and `--remote-debugging-port`; `http://127.0.0.1:<port>/json` should show the 3D page. Stop it
  by its own process id. Unsigned programs are blocked on Tim's PC.

## 6. Upload, commit, verify

On `https://partner.steamgames.com/apps/depotuploads/5629950`, in one tab, without leaving it until the commit is done:

1. Set all four dropdowns to **Merge With Baseline** (the baseline is the live build). Standard would delete every file
   the small zip lacks.
2. Put each zip in its own file box with `file_upload`. It only reads the session's folders, so copy the zips to
   `the-endgame-is-me-desktop/steam/work/` (git-ignored) first and delete the copies afterwards.
3. A call takes at most 10 MB. For a bigger zip, add a spare `<input type=file>` to the page, upload the parts into it one
   call at a time, keep each `arrayBuffer()`, join them into one `File`, and give it to the real box through a
   `DataTransfer`. Two merges into one depot before a commit are untested, so send one joined zip.
4. Compare each box's SHA-256 with the local file. Print it in short pieces: the browser tool redacts long hex.
5. Press Upload one depot at a time and wait for "Building depot done". The page moves down as each finishes, so go from
   the bottom up or take a new screenshot.
6. Write notes that say what changed and the commit. Leave the branch on **None** and commit.
7. On the Builds page, put the new manifest ids in `scripts/verify.js` and run it. All four fingerprints must equal
   `<dir>/fingerprints.json`. This checks every stored file, and that the merge kept the rest.

The red "unpublished changes" bar that appears after uploading is about app settings. Do not press Publish for it.

## 7. Hand over and record

- Tell Tim the build number, what is in it, what was held back and what was not tested. If Tim already said to release it, go
  straight on; otherwise ask whether to set it live.
- To set it live: Builds page, branch `default`, **Preview Change**, check all four depots, confirm. Steam asks for an
  approval on Tim's phone, which only Tim can give: say so at once, then check back after it. Check that `default` shows the new number.
- Update the `endgame-steam-desktop` memory: build number, commit, live or not, and the exact `--live` folders for next
  time. A build that was uploaded but not set live is **not** the next baseline.
- itch.io and Epic are separate: they go out only when Tim names them. See see `the-endgame-is-me-desktop/README.md`.
