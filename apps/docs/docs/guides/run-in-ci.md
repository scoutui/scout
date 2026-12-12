---
description: "Run a Scout scan from a GitHub Actions job to upload each scan, using a CI upload token instead of a personal sign-in."
sidebar_label: "Run in CI"
---

# Run a scan and upload in CI

Scan a repo on every push to `main` and upload the result to your dashboard, with no one signing in. The example uses GitHub Actions. The same environment variables work in any CI system.

Before you start:

- The repo has the CLI as a dev dependency and a committed `scout.config.json`. See [Install the CLI](/docs/guides/install) and [Configure a scan](/docs/guides/configure-a-scan).
- The repo is already on the dashboard, because someone uploaded its first scan while signed in. See [Authenticate the CLI for uploads](/docs/guides/authenticate-uploads).
- You're an Editor or Admin on the dashboard.

## 1. Create the repo's CI upload token

On the dashboard, open the repo's page and press **Settings**, then **Create token**. Press **Copy**, and in the repo's GitHub settings add the token as an Actions secret named `SCOUTUI_TOKEN`. Then press **Done**.

The dashboard shows the token only once. If you lose it, or the repo already has one, press **Regenerate** for a new one.

## 2. Add the workflow

The job checks out the repo with its full history, installs the repo's dependencies, then scans and uploads, in that order:

```yaml title=".github/workflows/scout.yml"
name: scout

on:
  push:
    branches: [main]

jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - run: git remote set-head origin --auto
      - uses: actions/setup-node@v4
        with:
          node-version: 24
      - run: npm ci
      - run: npx scout scan
        env:
          SCOUTUI_HOST: https://scout.example.com
          SCOUTUI_TOKEN: ${{ secrets.SCOUTUI_TOKEN }}
```

Replace `npm ci` with your package manager's install command, and the host with your dashboard's address.

