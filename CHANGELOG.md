# Changelog

All notable changes to **junior-project-hub** are documented here
(format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions: [SemVer](https://semver.org/)).

## [Unreleased]

### Added
- feat(hub): implement Junior Project Hub web app, Supabase SQL/Edge Functions, GAS bridge, and meeting publisher (by `@Antigravity`)
- feat(phases,notifications,presence): add per-phase discussion threads, personal notification center, read acknowledgements, task dependencies, `@` mention autocomplete, advisor review queue, Archive Vault restore, global search (`⌘K`), deep links, and live presence collision notices (by `@Antigravity`)
- feat(collab): add AI bundle publisher (`publish_bundle.mjs` & `AiBundleModal` with 4 templates, prompt copier, wizard with assignees/phase, and batch soft-archive undo), `TaskInspector` inline editor/GAS upload, Gantt date editor, `OnboardingCard`, and Overview `MyFocusCard` (by `@antigravity`)
- feat(security): add `assertSafeHttpUrl` XSS URL guard, atomic bundle RPC `007_atomic_bundle_rpc.sql`, GAS 15 MB/filename sanitization, CI production build gate, and seeded chaos/security test suite (`test/comprehensiveChaosSecurity.test.mjs`) (by `@antigravity`)
- feat(ui): add Editorial Studio Workspace (`lab` style, warm paper palette, 4-layer ambient background, SVG cutout dock mask, minimal footer), custom `CustomSelect`, `MentionTextarea` floating keyboard autocomplete, shared schedule event types, status-colored hover glow, circular close buttons, inline task inspector toggle, and 2026–2027 seasonal/academic holiday effects (`christmas`, `finals`, `new_year`, `lunar_new_year`, `lantern`, `spring_break`, `finale`) with preview toggle in `CustomizeView` (by `@Antigravity`)
- feat(gas): recursively scan subfolders in DriveBridge.gs (by `@Antigravity`)
- feat(resources): add folder filter, folder badge, and move sync description under file title (by `@Antigravity`)
- feat(schedule): allow admin to delete schedule events with confirmation and audit log (by `@Antigravity`)
- feat(schedule): fix UTC time display and allow admin to edit schedule events (by `@Antigravity`)
- feat(customize): add 4-color custom theme palette builder with hex codes (by `@Antigravity`)
- feat(resources): detect PDF via mime/filename, enlarge Drive preview, and add inline resource comment (by `@Antigravity`)
- feat(resources): replace side preview pane with animated inline accordion preview (by `@Antigravity`)
- feat(schedule): allow admin to add, edit, and delete phase checklist items (by `@Antigravity`)
- feat(schedule,tasks): add edit and sort controls for tasks, phases, events, and checklists (by `@Antigravity`)
- feat(tablet,pencil): add Apple Pencil SketchPad and pointer-based Kanban drag-and-drop (by `@Antigravity`)
- feat(resources,gas): add GAS PDF proxy, PDF.js highlight/note viewer, and DB persistence (by `@Antigravity`)
- feat(resources): replace PDF highlights with quote + note panel for all resources (ADR-002) (by `@claude-code`)
- feat(auth): add whitelist signup, password reset, and in-app password update (by `@Antigravity`)
- feat(resources): add automated Drive sync, deduplication, and background refresh (SPEC-004) (by `@Antigravity`)
- feat(overview): display team member responsibilities on overview dashboard (by `@Antigravity`)
- feat(ui): add mobile dock overflow menu and adjustable font scale (by `@Antigravity`)
- feat(tasks,sync): add inline due-date editing and bidirectional cross-module work linkage (by `@Antigravity`)

### Changed
- style(ui): initial topbar menu collapse, `MonsterMark` icon, and typography bump — full art-directed visual redesign pending in `TASK-006` (`docs/design/MULTI_ROLE_AUDIT_REPORT.md`) (by `@antigravity`)
- perf(web): speed up mobile first load (on-demand fonts, chunk split fix, lazy charts and PDF.js) (ISSUE-005) (by `@claude-code`)
- perf(realtime): merge Realtime row payloads in place, publish all collaboration tables, defer admin-only data, trim PDF.js CSS (ISSUE-007) (by `@claude-code`)
- ux: switching views scrolls to top, deep links work while the app is open, My Focus shown before onboarding with red overdue emphasis, Chinese priority labels, no ⌘K hint on touch screens, compact greeting on phones (by `@claude-code`)
- chore(privacy): replace every real member name, student ID and email (incl. four avatar-default addresses) with a fake demo roster; repository moved to a clean public repo with anonymized history, old repo archived as private (ADR-006, ISSUE-010) (by `@claude-code`)
- chore(tooling): project-local Supabase CLI (`supabase db push`, `functions deploy --use-api`), clasp with `pnpm run gas:deploy`, and Playwright `pnpm run test:e2e` in CI (ADR-004) (by `@claude-code`)
- ux(ui): refine typography scale, pill hierarchy, `TaskInspector` 4-section rhythm, `EmptyState` `MonsterMark` badge, and 2-char mobile Dock labels (`TASK-009` #7) (by `@Antigravity`)

### Fixed
- fix(live): resolve `ISSUE-001` and `ISSUE-002` (Supabase optimistic lock, RLS RPC `006`, shared auth client in presence adapter, incremental single-table + audit sync, Vite code splitting, `ModalShell` Esc/backdrop/focus trap) (by `@antigravity`)
- fix(auth): skip unauthenticated Live Mode dataset fetch before login gate (by `@Antigravity`)
- fix(auth): listen to Supabase auth state changes and sanitize Magic Link redirect URL (by `@Antigravity`)
- fix(realtime): prevent duplicate Supabase channel subscribe calls across presence and chat (by `@Antigravity`)
- fix(ui): move ResizableSplit inspector toggle inline and add empty state in ResourcesView (by `@Antigravity`)
- fix(ui): align ResourcesView inspector toggle with category tabs (by `@Antigravity`)
- fix(customize): collapse 4-color palette builder behind add button (by `@Antigravity`)
- fix(auth): use actual NDHU counseling department and advisor name on login gate (by `@Antigravity`)
- fix(ui): center LoginGate card both horizontally and vertically (by `@Antigravity`)
- fix(auth): clear default email in Live Mode and generalize Magic Link label (by `@Antigravity`)
- fix(rwd): improve mobile dock safe-area, spacing, resource rows, and responsive Drive preview (by `@Antigravity`)
- fix(resources): fuse accordion preview with selected row and add multi-way collapse (by `@Antigravity`)
- fix(rwd): fix mobile dock overflow, account menu clipping, and wrapping tablists (by `@Antigravity`)
- fix(resources): default to native Drive preview, fix PDF.js text-layer alignment, and cache GAS previews (by `@Antigravity`)
- fix(resources): keep note drafts when Supabase write fails (ISSUE-004) (by `@claude-code`)
- refactor: align project with template rules (rule 16, PROJECT_RULES, migrations as single DB source) and split oversized modules (ISSUE-006) (by `@claude-code`)
- fix(security): require caller auth in Edge Functions, scope GAS bridge, deliver chat via RLS, private presence; UX fixes and Playwright smoke tests (ISSUE-008) (by `@claude-code`)
- fix(functions): verify service-role tokens via Auth admin API so the scheduled reminder job is accepted (ISSUE-009) (by `@claude-code`)
- fix(ui): improve theme contrast, dark mode controls, and tablet tab wrapping (by `@Antigravity`)
- fix(resources): float PDF selection quote bar at bottom to eliminate layout jump (by `@Antigravity`)
- fix(resources): trim Drive Bridge token with actionable Unauthorized hint, lock PDF mode toggle width, and disable sticky touch hover glow (by `@Antigravity`)
- fix(ui,sync): isolate split-pane scrolling, match date-prefixed meeting action items, and sync linked task due dates to meeting action items (by `@Antigravity`)
- fix(ui): keep meeting drawer padding while restoring original background (by `@Antigravity`)
- fix(auth): remove placeholder advisor name from public login gate (by `@Antigravity`)
- fix(ui): align wrapped checklist items with hanging indent (by `@Antigravity`)
- fix(ui): add padding and drawer border spacing to meeting preview drawer (by `@Antigravity`)
- fix(ui): keep meeting drawer padding while restoring original background (by `@Antigravity`)

### Documentation
- docs(audit): publish comprehensive multi-role audit report & unchecked re-verification checklist in `docs/design/MULTI_ROLE_AUDIT_REPORT.md`, reopen `SPEC-002` to `In Verification`, and update `ARCHITECTURE.md` & `README.md` (by `@Antigravity`)
- docs(docs): update docs documentation (ADR-001, ISSUE-001, ISSUE-002, TASK-002, TASK-003, TASK-004, TASK-005, TASK-006) (by `@Antigravity`)
- docs(docs/issues): update docs/issues documentation (ADR-001, ISSUE-001, ISSUE-002, ISSUE-003, TASK-006) (by `@Antigravity`)
- docs(issues): update issues documentation (ADR-001, ISSUE-001, ISSUE-002, ISSUE-003, TASK-006) (by `@Antigravity`)
- docs(docs): update docs documentation (ADR-001, ADR-002, ISSUE-001, ISSUE-002, ISSUE-003, ISSUE-004, ISSUE-005, TASK-006) (by `@claude-code`)
- docs(audit): mark production migrations 001-013 as applied (by `@claude-code`)
- docs(docs/adr): update docs/adr documentation (ADR-003, ADR-004, ADR-005, ADR-006, ISSUE-001, ISSUE-002, ISSUE-005, ISSUE-006, ISSUE-007, ISSUE-008, ISSUE-009, ISSUE-010, TASK-001, TASK-006, TASK-007, TASK-008, TASK-009) (by `@claude-code`)
- docs(issues): update issues documentation (ISSUE-008, ISSUE-009, ISSUE-010, ISSUE-011, TASK-001, TASK-007, TASK-009) (by `@Antigravity`)
- docs(docs): update docs documentation (ISSUE-001, ISSUE-002, ISSUE-010, TASK-001, TASK-002, TASK-003, TASK-004, TASK-005, TASK-007, TASK-008, TASK-009) (by `@Antigravity`)

### Chore
- chore(project): update project tooling and config (TASK-006) (by `@Antigravity`)
- chore(privacy): replace real member names, student IDs and emails with a fake demo roster in all tracked files (by `@claude-code`)
- chore(supabase): add project-local Supabase CLI, record production migration and function deployment (TASK-007, TASK-008) (by `@claude-code`)
- chore(gas): add project-local clasp config and gas:deploy script; record Drive Bridge v5 deployment (TASK-008) (by `@claude-code`)
- chore(privacy): anonymize four remaining student emails in avatar defaults and chat tests (by `@claude-code`)

## [0.1.0] - 2026-11-27
### Added
- Initial project scaffold (framework v3.6.0).
