-- =============================================================================
-- Junior Project Hub — Idempotent Seed Data (《腦中的小怪獸製造所》)
-- Every INSERT uses ON CONFLICT DO NOTHING so re-running never overwrites live admin data.
-- =============================================================================

INSERT INTO public.project_settings (
  id, title, subtitle, english_title, department, advisor_name, advisor_email,
  project_start_date, project_end_date, report_due_date, greeting_templates, daily_quotes
) VALUES (
  'singleton',
  '腦中的小怪獸製造所',
  '以生成式 AI 外化負向想法促進情緒調節之前導性研究',
  'Monster Factory of the Mind: A Feasibility Study of Externalizing Negative Thoughts with Generative AI to Support Emotion Regulation',
  '國立東華大學諮商與臨床心理學系',
  '黃老師',
  '',
  '2026-09-01',
  '2027-06-05',
  '2027-04-30',
  '{"morning":"早安，{{nickname}}。今天想先推進哪一個階段的進度？","afternoon":"午安，{{nickname}}。看看本週待辦與小怪獸研究的新動態吧。","evening":"晚安，{{nickname}}。辛苦了，記得喝口水再整理今天的收穫。"}'::jsonb,
  '{"enabled":true,"date_specials":{"2026-11-30":"今天是計劃書繳交日！先把文件送出去，晚上的鹹酥雞吃起來特別香。","2027-01-05":"IRB 送審日：我們和倫理審查之間，只差按下送出的那一根手指頭。","2027-02-15":"系統版本凍結日：從今天起提示詞不准再手癢亂改，讓小怪獸安心上班。","2027-03-31":"40 位同學施測關門日！每位參與者都是幫我們把 p 值推向美好的貴人。","2027-04-30":"專題報告繳交日！把最後一個句點打完，今天你就是全系最帥的學者。"},"pool":["拖延症說它明天一定會幫你寫，但昨天它也是這樣說的；先開檔案打五分鐘就好！","腦中的小怪獸很愛加班，但你今天把這一項勾完就可以準時下班。","完美的初稿不存在，但準時交出去的初稿會自己發光。"]}'::jsonb
) ON CONFLICT (id) DO NOTHING;

INSERT INTO public.role_templates (role, label, permissions) VALUES
  ('admin', 'Admin 隊長 / 管理者', '{"tasks.create":true,"tasks.edit_own":true,"tasks.edit_any":true,"tasks.delete":true,"tasks.assign":true,"announcements.create":true,"announcements.pin_or_delete_any":true,"schedule.manage":true,"meetings.manage":true,"resources.manage":true,"audit.view_all":true,"audit.export":true,"team.manage_permissions":true,"settings.manage":true}'::jsonb),
  ('member', 'Member 團隊組員', '{"tasks.create":true,"tasks.edit_own":true,"tasks.edit_any":true,"tasks.delete":false,"tasks.assign":true,"announcements.create":true,"announcements.pin_or_delete_any":false,"schedule.manage":true,"meetings.manage":true,"resources.manage":true,"audit.view_all":true,"audit.export":false,"team.manage_permissions":false,"settings.manage":false}'::jsonb),
  ('advisor', 'Advisor 指導老師（檢視與建議）', '{"tasks.create":false,"tasks.edit_own":false,"tasks.edit_any":false,"tasks.delete":false,"tasks.assign":false,"announcements.create":false,"announcements.pin_or_delete_any":false,"schedule.manage":true,"meetings.manage":true,"resources.manage":false,"audit.view_all":true,"audit.export":false,"team.manage_permissions":false,"settings.manage":false}'::jsonb)
ON CONFLICT (role) DO NOTHING;

