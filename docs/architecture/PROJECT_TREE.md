# 專案完整檔案與資料夾結構樹 (PROJECT_TREE)

> ⚠️ 本檔案由 `python3 scripts/agentctl.py tree` 自動產生，請勿手動編輯。

```text
junior-project-hub/
├── .agents/                                # 【AI Agent 框架層】專案設定、共用函式庫、Skills、任務卡與交接紀錄
│   ├── bin/                                # [框架腳本] commit、任務、收尾、doctor、update…（由 agentctl 呼叫）
│   │   ├── agent_task.py
│   │   ├── agentctl.py
│   │   ├── audit_project_integrity.py
│   │   ├── audit_trail.py
│   │   ├── auto_commit.py
│   │   ├── build_graph.py
│   │   ├── check_commit_msg.py
│   │   ├── check_runner.py
│   │   ├── check_staged.py
│   │   ├── ci_status.py
│   │   ├── conversations.py
│   │   ├── coverage_gate.py
│   │   ├── docs_check.py
│   │   ├── docs_lint.py
│   │   ├── docs_tool.py
│   │   ├── doctor.py
│   │   ├── feature_inventory.py
│   │   ├── finish.py
│   │   ├── framework_cmd.py
│   │   ├── guard_bash.py
│   │   ├── handover.py
│   │   ├── module_map.py
│   │   ├── parallel_tests.py
│   │   ├── push_scan.py
│   │   ├── readme_facts.py
│   │   ├── records_cmd.py
│   │   ├── redaction_cmd.py
│   │   ├── release_tag.py
│   │   ├── resource_new.py
│   │   ├── roles_cmd.py
│   │   ├── runs_cmd.py
│   │   ├── scale_cmd.py
│   │   ├── scan_compliance.py
│   │   ├── secrets_cmd.py
│   │   ├── security_check.py
│   │   ├── setup_env.py
│   │   ├── skill_cmd.py
│   │   ├── spec_trace.py
│   │   ├── state_cmd.py
│   │   ├── state_flow.py
│   │   ├── sync_agent_adapters.py
│   │   ├── test_cmd.py
│   │   ├── update_framework.py
│   │   └── update_tree.py
│   ├── handoff/                            # [交接紀錄] 頂部即時狀態看板 + 歷史交接時間軸，開工前必讀
│   │   ├── ARCHIVE.md                      # [歷史交接歸檔] 超過 20 筆之舊交接紀錄自動歸檔
│   │   └── LATEST.md                       # [即時交接看板] 目前分支、進行中/待接手任務、已完成與待辦事項
│   ├── hooks/                              # [版本控管的 git hooks] 由 core.hooksPath 啟用（pre-commit、pre-push）
│   │   ├── _framework.sh
│   │   ├── commit-msg
│   │   ├── graphify-refresh.sh
│   │   ├── post-checkout
│   │   ├── post-commit
│   │   ├── post-merge
│   │   ├── pre-commit
│   │   └── pre-push
│   ├── lib/                                # 框架共用 Python 函式庫 (設定載入、目錄樹註解)
│   │   ├── injection_corpus/
│   │   │   ├── code_samples.json
│   │   │   ├── credential_read.json
│   │   │   ├── direct_override.json
│   │   │   ├── exfiltration.json
│   │   │   ├── hidden_text.json
│   │   │   ├── html_injection.json
│   │   │   ├── impersonation.json
│   │   │   ├── multilingual.json
│   │   │   ├── path_traversal.json
│   │   │   ├── shell_sql.json
│   │   │   └── tool_call.json
│   │   ├── scale_templates/
│   │   │   ├── GLOSSARY.md
│   │   │   ├── ROADMAP.md
│   │   │   ├── SECURITY.md
│   │   │   └── update.sh
│   │   ├── action_pins.py
│   │   ├── adr_links.py
│   │   ├── agent_env.py
│   │   ├── agent_identity.py
│   │   ├── agent_permissions.py
│   │   ├── agents_md.py
│   │   ├── bash_guard.py
│   │   ├── changelog_fragments.py
│   │   ├── collab.py
│   │   ├── debt.py
│   │   ├── dod.py
│   │   ├── framework_install.py
│   │   ├── fw_log.py
│   │   ├── fw_run.py
│   │   ├── gitleaks-base.toml
│   │   ├── gitrun.py
│   │   ├── guard_paths.py
│   │   ├── habits.py
│   │   ├── injection_corpus.py
│   │   ├── log_redaction.py
│   │   ├── messages.py
│   │   ├── netcheck.py
│   │   ├── optional_tests.py
│   │   ├── path_rules.py
│   │   ├── peers.py
│   │   ├── project_config.py
│   │   ├── record_gate.py
│   │   ├── records_audit.py
│   │   ├── records_io.py
│   │   ├── redaction.py
│   │   ├── release_tools.py
│   │   ├── review_roles.py
│   │   ├── roadmap.py
│   │   ├── rule_registry.py
│   │   ├── scale.py
│   │   ├── secret_env.py
│   │   ├── secret_rules.py
│   │   ├── skill_support.py
│   │   ├── test_select.py
│   │   ├── toml_mini.py
│   │   ├── transcripts.py
│   │   ├── tree_annotations.py
│   │   ├── versioning.py
│   │   └── work_scope.py
│   ├── retired/
│   │   └── AGENTS.v3.6.0.md
│   ├── skills/                             # 按任務觸發的模組化 Agent Skills (SKILL.md + scripts/*.py)
│   │   ├── adr-issue-tracker/              # [Skill] ADR 與 Known Issues 自動編號與索引
│   │   │   ├── scripts/
│   │   │   │   └── tracker_cli.py
│   │   │   └── SKILL.md
│   │   ├── code-review-guard/              # [Skill] 註解、分層、秘密與函式大小靜態審查
│   │   │   ├── references/
│   │   │   │   └── checks_and_fixes.md
│   │   │   ├── scripts/
│   │   │   │   ├── guard_design.py
│   │   │   │   ├── guard_injection.py
│   │   │   │   ├── guard_project.py
│   │   │   │   ├── guard_rules.py
│   │   │   │   ├── guard_security.py
│   │   │   │   ├── guard_structure.py
│   │   │   │   ├── guard_web.py
│   │   │   │   └── review_guard.py
│   │   │   └── SKILL.md
│   │   ├── frontend-design/                # [Skill] Web App 響應式架構、無障礙檢查與視覺品味 (Anti-Slop) 審查
│   │   │   ├── references/
│   │   │   │   ├── taste_and_review.md
│   │   │   │   └── tools.md
│   │   │   ├── scripts/
│   │   │   │   ├── frontend_tool.py
│   │   │   │   └── taste_auditor.py
│   │   │   └── SKILL.md
│   │   ├── multi-role-plan/
│   │   │   ├── assets/
│   │   │   │   └── _PLAN_TEMPLATE.md
│   │   │   ├── scripts/
│   │   │   │   └── new_plan.py
│   │   │   └── SKILL.md
│   │   ├── session-closeout/               # [Skill] 收尾：測試、對話紀錄（逐字稿＋摘要）、交接、Commit
│   │   │   ├── references/
│   │   │   │   ├── closeout_steps.md
│   │   │   │   ├── docs_checklist.md
│   │   │   │   └── habits.md
│   │   │   ├── scripts/
│   │   │   │   └── closeout_runner.py
│   │   │   └── SKILL.md
│   │   ├── tdd-bugfix/                     # [Skill] 測試驅動開發與離線 Fixture 產生
│   │   │   ├── scripts/
│   │   │   │   └── tdd_runner.py
│   │   │   └── SKILL.md
│   │   └── catalog.json                    # [Skills 目錄] 各 skill 的分層 (core/stack/optional)、觸發時機與指令
│   ├── tasks/                              # [任務卡] 建立、接手、交接、完成 (agentctl task)
│   │   ├── TASK-001-implement-junior-project-hub-per.json
│   │   ├── TASK-002-chrome-bdd-rwd.json
│   │   ├── TASK-003-ai-spec-002.json
│   │   ├── TASK-004-supabase-rls-modal-a11y-issue-00.json
│   │   ├── TASK-005-spec-002.json
│   │   ├── TASK-006-multi-role-audit-report.json
│   │   ├── TASK-007-checklist.md
│   │   ├── TASK-007-run-migration-012-realtime-publi.json
│   │   ├── TASK-008-checklist.md
│   │   ├── TASK-008-deploy-issue-008-security-fixes-.json
│   │   ├── TASK-009-checklist.md
│   │   └── TASK-009-follow-ups-after-2026-12-multi-r.json
│   ├── framework.lock                      # [框架鎖定檔] 框架版本與檔案雜湊，供 update_framework 判斷是否被修改
│   ├── project.toml                        # [專案設定・各專案自訂] 語言、分層、品質門檻、指令、業務規則
│   └── scale-baseline.json
├── .cursor/                                # [Agent 轉接] Cursor 規則 (自動產生)
│   └── rules/
│       └── 00-project-constitution.mdc
├── .github/                                # 【自動化護欄層】CI、PR 範本與 Copilot 入口
│   ├── workflows/                          # CI/CD 自動化檢查工作流程
│   │   ├── ci.yml                          # 金鑰掃描、目錄樹檢查、程式審查與離線測試
│   │   ├── daily-reminders.yml
│   │   └── deploy.yml
│   └── copilot-instructions.md             # [Agent 轉接檔] GitHub Copilot 入口 (自動產生)
├── .vscode/
│   ├── extensions.json
│   └── settings.json
├── .windsurf/                              # [Agent 轉接] Windsurf 規則 (自動產生)
│   └── rules/
│       └── 00-project-constitution.md
├── docs/                                   # 【工程知識庫】架構、規格、決策、已知問題、維運、規範
│   ├── adr/                                # [架構決策庫] 一決定一檔案
│   │   ├── 001-dual-mode-ghpages-supabase.md
│   │   ├── 002-quote-notes-replace-pdf-highlights.md
│   │   ├── 003-chat-via-rls-postgres-changes.md
│   │   ├── 004-playwright-browser-smoke-tests.md
│   │   ├── 005-line-discord-push-deferred.md
│   │   ├── 006-clean-public-repo-archive-old.md
│   │   ├── _TEMPLATE.md                    # ADR 範本 (tracker_cli 會套用)
│   │   └── DECISIONS.md                    # 架構決策總表
│   ├── architecture/                       # [系統架構與資料模型]
│   │   ├── ARCHITECTURE.md                 # 系統架構總覽 (手動) 與自動報告索引
│   │   └── PROJECT_TREE.md                 # 完整檔案結構樹 (自動產生)
│   ├── design/
│   │   ├── LAYOUT_BLUEPRINT.md
│   │   ├── layout_v01_notebooklm_style.html
│   │   └── MULTI_ROLE_AUDIT_REPORT.md
│   ├── known-issues/                       # [已知問題庫] 一問題一檔案
│   │   ├── 001-supabase-live-lock-rls-client.md
│   │   ├── 002-bundle-size-sync-and-modal-a11y.md
│   │   ├── 003-ios-drive-preview-and-pdfjs-scale.md
│   │   ├── 004-note-draft-lost-on-save-failure.md
│   │   ├── 005-slow-mobile-first-load.md
│   │   ├── 006-setup-doc-skips-migrations.md
│   │   ├── 007-realtime-sync-gaps.md
│   │   ├── 008-backend-access-hardening.md
│   │   ├── 009-service-role-key-mismatch.md
│   │   ├── 010-pii-scan-missed-ids.md
│   │   ├── 011-magic-link-signup-disabled.md
│   │   ├── _TEMPLATE.md                    # 已知問題範本 (tracker_cli 會套用)
│   │   └── KNOWN_ISSUES.md                 # 已知問題總表 (🔴/🟡/🟢)
│   ├── meetings/
│   │   └── MEETINGS.md
│   ├── specs/                              # [功能規格書] PRD / API Contract
│   │   ├── 001-junior-project-hub-design.md
│   │   ├── 002-post-audit-enhancements.md
│   │   ├── 003-whitelist-signup-and-password-reset.md
│   │   ├── 004-auto-drive-resource-sync.md
│   │   ├── _TEMPLATE.md                    # 規格範本
│   │   └── SPECS.md                        # 規格清單
│   ├── standards/                          # [工程規範] 依任務載入 (Progressive Disclosure)
│   │   ├── architecture/
│   │   │   ├── access_modes.md
│   │   │   ├── layers.md                   # 分層依賴與系統架構守則
│   │   │   ├── twelve_factor.md
│   │   │   └── workflow_parity.md
│   │   ├── coding/
│   │   │   ├── browser_automation.md
│   │   │   ├── code_review_zero_tolerance.md
│   │   │   ├── comments.md                 # 註解規範、Karpathy 原則、SOLID、DRY、Atomic
│   │   │   ├── crud.md
│   │   │   ├── data_guard.md
│   │   │   ├── external_services.md
│   │   │   ├── observability.md
│   │   │   ├── patterns.md
│   │   │   └── principles.md
│   │   ├── env/
│   │   │   ├── data_dir_layout.md
│   │   │   ├── icloud_rules.md
│   │   │   └── install_and_update.md
│   │   ├── security/
│   │   │   ├── baseline.md
│   │   │   ├── day_one.md
│   │   │   ├── owasp_top10.md
│   │   │   └── prompt_injection.md
│   │   ├── testing/
│   │   │   ├── empirical_evidence.md
│   │   │   ├── optional_tests.md
│   │   │   ├── sdd_bdd_tdd.md
│   │   │   └── virtual_testing.md
│   │   ├── web/
│   │   │   ├── fastapi_mcp.md
│   │   │   ├── modern_web_guidance.md
│   │   │   └── taste_design.md
│   │   ├── ENVIRONMENT_AND_DEPENDENCIES.md # uv / pnpm / Brewfile / 127.0.0.1 環境與依賴規範
│   │   ├── GIT_AND_VERSIONING.md           # Local Git、變更片段、發布與收尾規範
│   │   ├── LOCAL_AI_ENVIRONMENT.md
│   │   ├── MULTI_AGENT_COLLABORATION.md    # Agent 輪流接力：開工、交接、收尾與溯源
│   │   ├── PROJECT_RULES.md
│   │   ├── rules.lock.json
│   │   └── STANDARDS.md
│   ├── ROADMAP.md
│   ├── SUPABASE_SETUP.md
│   └── TEMPLATE_FEEDBACK.md
├── e2e/
│   └── smoke.spec.ts
├── gas/
│   ├── .clasp.json
│   ├── appsscript.json
│   └── DriveBridge.gs
├── scripts/                                # 【專案腳本】agentctl.py 是框架的單一入口；其餘放本專案自己的腳本
│   ├── agentctl.py                         # [單一入口] 轉呼叫 .agents/bin/agentctl.py
│   ├── publish_bundle.mjs
│   ├── publish_meeting.mjs
│   └── reconcile_work_links.mjs
├── seed/
│   └── project-seed.json
├── src/                                    # 【核心原始碼層】分層與依賴方向定義於 .agents/project.toml
│   └── config/                             # [設定層] 唯一允許讀取環境變數的模組、logging 設定
│       ├── index.js
│       └── logger.js
├── supabase/
│   ├── functions/
│   │   ├── _shared/
│   │   │   └── callerAuth.ts
│   │   ├── check-due-reminders/
│   │   │   └── index.ts
│   │   └── send-notification/
│   │       └── index.ts
│   └── migrations/
│       ├── 001_init.sql
│       ├── 002_phase_early_start.sql
│       ├── 003_soft_delete_archive.sql
│       ├── 004_discussion_phase_link.sql
│       ├── 005_collaboration_enhancements.sql
│       ├── 006_rls_rpc_and_locks.sql
│       ├── 007_atomic_bundle_rpc.sql
│       ├── 008_team_chat_and_avatars.sql
│       ├── 009_phase_checklists_manage_rls.sql
│       ├── 010_phase_checklists_order.sql
│       ├── 011_resource_annotations.sql
│       ├── 012_realtime_publication.sql
│       └── 013_chat_presence_privacy.sql
├── test/                                   # 【測試層】單元、整合、端對端測試與靜態樣本
│   ├── actionResult.test.mjs
│   ├── chatAndAvatars.test.mjs
│   ├── comprehensiveChaosSecurity.test.mjs
│   ├── driveBridgeClient.test.mjs
│   ├── driveBridgeGas.test.mjs
│   ├── driveSync.test.mjs
│   ├── edgeFunctionAuth.test.mjs
│   ├── environmentGuard.test.js
│   ├── googleFonts.test.mjs
│   ├── hubDomain.test.js
│   ├── issueFixes.test.mjs
│   ├── loginEmail.test.mjs
│   ├── markdownBlocks.test.mjs
│   ├── meetingFormatting.test.mjs
│   ├── noPersonalData.test.mjs
│   ├── pdfAnnotations.test.mjs
│   ├── phaseOrder.test.mjs
│   ├── publishBundle.test.mjs
│   ├── publishMeeting.test.js
│   ├── realtimeSync.test.mjs
│   ├── supabaseRepository.test.js
│   ├── supabaseSqlContract.test.js
│   ├── taskClaim.test.mjs
│   ├── taskDueDate.test.mjs
│   └── workSync.test.mjs
├── web/
│   ├── public/
│   │   └── avatars/
│   │       └── monsters/
│   │           ├── alien.webp
│   │           ├── bogeyman.webp
│   │           ├── dragon.webp
│   │           ├── ghost.webp
│   │           ├── goblin.webp
│   │           ├── ice-dragon.webp
│   │           ├── ogre.webp
│   │           ├── plush-monster.webp
│   │           ├── swamp-monster.webp
│   │           └── yeti.webp
│   ├── src/
│   │   ├── adapters/
│   │   │   ├── chatAdapter.ts
│   │   │   ├── createRepository.ts
│   │   │   ├── demoAdminActions.ts
│   │   │   ├── demoCollabActions.ts
│   │   │   ├── demoCollabExtras.ts
│   │   │   ├── demoFixtures.ts
│   │   │   ├── demoMutations.ts
│   │   │   ├── demoPhaseActions.ts
│   │   │   ├── demoRepository.ts
│   │   │   ├── demoRepositoryCore.ts
│   │   │   ├── demoTaskActions.ts
│   │   │   ├── driveBridge.ts
│   │   │   ├── presenceAdapter.ts
│   │   │   ├── realtimeMerge.ts
│   │   │   ├── repository.ts
│   │   │   ├── seedBuilder.ts
│   │   │   ├── supabaseCollabHelpers.ts
│   │   │   ├── supabaseLoader.ts
│   │   │   ├── supabaseRepository.ts
│   │   │   └── supabaseRepositoryCore.ts
│   │   ├── config/
│   │   │   ├── env.ts
│   │   │   └── logger.ts
│   │   ├── domain/
│   │   │   ├── actionResult.ts
│   │   │   ├── archive.ts
│   │   │   ├── audit.ts
│   │   │   ├── avatars.ts
│   │   │   ├── bundleTemplates.ts
│   │   │   ├── calendar.ts
│   │   │   ├── chat.ts
│   │   │   ├── chatCrypto.ts
│   │   │   ├── customPalette.ts
│   │   │   ├── driveSync.ts
│   │   │   ├── driveUrl.ts
│   │   │   ├── environmentGuard.ts
│   │   │   ├── fonts.ts
│   │   │   ├── globalSearch.ts
│   │   │   ├── greetings.ts
│   │   │   ├── holidays.ts
│   │   │   ├── loginEmail.ts
│   │   │   ├── markdownBlocks.ts
│   │   │   ├── meetingFormatting.ts
│   │   │   ├── migration.ts
│   │   │   ├── notifications.ts
│   │   │   ├── pdfAnnotations.ts
│   │   │   ├── permissions.ts
│   │   │   ├── phaseDiscussions.ts
│   │   │   ├── phaseOrder.ts
│   │   │   ├── phaseState.ts
│   │   │   ├── presence.ts
│   │   │   ├── publishBundle.ts
│   │   │   ├── reports.ts
│   │   │   ├── taskLabels.ts
│   │   │   ├── types.ts
│   │   │   └── workSync.ts
│   │   ├── ui/
│   │   │   ├── components/
│   │   │   │   ├── AiBundleModal.tsx
│   │   │   │   ├── CommandPalette.tsx
│   │   │   │   ├── ConfirmDialog.tsx
│   │   │   │   ├── CustomSelect.tsx
│   │   │   │   ├── DockNav.tsx
│   │   │   │   ├── EditingConflictNotice.tsx
│   │   │   │   ├── EnvironmentBanner.tsx
│   │   │   │   ├── HolidayEffectsLayer.tsx
│   │   │   │   ├── Icons.tsx
│   │   │   │   ├── LabAmbientLayer.tsx
│   │   │   │   ├── LoginGate.tsx
│   │   │   │   ├── MarkdownContent.tsx
│   │   │   │   ├── MentionTextarea.tsx
│   │   │   │   ├── MonsterAvatarImg.tsx
│   │   │   │   ├── MonsterPickerGrid.tsx
│   │   │   │   ├── NotificationCenter.tsx
│   │   │   │   ├── PasswordUpdateModal.tsx
│   │   │   │   ├── PresenceBar.tsx
│   │   │   │   ├── ResizableSplit.tsx
│   │   │   │   ├── SegmentedControl.tsx
│   │   │   │   ├── SketchPad.tsx
│   │   │   │   ├── TeamChatDrawer.tsx
│   │   │   │   ├── TopbarGreeting.tsx
│   │   │   │   └── UiStates.tsx
│   │   │   ├── hooks/
│   │   │   │   ├── useHubApp.ts
│   │   │   │   ├── usePresence.ts
│   │   │   │   └── useTeamChat.ts
│   │   │   └── views/
│   │   │       ├── admin/
│   │   │       │   ├── AdminArchiveTab.tsx
│   │   │       │   ├── AdminEmailReportsTab.tsx
│   │   │       │   ├── AdminGreetingsTab.tsx
│   │   │       │   ├── AdminPermissionsTab.tsx
│   │   │       │   ├── AdminProjectTab.tsx
│   │   │       │   ├── AdminView.tsx
│   │   │       │   └── AdminWhitelistTab.tsx
│   │   │       ├── audit/
│   │   │       │   └── AuditView.tsx
│   │   │       ├── customize/
│   │   │       │   └── CustomizeView.tsx
│   │   │       ├── meetings/
│   │   │       │   ├── AnnouncementsPanel.tsx
│   │   │       │   ├── DiscussionsPanel.tsx
│   │   │       │   ├── MeetingNotesPanel.tsx
│   │   │       │   └── MeetingsView.tsx
│   │   │       ├── overview/
│   │   │       │   ├── AdvisorReviewCard.tsx
│   │   │       │   ├── MyFocusCard.tsx
│   │   │       │   ├── OnboardingCard.tsx
│   │   │       │   ├── OverviewCharts.tsx
│   │   │       │   ├── OverviewHeatmap.tsx
│   │   │       │   ├── OverviewRoadmap.tsx
│   │   │       │   ├── OverviewView.tsx
│   │   │       │   └── TeamResponsibilityCard.tsx
│   │   │       ├── resources/
│   │   │       │   ├── PdfJsQuotePane.tsx
│   │   │       │   ├── PdfPageCanvas.tsx
│   │   │       │   ├── PdfQuoteViewer.tsx
│   │   │       │   ├── pdfTextLayer.css
│   │   │       │   ├── ResourceNotesPanel.tsx
│   │   │       │   └── ResourcesView.tsx
│   │   │       ├── schedule/
│   │   │       │   ├── AdvisorMeetingPanel.tsx
│   │   │       │   ├── PhaseDiscussionBox.tsx
│   │   │       │   ├── PhaseExpandedBody.tsx
│   │   │       │   ├── ScheduleCalendarPanels.tsx
│   │   │       │   ├── ScheduleCreateModal.tsx
│   │   │       │   ├── scheduleEventTypes.ts
│   │   │       │   ├── ScheduleGantt.tsx
│   │   │       │   └── ScheduleView.tsx
│   │   │       └── tasks/
│   │   │           ├── InlineDueDate.tsx
│   │   │           ├── QuickAssignButton.tsx
│   │   │           ├── TaskCreateModal.tsx
│   │   │           ├── TaskInspector.tsx
│   │   │           ├── TaskKanban.tsx
│   │   │           ├── TasksView.tsx
│   │   │           └── TaskTable.tsx
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── index.html
│   ├── logger.js
│   ├── styles.css
│   ├── tokens.css
│   └── WEB.md
├── .editorconfig
├── .env.example                            # [設定範本] 環境變數清單與預設值說明
├── .gitignore                              # [版控排除] 排除依賴、機密 .env、憑證與執行期快取
├── .gitleaks.toml
├── .graphifyignore
├── .npmrc
├── .nvmrc                                  # [Node 版本釘選] nvm use 讀取
├── AGENTS.md                               # [AI 協作憲法・唯一規則來源] 所有 AI Agent 共用的開發原則與 Skills 路由
├── CHANGELOG.md                            # [版本歷史] agentctl finish --tag 合併片段並發布版本
├── CLAUDE.md                               # [Agent 轉接檔] Claude Code 入口，匯入 AGENTS.md (自動產生)
├── GEMINI.md                               # [Agent 轉接檔] Gemini CLI 入口，指向 AGENTS.md (自動產生)
├── package.json                            # [Node 設定] 版本、scripts、packageManager (pnpm 版本)
├── playwright.config.ts
├── README.md                               # [唯一 README] 專案入口、快速開始與文件索引
├── tsconfig.json
└── vite.config.ts
```
