# MeiloX NetEase Source

A removable NetEase Music source for MeiloX source API 2. Protocol recipes, endpoint selection, request fields, and response projection live in this repository. Shared presentation, playback, local data, and multi-source lyrics remain host features.

The optional `membership` on `account.get`, `accountProfile` and `accountDetail.profile` contains a display label, an optional official badge URL, and an optional animated badge URL (`dynamicIconUrl`). Signed-in profiles use NetEase's current VIP entitlements and its Android static and animated WebP badge artwork for Black Vinyl VIP, SVIP and supported music packages. Public profiles use the rights included in their profile response.

Version 0.1.12 declares immutable concurrent reads for catalog, playback and read-only feature requests, restores one-read quality catalogs, preserves podcast follow-up request phases, and retains bounded album indexes and first-page metadata for host reuse. It declares `*.music.126.net` for NetEase audio and artwork CDNs, including the `m803.music.126.net` host returned for valid lossless resources. It retains server shuffle requests, complete playlist indexes, bulk track metadata, and official Android experiment configuration. The host owns account state, playlist indexes, metadata caches, prefetching, and the local shuffle algorithm.

Operations declared in `concurrentReadOperations` and `concurrentReadFeatures` receive `context.readOnlyStorage: true`. Their results omit durable storage updates, and bounded continuations live only in the host-owned invocation. Missing transport identifiers derive from the host's scoped installation ID to keep the same identity across concurrent reads. Catalog response cookies remain local to the request sequence. Account bootstrap, login/logout, uploads, playback history and other stateful operations retain serialized storage commits.

The optional `catalog.tracks` operation accepts at most 1000 track IDs and resolves them with one song-detail request. Results preserve requested order and duplicates while omitting missing tracks. `playlist.get` returns its playlist fields plus complete `trackIds` and any normalized `tracks` included by the service. The optional `metadataLimit` parameter maps directly to the detail request's `n` field, between 1 and 5000, and defaults to 1 for older hosts. `library.likedTracks` accepts `metadataOnly: true` to return the same index result after resolving the current user's liked playlist. The host decides when to fetch, retain, reuse, hydrate, or invalidate these results. The source never stores catalog snapshots or caches account profiles.

`album.get` can return a host-owned snapshot when the host explicitly supplies `metadataLimit` (1–5000) or `includeTracks: true` (default metadata limit 30). It includes complete ordered `trackIds` when the album response supplies a complete index of at most 100,000 positions, plus normalized `tracks` for the first requested positions. A legacy call with only `albumId` retains the original plain metadata response and its small result budget. Repeated positions remain in the index; absent per-track artwork falls back to the album cover. The host stores the index and metadata, hydrates later pages through `catalog.tracks`, and can reuse the initial response instead of requesting the album again. Missing, partial or oversized indexes omit both optional fields so the host retains its legacy `album.tracks` pagination. `includeTracks: false` explicitly requests plain album metadata for a host result-size fallback. These fields are projections of the current response, never a source-side cache.

NetEase can return different audio and artwork CDN hosts across tracks and sessions. The network grant `*.music.126.net` covers subdomains at any depth, such as `m803.music.126.net`, `edge.m803.music.126.net`, and `p6.music.126.net`. It does not grant the bare `music.126.net` domain, unrelated domains, or suffix tricks such as `m803.music.126.net.example`.

The host must support wildcard network grants for this package; older hosts reject its manifest. Replacing exact grants with this wildcard requires network-permission review for marketplace updates. All other API hosts remain exact grants. The wildcard changes only the network permission declaration: concrete requests and resource URLs remain HTTPS, and the source preserves each server-provided hostname.

Podcast requests preserve their explicit response phases: home discovery completes category, featured, and personalized reads without repeating a recommendation step. Podcast detail and account bindings retain their follow-up phases as well. These are bounded protocol transitions; data caching remains in the host.