INSERT INTO public.email_automation_settings (
  id, enabled, sender_name, template_body
) VALUES (
  'singleton',
  true,
  '小怪獸專題協作中心',
  '{{member_name}} 您好：任務「{{task_title}}」將於 {{due_date}} 到期，請登入工作區更新進度。'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO public.report_automation_settings (id, daily_digest, weekly_report) VALUES (
  'singleton',
  '{"enabled":true,"time_local":"21:00","recipient_mode":"all_members","sections":["weekly_todos","blocked_and_overdue","daily_quote"]}'::jsonb,
  '{"enabled":true,"time_local":"09:00","day_of_week":5,"recipient_mode":"members_and_advisor","sections":["weekly_todos","phase_progress","weekly_completed","blocked_and_overdue","member_contributions","next_advisor_meeting","daily_quote"]}'::jsonb
) ON CONFLICT (id) DO NOTHING;

INSERT INTO public.allowed_emails (email, student_id, display_name, nickname, default_role, responsibility, is_active) VALUES
  ('s001@example.edu', 'S001', '王小明', '小明', 'admin', '計畫統籌、研究設計、系統開發與 AI 提示設計', true),
  ('s002@example.edu', 'S002', '陳小華', '小華', 'member', '文獻探討、量表中文版與授權確認', true),
  ('s003@example.edu', 'S003', '李小美', '小美', 'member', '怪獸視覺風格與介面設計、使用者測試', true),
  ('s004@example.edu', 'S004', '張小芸', '小芸', 'member', '倫理審查文件、參與者招募、海報製作', true),
  ('s005@example.edu', 'S005', '吳小安', '小安', 'member', '施測與訪談流程規劃、前導測試、質性編碼', true),
  ('s006@example.edu', 'S006', '周小晴', '小晴', 'member', '文獻整理、資料分析、報告統整', true)
ON CONFLICT (email) DO NOTHING;

INSERT INTO public.member_profiles (email, display_name, nickname, role, responsibility, permissions, is_active)
SELECT a.email, a.display_name, a.nickname, a.default_role, a.responsibility, rt.permissions, a.is_active
FROM public.allowed_emails a
JOIN public.role_templates rt ON rt.role = a.default_role
ON CONFLICT (email) DO NOTHING;

INSERT INTO public.phases (id, order_index, title, start_date, end_date, deliverables) VALUES
  ('phase-1', 1, '階段一：研究構想與文獻探討', '2026-09-01', '2026-10-31', ARRAY['研究架構','文獻探討初稿']),
  ('phase-2', 2, '階段二：計劃書撰寫與系統開發', '2026-11-01', '2026-12-31', ARRAY['專題計劃書','系統雛形','研究工具','倫理審查送件資料']),
  ('phase-3', 3, '階段三：倫理審查與前導測試', '2027-01-01', '2027-02-15', ARRAY['倫理審查通過證明','修正並凍結版系統']),
  ('phase-4', 4, '階段四：招募與正式施測（N = 40）', '2027-02-20', '2027-03-31', ARRAY['前後測資料','訪談逐字稿','系統去識別化紀錄']),
  ('phase-5', 5, '階段五：資料分析', '2027-03-25', '2027-04-12', ARRAY['量化統計分析結果','質性主題編碼表','統計圖表']),
  ('phase-6', 6, '階段六：報告撰寫、繳交與成果發表', '2027-04-08', '2027-06-05', ARRAY['專題研究報告','成果發表海報','系統展示版'])
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.phase_checklists (id, phase_id, title, owner_email, completed, completed_by, completed_at) VALUES
  ('p1-1', 'phase-1', '擬訂研究主題與四項研究問題（H1–H3 與質性探索）', 's001@example.edu', true, '王小明', '2026-10-20'),
  ('p1-2', 'phase-1', '彙整認知扭曲、情緒調節、外化與 AI 心理介入相關文獻', 's002@example.edu', true, '陳小華', '2026-10-28'),
  ('p1-3', 'phase-1', '聚焦讀心術、災難化、過度概化、非黑即白四類認知扭曲並完成初稿', 's006@example.edu', true, '周小晴', '2026-10-31'),
  ('p2-1', 'phase-2', '完成大學部專題製作計劃書、報名表與著作使用同意書（11/30 截止）', 's001@example.edu', false, NULL, NULL),
  ('p2-2', 'phase-2', '設計系統四大區域流程（事件選擇、怪獸養成、認知重構、怪獸收容）與 JSON Prompt', 's001@example.edu', false, NULL, NULL),
  ('p2-3', 'phase-2', '建立六隻基本怪獸視覺風格與互動介面原型', 's003@example.edu', false, NULL, NULL),
  ('p2-4', 'phase-2', '規劃雙重危機字詞偵測與轉介畫面（校內諮商中心 / 1925 / 1995 / 1980）', 's001@example.edu', false, NULL, NULL),
  ('p2-5', 'phase-2', '確認 SSCS 狀態自我慈悲與 UES 使用者經驗量表中文版與授權', 's002@example.edu', false, NULL, NULL),
  ('p2-6', 'phase-2', '備齊研究倫理審查送件文件與知情同意書', 's004@example.edu', false, NULL, NULL),
  ('p3-1', 'phase-3', '1 月初正式送出研究倫理審查', 's004@example.edu', false, NULL, NULL),
  ('p3-2', 'phase-3', '請指導老師審閱系統提示詞與安全規則並凍結系統版本', 's001@example.edu', false, NULL, NULL),
  ('p3-3', 'phase-3', '邀請 3–5 名同學進行可用性前導測試並記錄修正介面與流程時間', 's005@example.edu', false, NULL, NULL),
  ('p4-1', 'phase-4', '開學後公開招募東華大學 18 歲以上在學學生 40 名（排除助教修課學生）', 's004@example.edu', false, NULL, NULL),
  ('p4-2', 'phase-4', '完成 40 人次單次 40 分鐘個別施測（前測 → 系統體驗 → 後測 → 半結構訪談）', 's005@example.edu', false, NULL, NULL),
  ('p4-3', 'phase-4', '訪談錄音逐字稿同步轉錄並去識別化後刪除錄音檔', 's005@example.edu', false, NULL, NULL),
  ('p5-1', 'phase-5', '量化分析：成對樣本 t 檢定 / Wilcoxon 符號等級檢定與 Cohen''s d', 's006@example.edu', false, NULL, NULL),
  ('p5-2', 'phase-5', '系統紀錄統計：怪獸類型分布、認知扭曲分布與各區停留時間', 's001@example.edu', false, NULL, NULL),
  ('p5-3', 'phase-5', '質性訪談逐字稿主題分析（Braun & Clarke, 2006）雙人編碼', 's005@example.edu', false, NULL, NULL),
  ('p6-1', 'phase-6', '撰寫研究結果與討論、APA 第 7 版文獻校對並於 4/30 前繳交報告', 's006@example.edu', false, NULL, NULL),
  ('p6-2', 'phase-6', '製作成果發表海報與去識別化「怪獸圖鑑」展示資料', 's004@example.edu', false, NULL, NULL),
  ('p6-3', 'phase-6', '準備成果發表週系統現場展示版（示範情境、不保存觀眾輸入）', 's003@example.edu', false, NULL, NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.schedule_events (id, event_type, title, start_at, end_at, location_or_meet, agenda, checklist) VALUES
  ('evt-m1', 'milestone', '報名表與專題計劃書繳交截止', '2026-11-30T17:00:00+08:00', '2026-11-30T17:00:00+08:00', '諮臨系辦', '', '[]'::jsonb),
  ('evt-adv-1', 'advisor_meeting', '指導老師確認會議：研究設計與 IRB 送審前定案', '2026-12-03T14:00:00+08:00', '2026-12-03T15:00:00+08:00', '黃老師研究室', '確認與指導老師討論之 8 項研究設計、量表授權與 AI 提示詞界線。', '[{"id":"ac-1","title":"是否加入「文字重構」對照組（樣本數由 40 增為雙倍）","done":false},{"id":"ac-2","title":"確認計畫主持人與研究倫理審查（IRB）送審單位與時程","done":false},{"id":"ac-3","title":"確認 SSCS 短版與 UES 短版中文版來源與使用授權","done":false},{"id":"ac-4","title":"確定預計投稿之研討會或期刊目標","done":false},{"id":"ac-5","title":"確認招募範圍限定 18 歲以上大學生","done":false},{"id":"ac-6","title":"確認使用的 AI 服務廠商、費用分攤與不訓練資料政策","done":false},{"id":"ac-7","title":"確認展區保留「記憶重構區」而論文統一稱「認知重構」","done":false},{"id":"ac-8","title":"請老師審閱系統提示詞與危機安全規則後凍結版本","done":false}]'::jsonb),
  ('evt-m2', 'milestone', '研究倫理審查（IRB）送件', '2027-01-05T12:00:00+08:00', '2027-01-05T12:00:00+08:00', '線上審查系統', '', '[]'::jsonb),
  ('evt-m3', 'milestone', '前導測試完成與系統版本凍結', '2027-02-15T18:00:00+08:00', '2027-02-15T18:00:00+08:00', '專題協作中心', '', '[]'::jsonb),
  ('evt-m4', 'milestone', '完成 40 名參與者正式施測與訪談', '2027-03-31T18:00:00+08:00', '2027-03-31T18:00:00+08:00', '東華大學施測室', '', '[]'::jsonb),
  ('evt-m5', 'milestone', '專題研究報告正式繳交截止', '2027-04-30T17:00:00+08:00', '2027-04-30T17:00:00+08:00', '諮臨系辦', '', '[]'::jsonb),
  ('evt-m6', 'milestone', '系上成果發表週（海報＋系統展示）', '2027-06-01T09:00:00+08:00', '2027-06-05T17:00:00+08:00', '國立東華大學', '', '[]'::jsonb)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.discussions (id, title, author_email, status, items) VALUES (
  'disc-1',
  '待與黃老師確認的 8 項研究與系統決策',
  's001@example.edu',
  'open',
  '["是否加入「文字重構」對照組（影響樣本數與倫理審查內容）","計畫主持人人選與 IRB 送審單位及費用","SSCS 短版與 UES 短版中文版授權確認","預計投稿之研討會或期刊目標","招募限定 18 歲以上大學生","AI 服務廠商、經費與 API 資料保存政策","展區名稱「記憶重構區」與論文用語「認知重構」一致性","系統提示詞與安全規則審閱後凍結版本"]'::jsonb
) ON CONFLICT (id) DO NOTHING;
