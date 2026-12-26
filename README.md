# Gym Log

A personal, offline workout tracker (installable web app). No build step, no accounts, no dependencies.

## Put it on your iPhone
1. Host these files on any HTTPS static host. With GitHub Pages: create a repository, upload all the
   files (not the zip itself), then Settings > Pages > Deploy from a branch > main / root.
2. Open the address in Safari, tap Share > Add to Home Screen.
3. Open it once from the new icon while online. After that it works offline.

Start logging only after installing: the Home Screen app can keep its data separately from Safari.

## Rules used
- Volume = weight x reps of ticked sets. Warm-ups are excluded, drop sets included, left and right are added.
- Enter dumbbell weight however you like (per dumbbell is usual); it is not doubled.
- Pull-ups: enter added weight only. Body weight is not counted. Plank is logged in seconds, with no volume.
- Estimated 1RM (Epley): weight x (1 + reps / 30), ignoring sets above 15 reps.
- Weeks start on Monday.

## Code
| File | Role |
|---|---|
| calc.js | Volume, 1RM, comparison, dates, CSV (pure functions) |
| store.js | Saving, validation, backup format |
| exercises.js | Exercise library |
| home / workout / progress / calendar / settings .js | One file per screen |
| timer.js, charts.js, ui.js, app.js | Rest timer, charts, helpers, navigation |
| sw.js | Offline cache. Change VERSION after editing any file |
