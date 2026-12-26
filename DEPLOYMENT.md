# Deployment

The game is on Firebase Hosting, as the site `piyushbodaa-gta-nanded` in the Google project
`piyushbodaa-sites-26`. Its production domain is `gta.nanded.fun`.

- Build: `npm ci` followed by `npm run build`
- Published directory: `dist`
- Headers: `firebase.json`

## Domain

The Hostinger nameservers and the apex website of `nanded.fun` stay as they are. The game needs
this record in that zone:

| Type | Name | Value |
| --- | --- | --- |
| CNAME | `gta` | `piyushbodaa-gta-nanded.web.app.` |

## Release

Every merge or push to `master` is tested, built and deployed to `https://gta.nanded.fun` by
`.github/workflows/deploy.yml`, which then checks that the domain shows the new page. It signs in
to Google for each run, so there is no key to keep.

Pull requests get no preview address. Merge only after the checks in CONTRIBUTING.md pass and the
branch has been played with `npm run build && npm run preview`. To deploy again without a new
commit, run the "Deploy site" workflow by hand from the Actions tab. To go back, choose an earlier
release in the Firebase console, then revert the commit so that the next deploy keeps it that way.

After a deployment, perform a gameplay check on `https://gta.nanded.fun`.

## Release log

- **2.0 — the rewrite (October 2026).** A new engine from first principles:
  generated city on the real street map, vehicle physics, traffic and
  pedestrians, police and wanted levels, an eight-mission story, side jobs,
  procedural audio and radio, touch and gamepad controls. The service worker
  now fetches pages and data network-first, so a release reaches returning
  players on their next visit.
- Releases before 2.0 (the first edition: comic entrance, on-foot adventures,
  landmark passport) are recorded in this file's git history.

After each production deploy, open https://gta.nanded.fun in a fresh window,
start a New Story and drive the first mission, and check the console is clean.
