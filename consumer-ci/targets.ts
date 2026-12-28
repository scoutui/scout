import type { Target } from "./types.js";

const INSTALL = "yarn install --immutable --mode=skip-build";

export const TARGETS: Target[] = [
  {
    name: "pie-aperture",
    repo: "justeattakeaway/pie-aperture",
    // pie-aperture ships a Berry lockfile but declares no `packageManager`, so a
    // bare `yarn` resolves to 1.22.x. Yarn 1 ignores the Berry-only flags (build
    // scripts run, the lockfile is rewritten as v1) and drops `nuxt-app`, whose
    // package.json has no `version`. Pin the version the repo's mise.toml names.
    // `--mode=skip-build` also skips nuxt-app's `postinstall: nuxt prepare`, so
    // run it explicitly: without `.nuxt/components.d.ts` the scan can't see
    // auto-imports.
    install: "corepack yarn@3.8.1 install --immutable --mode=skip-build && corepack yarn@3.8.1 workspace nuxt-app run postinstall",
    scans: [
      { cwd: "nextjs-app-v14", repoId: "pie-aperture/nextjs-app-v14", include: ["src/**/*.{ts,tsx,js,jsx}"], tokenSecret: "SCOUTUI_TOKEN_PIE_APERTURE_NEXTJS_APP_V14" },
      { cwd: "nextjs-app-v15", repoId: "pie-aperture/nextjs-app-v15", include: ["src/**/*.{ts,tsx,js,jsx}"], tokenSecret: "SCOUTUI_TOKEN_PIE_APERTURE_NEXTJS_APP_V15" },
      { cwd: "nuxt-app", repoId: "pie-aperture/nuxt-app", include: ["**/*.{ts,js,vue}"], tokenSecret: "SCOUTUI_TOKEN_PIE_APERTURE_NUXT_APP" },
    ],
  },
  {
    name: "cal.diy",
    repo: "calcom/cal.diy",
    install: INSTALL,
    scans: [
      { cwd: "apps/web", repoId: "cal.diy/web", include: ["**/*.{ts,tsx,js,jsx}"], tokenSecret: "SCOUTUI_TOKEN_CAL_DIY_WEB" },
    ],
  },
  {
    name: "elk",
    repo: "elk-zone/elk",
    // Scriptless install, then `nuxt prepare` to generate
    // .nuxt/components.d.ts, which the scan reads for auto-imports.
    install: "pnpm install --frozen-lockfile --ignore-scripts && pnpm exec nuxt prepare",
    scans: [
      {
        cwd: ".",
        repoId: "elk-zone/elk",
        include: ["app/**/*.{ts,js,vue}"],
        tokenSecret: "SCOUTUI_TOKEN_ELK_ZONE_ELK",
      },
    ],
  },
  {
    // The design-system surface (`packages/@core`, `packages/effects`) is a
    // pnpm workspace sibling, not a published package, so this target covers
    // workspace-sibling resolution. Five apps each wire it to a different
    // external Vue UI kit, over the external headless `reka-ui` primitives.
    name: "vue-vben-admin",
    repo: "vbenjs/vue-vben-admin",
    // Explicit imports throughout, so no codegen: a scriptless install is enough.
    install: "pnpm install --frozen-lockfile --ignore-scripts",
    scans: [
      {
        cwd: ".",
        repoId: "vue-vben-admin",
        // apps/backend-mock has no .ts/.tsx/.vue under src/, so the glob skips it.
        include: ["apps/**/src/**/*.{ts,tsx,vue}", "packages/**/src/**/*.{ts,tsx,vue}"],
        tokenSecret: "SCOUTUI_TOKEN_VUE_VBEN_ADMIN",
      },
    ],
  },
  {
    // `moduleResolution: NodeNext`: relative imports spell the emitted `.js`
    // extension while the source on disk is `.ts`/`.tsx`. No other target
    // writes imports this way.
    name: "payload",
    repo: "payloadcms/payload",
    // `--ignore-scripts` skips the root `prepare` build; the scan needs no codegen.
    install: "pnpm install --frozen-lockfile --ignore-scripts",
    scans: [
      {
        cwd: ".",
        repoId: "payloadcms/payload",
        // Leaves out `test/` and `templates/` (e2e fixture apps and starter
        // templates), so counts reflect the admin UI.
        include: ["packages/ui/src/**/*.{ts,tsx}", "packages/richtext-lexical/src/**/*.{ts,tsx}"],
        tokenSecret: "SCOUTUI_TOKEN_PAYLOADCMS_PAYLOAD",
      },
    ],
  },
  {
    // Angular 22 + Angular Material admin template (Yarn classic, no `packageManager`
    // field; `engines.yarn` pins `>=1.22.0 <2`). No codegen: the Angular parser
    // resolves `@angular/compiler` from the scanned repo itself, and the library
    // index reads the installed packages' typings, so a full scriptless install is
    // enough. `--ignore-scripts` also skips the `prepare: "is-ci || husky"`
    // lifecycle script.
    name: "ng-matero",
    repo: "ng-matero/ng-matero",
    install: "corepack yarn@1.22.22 install --frozen-lockfile --ignore-scripts",
    scans: [
      {
        cwd: ".",
        repoId: "ng-matero/ng-matero",
        include: ["src/**/*.{ts,html}"],
        // Resolves the `@core`/`@shared`/`@theme`/`@env` paths aliases the app imports through.
        tsconfigPath: "tsconfig.json",
        tokenSecret: "SCOUTUI_TOKEN_NG_MATERO",
      },
    ],
  },
  {
    // An Nx workspace that builds its own Angular design system (`libs/brain`,
    // `libs/helm`), mostly directives, and uses it in its docs app.
    name: "spartan",
    repo: "goetzrobin/spartan",
    install: "corepack pnpm install --frozen-lockfile --ignore-scripts",
    scans: [
      {
        cwd: ".",
        repoId: "goetzrobin/spartan",
        include: ["apps/app/src/**/*.{ts,html}", "libs/brain/**/*.{ts,html}", "libs/helm/**/*.{ts,html}"],
        // Resolves the `@spartan-ng/*` paths the app and libraries import each other through.
        tsconfigPath: "tsconfig.base.json",
        tokenSecret: "SCOUTUI_TOKEN_SPARTAN",
      },
    ],
  },
  {
    // An NG-ZORRO admin app mixing NgModule and standalone components.
    name: "ng-alain",
    repo: "ng-alain/ng-alain",
    // No lockfile is committed, so the install can't be frozen.
    install: "corepack pnpm install --ignore-scripts",
    scans: [
      {
        cwd: ".",
        repoId: "ng-alain/ng-alain",
        include: ["src/**/*.{ts,html}"],
        tsconfigPath: "tsconfig.json",
        tokenSecret: "SCOUTUI_TOKEN_NG_ALAIN",
      },
    ],
  },
  {
    // A Vite admin app on antd, with shadcn components of its own over the
    // `radix-ui` package. antd's components get their declared props from its
    // typings.
    name: "slash-admin",
    repo: "dingyi214/slash-admin",
    // `--ignore-scripts` skips the `preinstall` lefthook setup; the scan needs no codegen.
    install: "corepack pnpm install --frozen-lockfile --ignore-scripts",
    scans: [
      {
        cwd: ".",
        repoId: "dingyi214/slash-admin",
        include: ["src/**/*.{ts,tsx}"],
        // Resolves the `@/*` paths alias the app imports through.
        tsconfigPath: "tsconfig.json",
        tokenSecret: "SCOUTUI_TOKEN_SLASH_ADMIN",
      },
    ],
  },
  {
    // An Ionic Angular app.
    name: "ionic-conference-app",
    repo: "ionic-team/ionic-conference-app",
    install: "npm ci --ignore-scripts",
    scans: [
      {
        cwd: ".",
        repoId: "ionic-team/ionic-conference-app",
        include: ["src/**/*.{ts,html}"],
        tokenSecret: "SCOUTUI_TOKEN_IONIC_CONFERENCE_APP",
      },
    ],
  },
  {
    // An AEM project (Adobe's WKND reference site): components and dialogs
    // under ui.apps, exported pages under ui.content, read from FileVault XML
    // and HTL. Its components are proxies of Core Components, whose dialogs
    // and titles the scan reads from a checkout at the version the pom names.
    name: "aem-guides-wknd",
    repo: "adobe/aem-guides-wknd",
    // No npm install: the scan reads XML and HTL. The Core Components checkout
    // goes beside the clone, outside the scan's include.
    install:
      "v=$(sed -n 's:.*<core.wcm.components.version>\\(.*\\)</core.wcm.components.version>.*:\\1:p' pom.xml) && " +
      "git clone --quiet --depth 1 --branch \"core.wcm.components.reactor-$v\" https://github.com/adobe/aem-core-wcm-components.git ../aem-core-wcm-components",
    scans: [
      {
        cwd: ".",
        repoId: "adobe/aem-guides-wknd",
        // .content.xml is named: the scan skips dot-files a pattern doesn't name.
        include: ["**/jcr_root/**/.content.xml", "**/jcr_root/**/*.{xml,html}"],
        aem: { coreComponents: "../aem-core-wcm-components" },
        tokenSecret: "SCOUTUI_TOKEN_ADOBE_AEM_GUIDES_WKND",
      },
    ],
  },
];
