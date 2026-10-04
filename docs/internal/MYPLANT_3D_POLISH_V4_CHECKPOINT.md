# MyPlant 3D Polish V4 — checkpoint

> HISTORICO: snapshot da rodada indicada, nao fonte de regras vigentes de economia. Consulte a secao Fonte atual da economia em `NOTES.md` antes de implementar XP, Pontos da Meta ou Presente Diario.

## Baseline and scope

- Branch: `main`; initial HEAD and `origin/main`: `e18ee59a738e52036d2b80dd943c12949dd03aad`.
- The V3 Three.js / React Three Fiber tree remains the foundation. No branch reset, stash removal, historical migration edit, economy rewrite, or release was performed.
- Supabase project confirmed: `Evolyn Core Quest` (`bhjpxkrqwllmtctqymhh`), `ACTIVE_HEALTHY`.
- No authenticated browser session or browser runtime was available. No screenshot or visual result is claimed; authenticated visual QA remains pending for device review.

## Stages

| Stage | Scope | State | Validation |
| --- | --- | --- | --- |
| 0 | Confirm baseline, inspect MyPlant contracts and data boundaries | Complete | HEAD/branch/origin and existing docs inspected; initial worktree clean |
| 1 | Add appearance and custom-phrase contracts with server validation | Complete | Migration reviewed as additive; local SQL transaction smoke used rollback; focused server tests passed |
| 2 | Integrate tree/ground/leaf appearance, 3D actors, collection gestures and responsive scene | Complete | Deterministic tree tests cover growth days 0–30; focused client tests pass; static gesture/accessibility audit |
| 3 | Rebuild MyPlant controls, Customize, Collection and hydration; add admin preview | Complete | Focused client/server tests pass; no separate canvas per catalog item; no economy path added |
| 4 | Apply migration, run gates, update docs, commit and push | Complete | Migration applied and aligned; gates green; implementation commit pushed; GitHub CI green; Vercel production deployment READY. Authenticated visual review remains pending. |

## Implemented

- Added three server-validated appearance slots and up to five normalized custom tree phrases. Phrase writes and skin ownership checks remain server-side.
- Reused the existing cosmetic inventory/unlock rules for six MyPlant skins (tree, ground and leaves); no new wallet or client-side purchase path.
- Threaded appearance through the garden, customization and collection previews, share capture and WebGL fallback.
- Replaced the old butterfly/Lottie and DOM leaf-sticker visuals with low-cost 3D bee, butterfly, pollen and instanced passive leaves. One tap or ground swipe uses the same grouped claim path and one server-authoritative request; both provide leaf origins for reward animation. Butterfly has a larger invisible actor hit area plus a 44px DOM action for accessible collection.
- Added a preview-only admin Tree Lab (days 0–30); it changes rendered growth only and displays the real chronological age separately.
- Reworked the garden controls, lower surface, hydration and MyPlant navigation, Customize phrase editor and cosmetic Collection. Global BottomNav was inspected and left unchanged; MyPlant content keeps safe-area spacing.
- Limited camera yaw and pinch zoom; yaw eases back to center after release (instant with reduced motion), and vertical gestures continue to scroll (`touch-action: pan-y`). Compact viewports use low quality and capped DPR. Speech is idle-only and suppressed for reduced motion / non-care states. WebGL fallback and context recovery remain available.

## Database

- Migration applied to the confirmed linked project: `20260928232228_myplant_v4_personalization.sql`.
- Change is additive: four columns and four check constraints on `public.user_plant_settings`; no data deletion, ID changes, RLS/grant changes, or reward/economy changes.
- Pre-apply dry-run listed exactly this migration. Post-apply migration list is aligned and final dry-run reports no pending migrations.
- Remote schema query confirmed the four non-null columns/defaults and four expected check constraints. No user-level data was queried.

## Gates and bundle

- Focused MyPlant client: 19 tests passed; focused MyPlant server: 65 passed.
- Full root `npm test`: media validation passed, 62 client tests and 721 server tests passed.
- `npm run lint`: passed with 5 existing Fast Refresh warnings and no errors.
- `npm run build`: passed. `npm run cap:sync`: passed for Web, Android and iOS.
- Root/client/server production dependency audits: 0 vulnerabilities each. `audio:integrity`, media validation, `check:text-encoding`, and final `git diff --check` passed.
- Bundle versus V3 baseline: main JS 775.8 kB → 773.52 kB minified (-2.28 kB); MyPlantWorld 933.59 kB → 946.41 kB (+12.82 kB, ~1.37%), gzip 249.34 kB → 252.76 kB (+3.42 kB). The MyPlant scene remains lazy-loaded.
- Build warnings remain separate from visual approval: large chunks (>500 kB), direct `eval` in dependency `lottie-web`, and ineffective dynamic Capacitor import. No broad dependency upgrade was attempted.

## Review still required

- Browser runtime listed no available browsers; CDP `localhost:9222`, local Vite `localhost:5173` and API `localhost:3001` were unavailable. Therefore no authenticated interaction, screenshots, visual review of growth stages, or visual checks at 320/360/390/412/430/768/1440 px were performed.
- Device frame rate, WebGL context-loss recovery in a live browser, and Android/iOS device behavior remain unverified. `cap:sync` validates native project synchronization only.
- INP and real-user performance are not measured. Review animation, crop/overlap, 320px layout, Tree Lab states, hydration hold, boost, butterfly, passive/golden leaves and all three subpages on an authenticated QA device before visual sign-off.
- No manual production deployment was performed. The push to `main` triggered the configured automation: GitHub CI passed for implementation commit `cf433bfa6c35a7ca37e1b511645b184898810500`; Vercel reported its automatic production deployment READY for that commit. Supabase Preview was skipped because `main` is not associated with a Preview branch.
- Delivery: implementation commit `cf433bfa6c35a7ca37e1b511645b184898810500` (`feat: complete immersive MyPlant 3d experience`) is on `main` and `origin/main`. Authenticated visual review and screenshots remain an explicit follow-up; this checkpoint does not claim visual sign-off.
