# Changelog

All notable changes to this project will be documented in this file. See [commit-and-tag-version](https://github.com/absolute-version/commit-and-tag-version) for commit guidelines.

## [1.2.0](https://github.com/bibulle/xmas-leds/compare/v1.1.0...v1.2.0) (2026-12-19)


### Nouveautés

* animations Neige et Feu de cheminée dans le Studio ([6d55bba](https://github.com/bibulle/xmas-leds/commit/6d55bba468c7bafee434bdfcaff85c9baade92f7))
* animations Neige et Feu de cheminée dans le Studio ([1c3349e](https://github.com/bibulle/xmas-leds/commit/1c3349e0d9767048938fb73239b08289b71cbd30))

## [1.1.0](https://github.com/bibulle/xmas-leds/compare/v1.0.0...v1.1.0) (2026-12-15)


### Nouveautés

* le curseur de luminosité modifie la plage en cours du planning ([611d9de](https://github.com/bibulle/xmas-leds/commit/611d9dea78a3102073e5775d75b9d931fbf62714))
* le curseur de luminosité modifie la plage en cours du planning ([b538012](https://github.com/bibulle/xmas-leds/commit/b5380122ba6ff279a29ab79ea40e285bee3ed733))

### 0.0.1 (2025-12-11)

### Unreleased

- Upgrade Angular 17 → 21 and Nx 17 → 23, step by step with `nx migrate` (Angular migrations: `standalone: false`, `provideHttpClient`, control flow `@if`/`@for`, Material M2 theme functions).
- ESLint 9 with flat config (`eslint.config.mjs`), typescript-eslint 8, angular-eslint 21.
- Replace the unmaintained `@angular-material-components/color-picker` with the native `<input type="color">` in the animation editor.
- Frontend dev proxy: `/api` (the `/api/*` pattern only matched one path level with webpack-dev-server 5).
- Remove unused Cypress; add `jest-preset-angular` (frontend test target was broken).
- Node 22 for CI and Docker image, lint step in CI, Docker publish only on push to main.
- Security updates (#71): Angular 21.2.27 / CLI 21.2.31, NestJS 10 → 11 (Express 5), axios 1.22, ESLint 10, `overrides` for vulnerable transitive deps (ws, websocket-driver, undici, http-proxy-middleware). `npm audit`: 93 → 52 (0 critical, 1 high left, all dev tooling).
- Remove deprecated `@angular/animations` (unused since Material 20) and `@angular/platform-browser-dynamic`.
- Replace deprecated `standard-version` with `commit-and-tag-version` (same CLI, same `.versionrc.json`).
- Animation CSV upload: keep the MIME type check (NestJS 11 `FileTypeValidator` now reads magic numbers, which CSV doesn't have).
- Upgrade Angular 21 → 22, Nx 23 → 24, TypeScript 5.9 → 6 (#72): new `@angular/build:application` builder (esbuild + Vite dev server), Nx inferred targets, NestJS stays on 11. `npm audit`: 0 critical, 0 high.
- Standalone components, `bootstrapApplication` and `inject()` everywhere, all NgModules removed (#69). Remove unused `ngx-color-picker`, `webpack-dev-server`, `@eslint/eslintrc`.
- Simulator: `/strip/change` accepts POST like the ESP32 (was GET only, so `/api/leds/change` failed against the simulator).

### Features

* a lot of stuff ([dd64c5e](https://github.com/bibulle/xmas-leds/commit/dd64c5efa876eced94b47fe97c29cda514fecffc))
* a try to enlarge images ([b71398b](https://github.com/bibulle/xmas-leds/commit/b71398b4049466d159d5f1696af2aa64612999d0))
* add a leds simulator ([c0022d7](https://github.com/bibulle/xmas-leds/commit/c0022d7571f4c1d29ac740e937172471b9f74f4e))
* add a new animation image ([04b3ad6](https://github.com/bibulle/xmas-leds/commit/04b3ad6c15ffd41ec1b41745f5b567e6da2b8202))
* add admin page for data backup and restore ([5619f55](https://github.com/bibulle/xmas-leds/commit/5619f558666cc70fbfc2ba277ec618aa35cc5cfd))
* add advanced LED position cleaning with iterative interpolation ([0d36d1b](https://github.com/bibulle/xmas-leds/commit/0d36d1b6c0a767f4382c2899e464729525953025))
* add advanced LED position cleaning with iterative interpolation ([71963e4](https://github.com/bibulle/xmas-leds/commit/71963e4494b629c0aaa8b709c1383bb1c9447487))
* add analyse ([b1cad5f](https://github.com/bibulle/xmas-leds/commit/b1cad5f679c225697c1a435883b0c4e3c6d88eb4))
* add api request interceptors ([d9ec211](https://github.com/bibulle/xmas-leds/commit/d9ec211218739fc2b3be421b284607daf888d5c7))
* add dockerfile ([c83664c](https://github.com/bibulle/xmas-leds/commit/c83664cdd3d3bc1ff53dd8d9a08a6187be9c59ed))
* add individual file upload functionality to admin page ([3a41644](https://github.com/bibulle/xmas-leds/commit/3a41644545b6fa05639715b9c6dcb80525cb7848))
* add options to animations ([4cf1055](https://github.com/bibulle/xmas-leds/commit/4cf10550855610d6f3379e1e95a3655f146afaad))
* add progress and websocket ([b160e5a](https://github.com/bibulle/xmas-leds/commit/b160e5a504c52f6c9ecdf419828b9d123cab8e31))
* add rename on tree ([4c980ee](https://github.com/bibulle/xmas-leds/commit/4c980ee32df7c06f6215e2487533241552ce5df8))
* add rotation to vertical ([79a60e2](https://github.com/bibulle/xmas-leds/commit/79a60e2b80dcd7d0bbfc5205a716b998eb89646e))
* add rules for claude ([be181d8](https://github.com/bibulle/xmas-leds/commit/be181d8743644c19db347430796220acc17e2c3e))
* add schema and PCB ([691fc65](https://github.com/bibulle/xmas-leds/commit/691fc65af909c540d4ef6b7a69d2b683b48ed198))
* add SessionStart hook to auto-load project rules ([5b86aab](https://github.com/bibulle/xmas-leds/commit/5b86aaba82a9b2c906939cb6c942fdef32a1e107))
* add some content to the led simulator ([42c4f89](https://github.com/bibulle/xmas-leds/commit/42c4f89e69c7b9e1c9f21407c7d88648eaa14e3d))
* add some images ([6a75708](https://github.com/bibulle/xmas-leds/commit/6a75708742da2f8d9a67fb0428e2d7f1bc897fab))
* add sparkle anim ([149c170](https://github.com/bibulle/xmas-leds/commit/149c1705d15b67c8cc7191e948d08ead33347966))
* add tailwind, header, ... ([d5b972c](https://github.com/bibulle/xmas-leds/commit/d5b972cd129b6381923062f8fd1867fda4f574b7))
* add upload and others ([9f37926](https://github.com/bibulle/xmas-leds/commit/9f37926550c81aff59ee9a5ea941d856e1e8ce1f))
* add version management with standard-version ([687ba4b](https://github.com/bibulle/xmas-leds/commit/687ba4be6be95ca17622e97e0920fdeae1f375ee))
* ajout des imagres animations ([a29b2bb](https://github.com/bibulle/xmas-leds/commit/a29b2bb85b5f2a942660e0e7774e59871fe3ecee))
* change animation files to binary ([1d4115b](https://github.com/bibulle/xmas-leds/commit/1d4115bd779deaeb7955aff57e97253afd9dcbe5))
* change buttons to icones ([10b4305](https://github.com/bibulle/xmas-leds/commit/10b430576a993cc2fd29c0079e6739491af48cf2))
* enlarge image before animation calculation to have it smother ([81be4ec](https://github.com/bibulle/xmas-leds/commit/81be4ec0915dfc33d5ea87f5646b57b50faf930b))
* move binarization to backend ([4ee5ac0](https://github.com/bibulle/xmas-leds/commit/4ee5ac0679b5993c879e5b7ad2759682193c2eb3))
* relaod anims if status change ([0963960](https://github.com/bibulle/xmas-leds/commit/0963960a83d5a4a33b5d6b9b4749be38a86ca1f4))
* remove smooth start and end ([0693edf](https://github.com/bibulle/xmas-leds/commit/0693edf746b7a9c79eed37434b1e5ae227d8ec2c))
* upgrade to the new led strip ([c065288](https://github.com/bibulle/xmas-leds/commit/c0652883bd13b433af3ffc94560cb65db8a8c307))


### Bug Fixes

* ad save of image animations ([e308981](https://github.com/bibulle/xmas-leds/commit/e308981ac77384302e8170d9aebb00dba4f61f86))
* add boolean to stop animations only once ([c0de394](https://github.com/bibulle/xmas-leds/commit/c0de3944adc95b38005b8d2beb42e920ecd2e115))
* add comments ([f4201fd](https://github.com/bibulle/xmas-leds/commit/f4201fd22d54f0839a9f7edf8bbb9be5e52b8c7c))
* better random ([41c2c71](https://github.com/bibulle/xmas-leds/commit/41c2c71c9194f6c6f0196d6b5b1f1a1cd10c2033))
* Change the calcul of max and min of the points ([e497b41](https://github.com/bibulle/xmas-leds/commit/e497b4144d74d6f5ea7c283397ed7cd36c78e4ee))
* clear leds on program upload ([01e9b08](https://github.com/bibulle/xmas-leds/commit/01e9b08bb45dd2298acbfe9b2e6eb7ec35042f7f))
* clear leds on stoping anim ([1b5b69b](https://github.com/bibulle/xmas-leds/commit/1b5b69b0e7702fcbf9513dbeb2abdffd16e51a85))
* close file on animation stop ([176a798](https://github.com/bibulle/xmas-leds/commit/176a798be2e2cca19f189872a9e145f2c450fa63))
* create need directory ([690c6a4](https://github.com/bibulle/xmas-leds/commit/690c6a4207cb2d6c9e22bf9792ffc7f2de89d545))
* implement adaptive LED detection algorithm ([0033556](https://github.com/bibulle/xmas-leds/commit/00335562110d3125c9934a16a372fda2d1aeccc9))
* implement adaptive LED detection algorithm ([f625027](https://github.com/bibulle/xmas-leds/commit/f625027bfebe54c3a105a5d417ed78d60463c57f))
* move max led count to 400 ([aa86d8c](https://github.com/bibulle/xmas-leds/commit/aa86d8cb66f381b8fae08330c478efb57e7af111))
* remove some logs ([945a067](https://github.com/bibulle/xmas-leds/commit/945a0679c028c52b52763f903bff48728a95eb34))
* remove the composite: true ([78c4622](https://github.com/bibulle/xmas-leds/commit/78c4622526dd6da94f1c6b642c66d50b0d5491f9))
* save only led change and correct binary upload ([eb66660](https://github.com/bibulle/xmas-leds/commit/eb66660f695d059ca9c14f02441e258abbe5c795))
* simplify Dockerfile to avoid cross-compilation issues ([e8a7849](https://github.com/bibulle/xmas-leds/commit/e8a7849b21a9c9152934220a5250be7213134716))
* switch to new led strip ([830e553](https://github.com/bibulle/xmas-leds/commit/830e5539637069e21f63e511cc6cb2f2f237d1ea))
