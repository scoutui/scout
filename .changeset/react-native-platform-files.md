---
"@scoutui/cli": minor
---

React Native platform files now resolve the way your app builds them. Scout reads `compilerOptions.moduleSuffixes` from your tsconfig, so `./Button` finds `Button.ios.tsx`, then `Button.native.tsx`, then `Button.tsx`. For an app whose tsconfig doesn't set it, `moduleSuffixes` in `scout.config.json` does the same and wins over the tsconfig. Scan once per platform to see each platform's real usage.
