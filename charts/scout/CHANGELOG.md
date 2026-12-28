# scout chart

## 0.23.0

- Run web app 0.16.0 by default.

## 0.22.0

- Run web app 0.15.0 by default.

## 0.21.3

- The comment on `auth.sessionSecretRef` now says that changing the value of `AUTH_SECRET` also makes saved Discord channels unreadable, so an Admin edits each one and replaces its URL.

## 0.21.2

- The comment on `auth.sessionSecretRef` now says that changing the value of `AUTH_SECRET` also makes saved webhooks and their signing secrets unreadable, so an Admin edits each webhook and replaces both.

## 0.21.1

- The comment on `auth.sessionSecretRef` now says that after changing the value of `AUTH_SECRET`, an Admin edits each Slack channel and replaces its webhook, rather than removing it and adding it again.

## 0.21.0

- Run web app 0.14.0 by default.

## 0.20.1

- The comment on `auth.sessionSecretRef` now says that changing the value of `AUTH_SECRET` makes saved Slack channels unreadable, so an Admin has to remove each channel and add it again.

## 0.20.0

- The worker now gets `AUTH_URL`, from `auth.url`, and the `AUTH_SECRET` key of the Secret in `auth.sessionSecretRef`. It uses them to send Slack messages, which a later web app version adds. No other key in that Secret reaches the worker.

## 0.19.0

- New `telemetry.enabled`, on by default: once a day, starting a day after the upgraded worker first runs, the worker sends Scout an anonymous usage ping with counts such as how many repos and scans the dashboard stores. [The telemetry page](https://scoutui.dev/docs/reference/telemetry) lists every field. Set `telemetry.enabled: false` to turn it off. It takes effect from web app 0.14.0.

## 0.18.1

- Run web app 0.13.1 by default.

## 0.18.0

- Run web app 0.13.0 by default.

## 0.17.0

- Run web app 0.12.0 by default.

## 0.16.0

- New `auth.editorGroup`: members of this group in your sign-in provider are Editors, checked at each browser sign-in. It takes effect from web app 0.12.0.
- New `auth.rolesFromGroupsOnly`: takes roles only from `auth.adminGroup`, `auth.editorGroup` and `auth.admins`, so they can't be changed on the People page, and anyone in neither group is a Viewer. It needs `auth.adminGroup` or `auth.editorGroup`, and takes effect from web app 0.12.0.

## 0.15.0

- Run web app 0.11.0 by default.

## 0.14.0

- Run web app 0.10.0 by default.

## 0.13.1

- Run web app 0.9.1 by default.

## 0.13.0

- Run web app 0.9.0 by default.

## 0.12.0

- New: `auth.guestView`, which lets anyone view the dashboard without signing in, read-only. Every repo on the dashboard becomes public, so it's off by default. People can still sign in at `/login`. It takes effect from web app 0.9.0.

## 0.11.0

- Run web app 0.8.0 by default.

## 0.10.0

- Run web app 0.7.0 by default.

## 0.9.0

- New: `auth.oidc.extraScopes`, scopes for the dashboard to ask your sign-in provider for on top of `openid`, `profile` and `email`. Set it to `[groups]` when your provider sends groups only when asked, as Okta does, so `auth.adminGroup` works. It takes effect from web app 0.7.0.

## 0.8.0

- Run web app 0.6.0 by default.

## 0.7.0

- Run web app 0.5.0 by default.

## 0.6.0

- Run web app 0.4.0 by default.

## 0.5.0

- Run web app 0.3.0 by default.

## 0.4.0

- Removed: `auth.requiredGroup`. Take it out of your values before upgrading, or the upgrade fails. To limit who signs in, assign people to the dashboard's application in your sign-in provider, or set `auth.oidc.allowedDomains`.

## 0.3.0

- New: `auth.admins` (emails of people who are always Admins) and `auth.adminGroup` (a sign-in provider group whose members are Admins). Set at least one before upgrading, or the install fails with a message saying so. An email counts only when your provider marks it verified. Named admins become Admins at their next browser sign-in, so have them sign out and in again after upgrading.

## 0.2.0

- Run web app 0.2.0 by default.

## 0.1.5

- First public release. The chart runs the dashboard image `ghcr.io/scoutui/scout-web-app` and is published at `oci://ghcr.io/scoutui/charts/scout`. [Deploy the dashboard](https://scoutui.dev/docs/guides/deploy-the-dashboard) walks through installing it.