`playback.qualities` reads song-detail resource fields and privilege flags once to return catalog candidates. The host verifies full playback URLs for the current account before offering those levels, reuses validated resources, and owns their expiry and invalidation. The source does not sweep every audio level or store signed audio URLs. `playback.resolve` retains full-source and trial checks and reports the server's effective level.

## Build

Node.js 20 or newer and Python 3 are sufficient. No package dependencies or Gradle build are needed.

```sh
npm test
npm run package
```

`npm run package` runs the offline tests and writes `bundled/<version>/netease.meisource` using the generated manifest version. The package contains `manifest.json`, `index.js`, `LICENSE`, and `NOTICE`. Edit the implementation in `src/`. `build.mjs` generates `index.js` and the manifest.

The root `netease.meisource` serves version 0.1.23 for the signed stable MeiloX 2.0.0 APK. The previous market archive, version 0.1.24, remains available at its [source commit](https://github.com/MeiloX/MeiloX-Netease-Source/blob/be04f7d2e87afe75b7ac060414c99dc5960c5110/netease.meisource). All archives use source API 2, ID `org.meilox.source.netease`, and provider `netease`.

The first host with the NetEase Android 9.6.43 environment uses `bundled/0.1.25/netease.meisource`. Hosts supporting `y.music.163.com` mobile share links for songs, playlists, albums and artists use `bundled/0.1.26/netease.meisource`. Hosts supporting Web session desktop NCBL playback reporting to `clientlog3.music.163.com` use `bundled/0.1.27/netease.meisource`. Hosts supporting animated VIP badges (`dynamicIconUrl`), canonical `p1.music.126.net` artwork URLs, official conversation identity preservation, and Web desktop NCBL reporting use `bundled/0.1.28/netease.meisource`. Hosts supporting `captchaRequired` signaling on code 8821 login rejections use `bundled/0.1.29/netease.meisource`. Keep each published archive unchanged and bump the version before changing its contents.

When updating the host, copy the versioned archive into its assets and update the market path and pinned SHA-256 together. Promote that archive to the market root only after the signed stable APK's bundled archive and pinned SHA-256 both match it.

## Shuffle behavior

`discovery/cloudShuffle` accepts only a valid, nonempty server order. It first restores the prior native EAPI request on `interface.music.163.com`: exact numeric Long playlist/song IDs, explicit `alg` including its empty default, and the current session's Mobile or Web header with Boolean `e_r=false`. ID serialization preserves all Long digits without JavaScript number conversion. An empty or unavailable response may then try the documented Watch endpoint on `interface3.music.163.com` and TV endpoint on `interfacetv.music.163.com`, using their string IDs and response-envelope forms. The source retains the current account and device identity. Authentication errors and malformed orders are returned directly.

As in the official TV/Watch parser, missing or empty `songIds` can use the server's nonempty `songData` order when a valid `privileges` array accompanies it. This preserves server order and existing unavailability handling; an entirely empty response remains unavailable.

`discovery/shuffleInput` reads complete `playlist/detail.trackIds` in one request after resolving a liked-song playlist when needed. It returns IDs without loading every song's metadata. New hosts reuse their own complete catalog index before invoking this compatibility interface.

`discovery/shufflePolicy` fetches the official Android parent experiment and its assigned child experiment in at most two requests. It returns normalized `{parent, child}` response envelopes. The host owns policy reuse, playback history, the Android default zero-bias ordering algorithm, and fallback selection. No playlist IDs, playback history, random ordering, or policy cache are stored or computed by this source. Server shuffle availability depends on the service response; offline contract tests do not establish a nonempty live server order.

## Account configuration

Version 0.1.20 requires a MeiloX host that recognizes `netease.accountCaptcha`. Keep 0.1.19 installed on earlier hosts. The matching MeiloX app ships the pinned source for the native phone-binding flow. Independently imported sources use the in-app web page for phone binding.

Use the source account page to sign in with a browser, a Music QR code, a mobile password, or a mobile SMS challenge. A host supporting the declared interactive effects is required. Mobile challenges, captcha, outgoing SMS composition, device registration, and PC authorization remain separate verified steps. Cancelling a step never produces a successful login.

Manual configuration also accepts either the complete Cookie header from your own signed-in NetEase Music browser session or only the value of its `MUSIC_U` cookie. Select `web` for a browser session and `mobile` for a mobile session. `MUSIC_A` alone is an anonymous session. Device and URS fields are advanced migration fields; ordinary sign-in initializes private source identity automatically.

The host may supply a verified `context.account.userId` for account-scoped requests. Without that identity, the source resolves the account for the current request only. `account.get` always performs a real account request. The host owns identity retention, refresh policy, account isolation, and authentication-error invalidation.

The manifest tracks authenticated identity through `sessionKeys: ['cookie', 'sessionType']` and `sessionCookieNames: {cookie: ['MUSIC_U']}`. CSRF, tracking, and anonymous cookie rotation do not switch account ownership.

Saved source session state takes precedence over the initial configuration. Logout stores an explicit empty cookie, so an old configured token cannot silently sign in again. Account secrets stay in source-private encrypted host storage and never belong in this repository, fixtures, reports, or chat messages. Uninstalling the source leaves host tracks, downloads, queues, and lyric settings intact.

## Capabilities

| Contract | Implementation |
| --- | --- |
| Catalog | Tracks, artists, albums, playlists, details, ordered playlist tracks |
| Feeds | Home recommendations, categorized discovery, daily songs, personal FM, intelligence |
| Library | Liked tracks, created and saved playlists, saved albums, followed artists |
| Collection editing | Likes, follows, subscriptions, create, rename, describe, delete, add, remove, reorder |
| Playback | Authenticated resolution, nine quality levels, verified quality probes, expiry and trial checks |
| Messages | Private and official conversations, history, paged contacts, text and resource sharing |
| Together | Room lifecycle, command and queue synchronization, heartbeat |
| Recognition | Official fingerprint matching |
| Account | Profile, connections, mobile/browser/QR sign-in, security, devices, bindings, authorizations |
| Other online content | Podcasts, cloud music and upload, listening reports/history, comments, song wiki, timeline sharing |

Lyrics are intentionally absent from the source capabilities. Installing, selecting, disabling, or uninstalling this source does not change the host lyric source chooser, QQ manual matching, NetEase lyric catalog, AMLL/TTML, phonetics, offsets, or caches.

## Host contract

The host must implement the exact SDK permissions declared by the manifest: `netease.transport`, `netease.urs`, `netease.securityHeaders`, `netease.ursPuzzle`, `netease.ursCaptcha`, and `netease.history`. These are cryptographic/device primitives and guarded transport, not catalog or account repositories. Each invocation receives only this source instance's config, protocol session storage, and optional host-verified account identity. Catalog data and application caches remain in the host. The manifest declares obsolete cache keys with `discardStorageKeys`; the host removes those values during invocation migration, preserving protocol sessions and active continuations.

`netease.transport` accepts a fully shaped HTTPS request. This source supplies the final URL, Cookie, User-Agent, Android/Desktop profile headers, CSRF, EAPI `header` and `e_r` fields. Its closed `sdkConfig` contains only `{mode, signingPath?, formFields?, weapiKey?}`: `mode` is `api`, `weapi` or `eapi`; EAPI requires the explicit signing path; WEAPI requires a source-generated 16-character key; optional form fields are a flat JSON string map. The SDK only converts form data, encrypts/signs bytes, and decrypts bounded responses. It never selects endpoints, infers paths, reads accounts, or appends business/profile fields. It returns every `Set-Cookie` header. `netease.urs` accepts the plugin's own official URS URL and `{parameters, body}` frame; the host only encrypts, sends, and decrypts that frame.

Interactive work is returned as `{hostEffect, continuation}`. The host releases the sandbox before executing effects and resumes the same operation with `$continuation`. Mobile sign-in, phone binding, and calls with `context.readOnlyStorage: true` keep bounded continuations in the active host invocation. Mobile sign-in codes and temporary tokens stay out of persisted continuation storage. Other stateful calls store execution-specific plans keyed by action and random nonce. Their resumes validate the action namespace, key, and nonce against the stored original parameters. Stored plans expire after five minutes and have a combined limit of sixteen plans and 60 KiB. The host verifies account, provider, and screen ownership before resuming either path. `source.continue` is an internal, permission-free yield used by longer read chains. Every sandbox segment issues at most four HTTP requests.

`feature.invoke` accepts `{feature, action, parameters}`. The manifest lists the supported closed feature/action pairs. Existing high-level method names are retained; `online` is accepted as a compatibility family and resolves to the declared action family. Music identifiers and public social/account identifiers are strings. Remote integer tokens outside IEEE-754 precision are parsed losslessly before projection.

Most advanced results preserve the former shared UI DTO fields. Account playlists explicitly return `{playlists, hasMore, nextOffset}` in pages of at most 100; a host compatibility facade can collect up to the former 2,000-row limit without exceeding sandbox result/storage budgets. Contacts return `{contacts, hasMore, nextOffset}` and advance by raw fetched rows, including duplicates. Account connections use up to 30 raw rows per page so verified-user artist enrichment fits the bounded request budget. Cloud music, podcasts, and programs likewise retain their raw paging cursors. Typed library scans resume across sparse raw pages without returning a misleading empty filtered page.

`playback.qualities` returns a quality-name array from one song-detail candidate query. The host validates candidate levels through `playback.resolve` and reuses the resulting resources. `playback.resolve` can return `{nextCursor}` to continue its remaining quality ladder. The host must finish the bounded same-source ladder before trying another source. Trial URLs are rejected; returned audio resources never contain the account Cookie.

NetEase track data includes `hasAlternateVersion: true` when the catalog advertises another version. `playback/alternateVersion` accepts `{trackId}` and returns the recommended track from NetEase's copyright recommendation service or `null`. The recommended track has its own ID and follows the regular playback resolution contract.

The history SDK is a pure NCBL byte encoder: `{meta, recordBase64}` becomes `{bodyBase64}`. This source owns immutable playback-session snapshots, event fields, multipart framing, clientlog upload URL, and request headers. Mobile sessions attempt mobile NCBL and weblog independently; Web sessions upload desktop NCBL records to `clientlog3.music.163.com` and fall back to weblog when NCBL encoding or session snapshots are unavailable. Cancellation still stops reporting. The host supplies bounded binary request decoding and explicit network-error responses for this optional telemetry chain. No SDK performs a hidden catalog, account, or telemetry HTTP request.

## Offline checks

Home hero sections preserve ordered source-owned cards for content navigation, declared feature routes, source-pinned radio, and typed feature queues. Square home cards retain native radar/artist cover-caption rules, separate primary/secondary titles, cover text lines, play-count details and single-line titles through neutral optional presentation fields. The source removes only service-added artwork labels where the original UI renders its own captions. The host uses its original recommendation-card component and snapping; `discovery.homePlayback` supplies complete intelligence/podcast queues. Other feed sections retain the original DSL module visibility, ordering and optional title rules.

The aggregate Node contract suite covers desktop/mobile wire profile parity, home card actions and native parser fixtures, semantic device SMS challenges, outgoing SMS refresh, artist/daily metadata, public captured catalog projection, scoped identifiers, lossless large IDs, cookie authority, read-only WEAPI fallback, ordered duplicate tracks, ownership checks, sparse library continuation, single-query quality candidates and resolution paging, messages, together synchronization, URS challenges, device registration, cloud upload effects, cancellation, and security summary continuation. Fixtures contain no account credentials, audio, or lyric content. Network behavior requiring an authenticated account is verified through boundary responses here; host/AVD integration is validated in the MeiloX repository.

See `NOTICE` for attribution and `LICENSE` for GPL-3.0-only terms.
