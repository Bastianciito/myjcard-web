# Changelog

## [0.2.0](https://github.com/Bastianciito/myjcard-web/compare/v0.1.0...v0.2.0) (2026-12-28)


### Features

* **api:** add one typed client that traces and hides responses (WP-010) ([10bb12f](https://github.com/Bastianciito/myjcard-web/commit/10bb12f6e5aa5f6877c7344576b997d8fed7b922))
* **api:** generate the api types and fail when they are stale (WP-010) ([d26d9ac](https://github.com/Bastianciito/myjcard-web/commit/d26d9ac6772e2f8e1eba2ba63fc33fc60d2e401b))
* **api:** let a request omit a field with a default (WP-008) ([930b08f](https://github.com/Bastianciito/myjcard-web/commit/930b08ff27f340105195a8c1468ab59e34796fb4))
* **api:** let a request omit a field with a default (WP-008) ([299c8f0](https://github.com/Bastianciito/myjcard-web/commit/299c8f03da6e035235f0e9f5eb5c21d5cdadf3ef))
* **api:** take the contract of decks and presets from myjcard-api 631401c (WP-110) ([df79c0d](https://github.com/Bastianciito/myjcard-web/commit/df79c0ddb1224b23f5430821eb6357fc1b017af8))
* **api:** take the contract of the login from myjcard-api a50a4ba (WP-008) ([ab841d6](https://github.com/Bastianciito/myjcard-web/commit/ab841d6c91b6d72d3e3c77d7041d5b5df9cba937))
* **api:** typed api client and generated types (WP-010) ([b5bf688](https://github.com/Bastianciito/myjcard-web/commit/b5bf6889b47f31b165673a218ecb4f652308b70c))
* **auth:** add the login page (WP-008 part D) ([54e5b7d](https://github.com/Bastianciito/myjcard-web/commit/54e5b7d01a5915db69c9772b318a23966cde3c86))
* **auth:** add the login page, the home page and the way out (WP-008) ([00f31f5](https://github.com/Bastianciito/myjcard-web/commit/00f31f59eacfbc143d17ea107e5c1b98dcbcda55))
* **auth:** renew the csrf token once and leave an expired session (WP-008) ([98125b3](https://github.com/Bastianciito/myjcard-web/commit/98125b310de9a67bf435a6fb8fc0c2e4bdb28c5c))
* **auth:** send visitors without a session to the login (WP-008) ([dbc6bd5](https://github.com/Bastianciito/myjcard-web/commit/dbc6bd51a9ab7096567492e771fe00e4b2a220a6))
* **decks:** add the deck tree, the deck detail and the presets screens (WP-110) ([00bd495](https://github.com/Bastianciito/myjcard-web/commit/00bd495fbc5337d011967017bb50c16f7e1c2651))
* **decks:** choose the preset on the deck page and keep text on a stale 401 (WP-110) ([fee0114](https://github.com/Bastianciito/myjcard-web/commit/fee01148e798eb65effc8ba850817150c50f55e0))
* **decks:** manage decks and presets in the browser (WP-110) ([88ef707](https://github.com/Bastianciito/myjcard-web/commit/88ef707f27d32b7f95ca8d82c69daa12cc6a5d1a))
* **decks:** read every page, build the tree and read the preset form (WP-110) ([3b021a3](https://github.com/Bastianciito/myjcard-web/commit/3b021a388a20107a3fe2da3df3b3f5290048204b))
* **logging:** keep the public id of a bound principal (WP-008) ([b71a8be](https://github.com/Bastianciito/myjcard-web/commit/b71a8be79f2581f16ccefd153c35904f4f55c5f7))
* **notes:** add the note browser and editor, text only (WP-111) ([33772ad](https://github.com/Bastianciito/myjcard-web/commit/33772ad5b6ef785b2337831a31c39c0939a393a1))
* **notes:** browse and edit text notes (WP-111) ([16cb1eb](https://github.com/Bastianciito/myjcard-web/commit/16cb1ebb9f45e6465e81911b30b299192ccee73a))
* **notes:** confirm exact cards and defer external searches (WP-114) ([e08e46c](https://github.com/Bastianciito/myjcard-web/commit/e08e46ce66933be969812b0edf2b8312ba5e824a))


### Bug Fixes

* **api:** drop a cookie header set by the caller (WP-010) ([ff5c887](https://github.com/Bastianciito/myjcard-web/commit/ff5c887433effc89bbf64a7395853bd0d92828d6))
* **api:** forward only the exact session and fix where calls go (WP-010) ([17ce96d](https://github.com/Bastianciito/myjcard-web/commit/17ce96df5232b79388c267d92c2a98318adfe3fa))
* **api:** keep the http reason phrase out of spans (WP-010) ([7abd1ac](https://github.com/Bastianciito/myjcard-web/commit/7abd1acf182a17a11dfb94ed733f355f52a8573b))
* **api:** rebuild an answer without a body in every browser (WP-008) ([9672ea0](https://github.com/Bastianciito/myjcard-web/commit/9672ea0b4831fa56659ddd43ccf859d19be2cf36))
* **auth:** keep a page only for the user it was opened for (WP-110) ([b756797](https://github.com/Bastianciito/myjcard-web/commit/b75679764feb580203fa83876b259221fbb990e8))
* **auth:** settle the minor findings of the login review (WP-008) ([0936c09](https://github.com/Bastianciito/myjcard-web/commit/0936c094e3a5b2a9fc87d9efc2945b872810154f))
* **decks:** close the gaps of empty notices and document the screens (WP-110) ([369c8e4](https://github.com/Bastianciito/myjcard-web/commit/369c8e4e06340e4310d5904cea2e2c0506d09b59))
* **decks:** keep a subdeck that another tab moved away (WP-110) ([c979f09](https://github.com/Bastianciito/myjcard-web/commit/c979f0953bddc45879e6183616d264b30ab5cd45))
* **decks:** settle the findings of the first review round (WP-110) ([fff6c7b](https://github.com/Bastianciito/myjcard-web/commit/fff6c7b871fb19b4590f0b8142747ad415e642f5))
* **notes:** ask to delete only cards that can be named (WP-111) ([d91df9c](https://github.com/Bastianciito/myjcard-web/commit/d91df9cd3aee63f3965cbcc66a62a2ad48defa77))
* **notes:** confirm exact cards and defer external searches (WP-114) ([b5e701b](https://github.com/Bastianciito/myjcard-web/commit/b5e701bfc5480f0d0abe5ddcd8beeb037b2954bd))
* **notes:** keep newer draft edits through deletion confirmation (WP-111) ([a7601b6](https://github.com/Bastianciito/myjcard-web/commit/a7601b6e171f00643bd16454761fca51c45e8da1))
* **notes:** preserve drafts and current card state across racing changes (WP-111) ([30c0d24](https://github.com/Bastianciito/myjcard-web/commit/30c0d243fb60eddacf11fffcab4b129349903ff0))
* **notes:** retain errors on other cards and test prefetch on hover (WP-111) ([34ce456](https://github.com/Bastianciito/myjcard-web/commit/34ce4566cfd064c93005cf9d406515d666bb5f78))
* **notes:** say the limit a search is past and fetch no stale page (WP-111) ([e72e1ae](https://github.com/Bastianciito/myjcard-web/commit/e72e1ae9a339611d4fcfd978ea69cc408e8dd810))
* **notes:** take no text until the page has started (WP-111) ([c96c5c1](https://github.com/Bastianciito/myjcard-web/commit/c96c5c16b9a7b6a3fed9984d1fc60dea0527e371))
* **web:** wait for interactive controls before accepting actions (WP-111) ([5958519](https://github.com/Bastianciito/myjcard-web/commit/5958519de843a8c7d82cb1cee720e3372468216c))


### Code Refactoring

* **api:** print the api types with a simple printer (WP-008) ([6757368](https://github.com/Bastianciito/myjcard-web/commit/67573687617c24c5513f084d6620b23b29213053))


### Build System

* **api:** generate the api types with our own script (WP-010) ([a18ade7](https://github.com/Bastianciito/myjcard-web/commit/a18ade7ab52c2686a095c5012dbe106dfdca8c45))
* **api:** take the contract of myjcard-api 8abcc78 (WP-111) ([d0007c4](https://github.com/Bastianciito/myjcard-web/commit/d0007c4f0055aa94cabcabf59fefc2adfdc94a0b))
* **e2e:** add playwright and axe for development (WP-110) ([d20a27f](https://github.com/Bastianciito/myjcard-web/commit/d20a27f0c61362b6758176b387e2b220c12915db))

## 0.1.0 (2026-12-24)


### Features

* add app router skeleton with tailwind v4 and shadcn/ui (WP-004) ([1a9d820](https://github.com/Bastianciito/myjcard-web/commit/1a9d8208897259df40a12dffaa87710859e21dde))
* **lint:** ban printf-style arguments in logger calls (WP-007) ([eecf788](https://github.com/Bastianciito/myjcard-web/commit/eecf7887339c2f0de957ccc2f38b93fd823d3763))
* **lint:** follow aliased, bound and typed loggers in the interpolation rule (WP-007) ([2553bda](https://github.com/Bastianciito/myjcard-web/commit/2553bda48d47e035149014a21ecaeae7fff0227d))
* **lint:** let only the logger module import pino (WP-007) ([02513d1](https://github.com/Bastianciito/myjcard-web/commit/02513d1bca3de1b9051ac3c5a47e2c94f834de0e))
* **observability:** add pino logs and otel instrumentation (WP-004) ([2654b77](https://github.com/Bastianciito/myjcard-web/commit/2654b778315327e915a2e1ca9815f3a805cb7439))
* **security:** set a per-request nonce csp in proxy (WP-004) ([54d7722](https://github.com/Bastianciito/myjcard-web/commit/54d77220b7dda2f3c081f43310023cf5f6f4e287))


### Bug Fixes

* **config:** validate env at start-up and require an api origin (WP-004) ([0bafd21](https://github.com/Bastianciito/myjcard-web/commit/0bafd21ed93c628ca490a48fa54f513f6ae22a9e))
* export traces without query strings and harden log redaction (WP-006) ([bf058ab](https://github.com/Bastianciito/myjcard-web/commit/bf058abd6aae9e138c1e0fc96c8f3b8fa0e7459f))
* **lint:** build the comments gate from global ignores only (WP-004) ([67cbae2](https://github.com/Bastianciito/myjcard-web/commit/67cbae23ed483a792d664a6b4ec38c7dde07bcf9))
* **lint:** count only names ending in Logger as logger factories (WP-007) ([43131df](https://github.com/Bastianciito/myjcard-web/commit/43131dfcabd18505e5a1326e07496726b7e58e49))
* **lint:** keep inline directives from switching off no-comments (WP-004) ([125c84c](https://github.com/Bastianciito/myjcard-web/commit/125c84c101f9f8520787f6132d5173e356e8a318))
* **lint:** treat basePath as a meta key in the comments gate (WP-007) ([7436289](https://github.com/Bastianciito/myjcard-web/commit/743628940ca69412b5dbc7d90e7f003ba7aed379))
* **logging:** align sensitive names with the api and pin the set (WP-006) ([aa885a9](https://github.com/Bastianciito/myjcard-web/commit/aa885a9a6dd9f74087a79018c7a1e16ed4a8b0f1))
* **logging:** compare sensitive names by letters and digits only (WP-006) ([93c0b04](https://github.com/Bastianciito/myjcard-web/commit/93c0b04c95ced88103da5b8231792699334ae856))
* **logging:** harden redaction of names, errors, proxies and the fallback line (WP-006) ([720f747](https://github.com/Bastianciito/myjcard-web/commit/720f747713c7684937ed054d27265b4ce4bda644))
* **logging:** never throw from a log call and keep the redacted error type (WP-006) ([3f31c0f](https://github.com/Bastianciito/myjcard-web/commit/3f31c0fa3d6aebe4317a49124568b2ac9dbf0753))
* **logging:** redact errors, instances, bindings and the final line (WP-004) ([3356067](https://github.com/Bastianciito/myjcard-web/commit/3356067c423d4143ef8832951fd4d26d46a963f8))
* **logging:** redact pwd, accessKey, authKey and x-auth names (WP-006) ([ed94ebe](https://github.com/Bastianciito/myjcard-web/commit/ed94ebed260abe14d8ffcc59b88e7a274a0d6a66))
* **logging:** redact sensitive keys in any case and at bounded depth (WP-004) ([dcdc636](https://github.com/Bastianciito/myjcard-web/commit/dcdc63644f9ee7577fbeffe22e539175f20ca16a))
* **security:** send the csp on prefetches, 404s and the image route (WP-004) ([e9d64ec](https://github.com/Bastianciito/myjcard-web/commit/e9d64ec4020e938578e4dfd237adf596755fb6f6))
* **telemetry:** export spans when the sdk is not disabled and drop their queries (WP-006) ([37cdd38](https://github.com/Bastianciito/myjcard-web/commit/37cdd38f0d9d1ede4226035eadc6cd6212f8d122))


### Code Refactoring

* **ui:** replace clsx and class-variance-authority with local helpers (WP-004) ([fb59901](https://github.com/Bastianciito/myjcard-web/commit/fb5990152d9e367e36c86074176a6fe7d75b4d84))


### Build System

* add justfile with hooks and check recipes (WP-001) ([51725cf](https://github.com/Bastianciito/myjcard-web/commit/51725cfafe6b528c048c728b0187122050c5d86b))
* add local no-comments eslint rule (WP-004) ([7bed456](https://github.com/Bastianciito/myjcard-web/commit/7bed4563d801162d01d54480b360c398404d817a))
* add pre-commit hooks for gitleaks and conventional commits (WP-001) ([23ea19f](https://github.com/Bastianciito/myjcard-web/commit/23ea19f271c6fedb498c54c0394ec632fb6432a7))
* add standalone image with read-only smoke test (WP-004) ([2908725](https://github.com/Bastianciito/myjcard-web/commit/29087259f0138abd6d808f3bec43b1c2e40979ec))
* chain web gates in just check (WP-004) ([ab59873](https://github.com/Bastianciito/myjcard-web/commit/ab59873a38ee79695664472ca5595a802cd3b87e))
* check the image for file capabilities and package helpers (WP-007) ([4914fc9](https://github.com/Bastianciito/myjcard-web/commit/4914fc9290822ed926495799ee87829346b010af))
* clear setuid and setgid bits from the runtime image (WP-007) ([54fd0f4](https://github.com/Bastianciito/myjcard-web/commit/54fd0f4e4ce49893da194a51a1410202653ba851))
* drop apt, dpkg and su from the runtime image (WP-007) ([23f150f](https://github.com/Bastianciito/myjcard-web/commit/23f150f2c5dc560ec80e8ebda0c4a37a344e5d9d))
* explain pnpm hash mismatches and harden the smoke nonce check (WP-004) ([0c414c4](https://github.com/Bastianciito/myjcard-web/commit/0c414c4c9dff779d30911159b5a1bde24faf8229))
* keep next dev from writing agent files (WP-004) ([45b1863](https://github.com/Bastianciito/myjcard-web/commit/45b18636b33dfe695124c216e5bdf7fcf67fe95a))
* pin pre-commit hook revs to commit shas (WP-001) ([a8b1bdc](https://github.com/Bastianciito/myjcard-web/commit/a8b1bdc1bd6b464c1fce59308c3a886d9419f146))
* pin the same node version in nvmrc and the image (WP-007) ([4cf3d8a](https://github.com/Bastianciito/myjcard-web/commit/4cf3d8a7438bd579c501ece0d5a91cacf8256412))
* prove that the capability scan reaches the deepest folder (WP-007) ([cdfc277](https://github.com/Bastianciito/myjcard-web/commit/cdfc277ff9c247f5863e5d6cbabcb1759e3c0b34))
* scan the image capabilities without DAC_READ_SEARCH (WP-007) ([83d7d7e](https://github.com/Bastianciito/myjcard-web/commit/83d7d7e7d28b4fc1da89b5d635d9b759c7d59355))
* serve dev on localhost with mkcert files and pin pnpm by sha512 (WP-004) ([460a87a](https://github.com/Bastianciito/myjcard-web/commit/460a87afae9f0c8160156f7d9c46f1652cfc4211))
* set up pnpm 10 project on node 24 (WP-004) ([3e3ec51](https://github.com/Bastianciito/myjcard-web/commit/3e3ec51322009e40ac4a2847ecc85bf7444a8814))
* share one tool guard across justfile recipes (WP-001) ([095f216](https://github.com/Bastianciito/myjcard-web/commit/095f216f73ba339ba697e30e79dec89051027be6))