- **`npm ci`**: install before you scan. Without the repo's dependencies, the scan can't find the components those packages provide, and `scan` refuses the scan. In a Nuxt app, add `- run: npx nuxt prepare` after the install.
- **`SCOUTUI_TOKEN`**: the CLI sends this token with the upload instead of a personal sign-in.
- **`SCOUTUI_HOST`**: the dashboard to upload to, as an `https://` address. Only a `--host` flag wins over it, and it wins over a `host` field in the repo's config. Always set it in a job that scans repos you don't control: otherwise a repo's config could name another host, and the job would send it the token.
- **`branches: [main]`**: runs the job only on the branch the dashboard tracks. `scan` refuses a commit that isn't on that branch, so a run on any other branch would fail at the scan step. See [Which scan a page shows](/docs/explanation/cli-and-dashboard#which-scan-a-page-shows).
- **`fetch-depth: 0`**: fetches full git history, which `scan` needs. See [Fetch full history](#fetch-full-history).
- **`git remote set-head origin --auto`**: records the remote's default branch in the clone, which `scan` needs to find the branch the dashboard tracks. It uses the credentials the checkout step saved, so don't set `persist-credentials: false` on the checkout step. Leave this step out if the config sets `branch`.

## 3. Check the run

Push to `main` and open the job's log. It ends with the uploaded scan and your repo's page:

```text
Waiting for the dashboard to process the scan…
Uploaded the scan of a1c9e04: https://scout.example.com/repos/storefront
```

If the dashboard already has a scan of this commit, for example because the job ran again, the job skips the scan, prints `Commit a1c9e04 is already on the dashboard: <url>. Run scout scan --rescan to scan it again.` and still passes. Any other ending fails the job: see [Fix a failed upload](#fix-a-failed-upload), or [Troubleshoot a scan](/docs/guides/troubleshoot-a-scan) for errors before the upload.

## Fix a failed upload

Match the error in the job log. To see the detail behind it, such as the dashboard's reply, add `--debug` to the scan command and run the job again.

| Error starts with | Cause | Fix |
| --- | --- | --- |
| `Error: Couldn't upload the scan: this checkout doesn't have the full history.` | The checkout step fetched only the latest commit. | Set `fetch-depth: 0` on the checkout step. See [Fetch full history](#fetch-full-history). |
| `Error: Couldn't upload the scan: couldn't tell which branch the dashboard tracks.` | The clone doesn't record the remote's default branch. | Keep the `git remote set-head origin --auto` step, or set `branch` in the config. |
| `Error: Couldn't upload the scan: commit <commit> isn't on <branch>.` or `you're on <branch>` | The job ran on a commit that isn't on the tracked branch, such as a pull request. | Run the upload job only on pushes to that branch, as the workflow in step 2 does. |
| `Error: Couldn't upload the scan: you have uncommitted changes.` | A step before the scan changed a tracked file, often an install rewriting the lockfile. | Use your package manager's frozen install, such as `npm ci` or `yarn install --immutable`. Add `--debug` to list the files. |
| `Error: Couldn't upload the scan: <package> is listed in <package.json> but isn't installed.` | The job didn't install all of the repo's dependencies before the scan. | Run the install step before the scan step. |
| `Error: Couldn't upload the scan: this Nuxt app hasn't been prepared.` | The Nuxt app's `.nuxt/` folder wasn't generated. | Add `npx nuxt prepare` after the install step. |
| `Error: Couldn't upload the scan: no uses were found.` | The scan found nothing in the files it read. | See [Check that the scan reads your files](/docs/guides/configure-a-scan#check-that-the-scan-reads-your-files). |
| `Error: Couldn't upload the scan: <host> didn't answer like a Scout dashboard.` | The address isn't the dashboard's, or it has a typo. | Check `SCOUTUI_HOST`, or `host` in the config. |
| `Error: Couldn't upload the scan: the dashboard rejected SCOUTUI_TOKEN. Get a new token from the repo's Settings page on the dashboard.` | The secret holds another repo's token or something else, someone regenerated or revoked the token, or someone deleted the repo from the dashboard. | Press **Regenerate** on the repo's Settings page, or **Create token** if it has none, and update the secret. If the repo is no longer on the dashboard, first upload a scan of it while signed in. |
| `Error: Not signed in to <host>.` | `SCOUTUI_TOKEN` was empty. | Check the secret's name, and that the job can read it. |
| `Error: Couldn't upload the scan: no dashboard address is set.` | The job sets no host. | Set `SCOUTUI_HOST`, or add `host` to the config. |
| `Error: <host> doesn't use https://` | `SCOUTUI_HOST` starts with `http://`. | Use the dashboard's `https://` address. |
| `Error: Couldn't reach <host>.` | The job couldn't reach the host. | Check the host address, and that the dashboard is running. |
| `Error: Couldn't upload the scan: it's larger than the dashboard accepts.` | The scan is bigger than the dashboard's upload limit. | Ask whoever runs the dashboard to raise the limit. |
| `Error: Couldn't upload the scan: the dashboard is busy.` | The dashboard is receiving too many uploads at once. | Run the job again in a few minutes. |
| `Error: Couldn't upload the scan: the dashboard returned an error.` | The dashboard failed while receiving the scan. | Run the job again. If it keeps failing, ask whoever runs the dashboard to check its logs. |
| `Error: The dashboard is still processing the scan after 5 minutes.` | The dashboard didn't finish processing the upload in time. | Ask whoever runs the dashboard to check that its worker is running. The scan can still appear later. |
| `Error: Lost contact with the dashboard while it processed the scan.` | The connection dropped after the dashboard received the scan. | Check the repo's page in a few minutes. If the scan isn't there, run the job again. |
| `Error: Couldn't upload the scan: <repoId> on the dashboard comes from <address>.` | Another repository already uploads under this `repoId`. | See [A repository from another remote](/docs/guides/troubleshoot-a-scan#repository-from-another-remote). |
| Any other `Error: Couldn't upload the scan:` line | The CLI or the dashboard refused the scan. The line says why. | Fix what the line names, then run the job again. |

For every environment variable and exit code, see the [CLI reference](/docs/reference/cli#environment-variables).

## Fetch full history {#fetch-full-history}

Keep `fetch-depth: 0` on the checkout step, as in the workflow in step 2. Without it, `actions/checkout` fetches only the latest commit, and `scan` refuses the shallow clone: `Error: Couldn't upload the scan: this checkout doesn't have the full history. Run git fetch --unshallow and try again.` A partial depth such as `fetch-depth: 50` is still a shallow clone, refused the same way.
