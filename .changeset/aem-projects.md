---
"@scoutui/cli": minor
"@scoutui/scan-format": minor
"@scoutui/web-shared": minor
"@scoutui/web-app": minor
---

Scout reads AEM projects from git. Each component folder under `jcr_root/apps` is a component, with its dialog's fields as declared props; each node in exported content that names it by `sling:resourceType` is a use, with the node's properties as prop values; `data-sly-resource` includes in HTL count too. Include `**/jcr_root/**/.content.xml` and `**/jcr_root/**/*.{xml,html}`.

Most AEM components are proxies of Core Components. Each says what it's based on ("Based on Core Teaser v2"), and a Core Component's page counts its uses through every component based on it, without counting a page's use twice. Point `aem.coreComponents` in scout.config.json at a Core Components checkout to list the props a proxy inherits and to name Core Components by their titles. The scan file's new `basedOn` field is optional, so the scan format doesn't change.
