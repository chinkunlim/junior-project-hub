/**
 * @file Static demo fixture arrays for tasks, comments, meetings, announcements, resources, and audit logs.
 */
import type {
  Announcement,
  AuditLogEntry,
  MeetingNote,
  MemberProfile,
  ResourceItem,
  Task,
  TaskComment,
} from "../domain/types.ts";

export const DEMO_TASKS_FIXTURE: readonly Task[] = [
  {
    id: "task-1", title: "完成大學部專題製作計劃書終稿與同意書",
    description: "確認研究背景、方法與預期成果格式，於 11/30 系辦截止前完成簽名與繳交。",
    status: "in_progress", priority: "high",
    assignees: ["s001@example.edu", "s006@example.edu"],
    tags: ["計劃書", "行政"], due_date: "2026-11-30", phase_id: "phase-2",
    subtasks: [
      { id: "st-1", title: "統整文獻探討與研究假設 H1–H3", done: true },
      { id: "st-2", title: "補齊系統四大區域流程圖", done: true },
      { id: "st-3", title: "收齊六位組員與指導老師簽名", done: false },
    ],
    drive_links: ["https://docs.google.com/document/d/demo-proposal-doc/edit"],
    blocked: false, blocked_reason: "", created_by: "s001@example.edu",
    created_at: "2026-11-10T09:00:00Z", updated_at: "2026-11-26T14:20:00Z",
  },
  {
    id: "task-2", title: "設計四類認知扭曲 JSON Prompt 與回覆格式",
    description: "針對讀心術、災難化、過度概化、非黑即白撰寫結構化提示詞，並加入溫度與安全約束。",
    status: "review", priority: "high", assignees: ["s001@example.edu"],
    tags: ["AI 提示詞", "系統"], due_date: "2026-12-03", phase_id: "phase-2",
    subtasks: [
      { id: "st-4", title: "定義怪獸養成 JSON Schema", done: true },
      { id: "st-5", title: "測試 10 組負向自動化思考範例", done: true },
    ],
    drive_links: ["https://github.com/ndhu-counseling/monster-factory-prompts"],
    blocked: false, blocked_reason: "", created_by: "s001@example.edu",
    created_at: "2026-11-12T10:00:00Z", updated_at: "2026-11-26T18:00:00Z",
  },
  {
    id: "task-3", title: "繪製六隻基本情緒小怪獸角色設定與視覺原型",
    description: "包含焦慮、自責、災難化、猜心、完美主義與孤單小怪獸的初始型態與重構後可愛型態。",
    status: "in_progress", priority: "high", assignees: ["s003@example.edu"],
    tags: ["UI/視覺", "怪獸圖鑑"], due_date: "2026-12-08", phase_id: "phase-2",
    subtasks: [
      { id: "st-6", title: "完成 6 隻角色剪影與色票", done: true },
      { id: "st-7", title: "製作互動卡片與轉場動效草圖", done: false },
    ],
    drive_links: ["https://docs.google.com/presentation/d/demo-monster-slides/edit"],
    blocked: false, blocked_reason: "", created_by: "s003@example.edu",
    created_at: "2026-11-14T11:00:00Z", updated_at: "2026-11-27T08:30:00Z",
  },
  {
    id: "task-4", title: "確認 SSCS 短版與 UES 短版繁體中文授權",
    description: "聯繫翻譯學者確認量表授權條件並整理施測指導語。",
    status: "in_progress", priority: "high", assignees: ["s002@example.edu"],
    tags: ["文獻", "量表"], due_date: "2026-11-28", phase_id: "phase-2",
    subtasks: [
      { id: "st-8", title: "寄出 SSCS 短版中文授權詢問信", done: true },
      { id: "st-9", title: "比對 UES-SF 中文項目語意效度", done: false },
    ],
    drive_links: ["https://docs.google.com/spreadsheets/d/demo-scales-sheet/edit"],
    blocked: true, blocked_reason: "等待原作者回信確認非營利學術授權條款", created_by: "s002@example.edu",
    created_at: "2026-11-11T09:30:00Z", updated_at: "2026-11-25T16:10:00Z",
  },
  {
    id: "task-5", title: "規劃雙重危機字詞偵測與轉介畫面",
    description: "當使用者輸入自傷或高風險字詞時立即中斷 AI 生成，顯示校內諮商中心與 1925/1995/1980 求助資源。",
    status: "todo", priority: "high", assignees: ["s001@example.edu", "s005@example.edu"],
    tags: ["倫理安全", "系統"], due_date: "2026-12-03", phase_id: "phase-2",
    subtasks: [
      { id: "st-10", title: "建立危機關鍵字與語意判斷規則", done: false },
      { id: "st-11", title: "撰寫安全轉介文案送老師審閱", done: false },
    ],
    drive_links: [], blocked: false, blocked_reason: "", created_by: "s001@example.edu",
    created_at: "2026-11-18T10:00:00Z", updated_at: "2026-11-24T12:00:00Z",
  },
  {
    id: "task-6", title: "備齊研究倫理審查（IRB）送件與知情同意書",
    description: "彙整研究計畫摘要、招募海報、知情同意書與資料去識別化聲明。",
    status: "todo", priority: "medium", assignees: ["s004@example.edu"],
    tags: ["IRB", "行政"], due_date: "2026-12-20", phase_id: "phase-2",
    subtasks: [{ id: "st-12", title: "套用東華大學 IRB 知情同意書最新範本", done: false }],
    drive_links: [], blocked: false, blocked_reason: "", created_by: "s004@example.edu",
    created_at: "2026-11-19T14:00:00Z", updated_at: "2026-11-23T11:00:00Z",
  },
  {
    id: "task-7", title: "設計 40 分鐘個別施測流程與半結構訪談大綱",
    description: "細化前測、系統體驗 15 分鐘、後測與訪談提問腳本。",
    status: "todo", priority: "medium", assignees: ["s005@example.edu"],
    tags: ["施測", "質性"], due_date: "2026-12-28", phase_id: "phase-3",
    subtasks: [], drive_links: [], blocked: false, blocked_reason: "", created_by: "s005@example.edu",
    created_at: "2026-11-20T09:00:00Z", updated_at: "2026-11-20T09:00:00Z",
  },
  {
    id: "task-8", title: "整理老師確認會議 8 項決策簡報頁",
    description: "把對照組、IRB 主持人、AI 資料不訓練政策等 8 項問題整理為 1 頁決策表。",
    status: "review", priority: "high", assignees: ["s001@example.edu", "s006@example.edu"],
    tags: ["Meeting", "簡報"], due_date: "2026-11-29", phase_id: "phase-2",
    subtasks: [{ id: "st-13", title: "列出對照組樣本數影響比較", done: true }],
    drive_links: [], blocked: false, blocked_reason: "", created_by: "s001@example.edu",
    created_at: "2026-11-22T15:00:00Z", updated_at: "2026-11-27T09:00:00Z",
  },
  {
    id: "task-9", title: "完成情緒調節與外化文獻探討初稿",
    description: "整合 White & Epston 敘事治療外化概念與生成式 AI 心理介入實證研究。",
    status: "done", priority: "high", assignees: ["s002@example.edu"],
    tags: ["文獻"], due_date: "2026-10-28", phase_id: "phase-1",
    subtasks: [], drive_links: [], blocked: false, blocked_reason: "", created_by: "s002@example.edu",
    created_at: "2026-10-05T09:00:00Z", updated_at: "2026-10-28T17:00:00Z",
  },
  {
    id: "task-10", title: "聚焦四類認知扭曲定義與操作型範例",
    description: "確定讀心術、災難化、過度概化、非黑即白的系統分類指標。",
    status: "done", priority: "medium", assignees: ["s006@example.edu"],
    tags: ["文獻", "分類"], due_date: "2026-10-31", phase_id: "phase-1",
    subtasks: [], drive_links: [], blocked: false, blocked_reason: "", created_by: "s006@example.edu",
    created_at: "2026-10-12T10:00:00Z", updated_at: "2026-10-31T16:00:00Z",
  },
  {
    id: "task-11", title: "確立研究主題與 H1–H3 研究假設",
    description: "定義自我慈悲、認知重評與使用者投入度之測量指標。",
    status: "done", priority: "high", assignees: ["s001@example.edu"],
    tags: ["研究設計"], due_date: "2026-10-20", phase_id: "phase-1",
    subtasks: [], drive_links: [], blocked: false, blocked_reason: "", created_by: "s001@example.edu",
    created_at: "2026-09-20T09:00:00Z", updated_at: "2026-10-20T18:00:00Z",
  },
  {
    id: "task-12", title: "建立大三專題團隊協作中心與檔案規範",
    description: "初始化團隊協作平台、命名規則與 Google Drive 分類架構。",
    status: "done", priority: "low", assignees: ["s001@example.edu", "s004@example.edu"],
    tags: ["協作"], due_date: "2026-11-25", phase_id: "phase-2",
    subtasks: [], drive_links: [], blocked: false, blocked_reason: "", created_by: "s001@example.edu",
    created_at: "2026-11-01T10:00:00Z", updated_at: "2026-11-24T20:00:00Z",
  },
];

export const DEMO_COMMENTS_FIXTURE: readonly TaskComment[] = [
  {
    id: "cmt-1", task_id: "task-1", author_email: "s006@example.edu", author_name: "周小晴",
    body: "@小明 研究方法與 APA 參考文獻我已經校對完成，只差最後一頁簽名欄。",
    mentions: ["s001@example.edu"], attachment_url: "", created_at: "2026-11-26T15:00:00Z",
  },
  {
    id: "cmt-2", task_id: "task-3", author_email: "s001@example.edu", author_name: "王小明",
    body: "@小美 災難化小怪獸的造型超有記憶點，建議重構區加上色調柔化動畫！",
    mentions: ["s003@example.edu"], attachment_url: "", created_at: "2026-11-27T09:15:00Z",
  },
];

export const DEMO_MEETINGS_FIXTURE: readonly MeetingNote[] = [
  {
    id: "meet-1", meeting_type: "advisor", title: "研究主題定案與四類認知扭曲對焦",
    meeting_date: "2026-10-22", attendees: ["王小明", "陳小華", "周小晴", "黃老師"],
    summary: "確定聚焦大學生常見四類認知扭曲，並以敘事外化作為核心心理機制。",
    advisor_feedback: "外化後必須保留「認知重構區」引導反思，避免只停留在生成可愛圖像。",
    related_event_id: null,
    action_items: [
      { id: "mai-1", title: "完成外化介入與 AI 心理支持文獻摘要", assignee_email: "s002@example.edu", due_date: "2026-10-28", converted_task_id: "task-9" },
    ],
    created_by: "s001@example.edu", created_at: "2026-10-22T16:30:00Z",
  },
  {
    id: "meet-2", meeting_type: "team", title: "組內週會 #4：系統四大區域流程分工",
    meeting_date: "2026-11-08", attendees: ["王小明", "陳小華", "李小美", "張小芸", "吳小安", "周小晴"],
    summary: "確立事件選擇 → 怪獸養成 → 認知重構 → 怪獸收容四區操作時間分配。",
    advisor_feedback: "", related_event_id: null,
    action_items: [
      { id: "mai-2", title: "建立 6 隻基本怪獸色彩與造型草圖", assignee_email: "s003@example.edu", due_date: "2026-12-08", converted_task_id: "task-3" },
    ],
    created_by: "s001@example.edu", created_at: "2026-11-08T21:00:00Z",
  },
  {
    id: "meet-3", meeting_type: "team", title: "組內週會 #5：IRB 倫理風險與轉介流程檢核",
    meeting_date: "2026-11-18", attendees: ["王小明", "張小芸", "吳小安"],
    summary: "討論施測過程中若出現危機想法之雙重偵測機制與錄音去識別化作法。",
    advisor_feedback: "", related_event_id: null,
    action_items: [
      { id: "mai-3", title: "撰寫雙重危機字詞轉介畫面規格", assignee_email: "s001@example.edu", due_date: "2026-12-03", converted_task_id: "task-5" },
    ],
    created_by: "s004@example.edu", created_at: "2026-11-18T20:15:00Z",
  },
  {
    id: "meet-4", meeting_type: "advisor", title: "計劃書終稿前重點確認與 8 項議題彙整",
    meeting_date: "2026-11-25", attendees: ["王小明", "陳小華", "李小美", "張小芸", "吳小安", "周小晴", "黃老師"],
    summary: "彙整待老師 12/03 會議拍板的 8 項研究設計決策，準備 11/30 繳交計劃書。",
    advisor_feedback: "11/30 先完成系辦計劃書與報名表，12/03 再逐條確認實驗對照組與量表授權。",
    related_event_id: "evt-adv-1",
    action_items: [
      { id: "mai-4", title: "收齊老師確認會 8 項決策比較表", assignee_email: "s006@example.edu", due_date: "2026-11-29", converted_task_id: null },
    ],
    created_by: "s001@example.edu", created_at: "2026-11-25T17:00:00Z",
  },
];

export const DEMO_ANNOUNCEMENTS_FIXTURE: readonly Announcement[] = [
  {
    id: "ann-1", title: "11/30 專題計劃書與報名表繳交提醒",
    body: "請各位組員在 11/29 20:00 前確認各自負責段落與簽名欄位，週一統一送交諮臨系辦。",
    category: "重要期限", is_pinned: true, author_email: "s001@example.edu",
    author_name: "王小明", created_at: "2026-11-26T10:00:00Z",
  },
  {
    id: "ann-2", title: "12/03 黃老師確認會議議程已上線",
    body: "8 項待老師確認決策已同步整理於「會議與公告 → 獨立討論區」，歡迎先補充意見。",
    category: "老師 Meeting", is_pinned: false, author_email: "s001@example.edu",
    author_name: "王小明", created_at: "2026-11-25T18:30:00Z",
  },
  {
    id: "ann-3", title: "Google Drive 檔案命名與去識別化規則",
    body: "上傳任何前導測試紀錄前，請務必改為參與者代碼（P01–P40），勿含真實姓名或學號。",
    category: "研究倫理", is_pinned: false, author_email: "s004@example.edu",
    author_name: "張小芸", created_at: "2026-11-22T14:00:00Z",
  },
];

export const DEMO_RESOURCES_FIXTURE: readonly ResourceItem[] = [
  {
    id: "res-1", title: "大學部專題製作計劃書（共編主檔）", category: "docs",
    url: "https://docs.google.com/document/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit",
    description: "包含研究動機、方法、時間表與參考文獻之主要 Google Docs 檔案。", source: "manual",
    added_by: "s001@example.edu", updated_at: "2026-11-26T16:00:00Z",
  },
  {
    id: "res-2", title: "怪獸視覺風格與四區介面簡報", category: "slides",
    url: "https://docs.google.com/presentation/d/1EBL2-demo-monster-deck/edit",
    description: "六隻基本小怪獸草圖與記憶重構區互動流程簡報。", source: "manual",
    added_by: "s003@example.edu", updated_at: "2026-11-26T11:20:00Z",
  },
  {
    id: "res-3", title: "文獻矩陣與 SSCS / UES 量表授權追蹤表", category: "sheets",
    url: "https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit",
    description: "整理 32 篇心理介入與外化相關文獻與量表中文版信效度來源。", source: "manual",
    added_by: "s002@example.edu", updated_at: "2026-11-24T19:40:00Z",
  },
  {
    id: "res-4", title: "IRB 送審知情同意書範本 (PDF)", category: "pdf",
    url: "https://drive.google.com/file/d/1DemoIrbConsentPdf/view",
    description: "東華大學研究倫理審查委員會最新版知情同意書格式。", source: "manual",
    added_by: "s004@example.edu", updated_at: "2026-11-21T13:10:00Z",
  },
  {
    id: "res-5", title: "Junior Project Hub & AI Prompt Repository", category: "github",
    url: "https://github.com/ndhu-counseling/junior-project-hub",
    description: "GitHub 原始碼倉庫、JSON Prompt 範本與協作工具。", source: "github",
    added_by: "s001@example.edu", updated_at: "2026-11-27T09:00:00Z",
  },
];

const AUDIT_SPECS: ReadonlyArray<readonly [number, number, string, string, string, string, string]> = [
  [0, 0, "tasks", "status_change", "task-2", "設計四類認知扭曲 JSON Prompt", "將狀態由 in_progress 調整為 review"],
  [0, 2, "tasks", "update", "task-3", "繪製六隻基本情緒小怪獸角色設定", "更新怪獸互動轉場草圖說明"],
  [1, 5, "announcements", "create", "ann-1", "11/30 專題計劃書與報名表繳交提醒", "發佈置頂公告並觸發全員通知"],
  [1, 1, "tasks", "update", "task-1", "完成大學部專題製作計劃書終稿", "陳小華與周小晴完成文獻格式校對"],
  [2, 0, "meetings", "create", "meet-4", "計劃書終稿前重點確認", "歸檔 11/25 會議紀錄並同步老師回饋"],
  [2, 1, "tasks", "update", "task-4", "確認 SSCS / UES 授權", "標記等待原作者授權回覆"],
  [3, 4, "tasks", "create", "task-7", "設計 40 分鐘個別施測流程", "建立前導與正式施測步驟任務"],
  [4, 3, "resources", "create", "res-4", "IRB 送審知情同意書範本", "上傳 IRB 範本連結至 Drive 資源庫"],
  [5, 2, "resources", "create", "res-2", "怪獸視覺風格與四區介面簡報", "更新六隻小怪獸配色表 v2"],
  [6, 0, "discussions", "create", "disc-1", "待與黃老師確認的 8 項決策", "建立 8 項跨任務待確認議題清單"],
  [7, 5, "tasks", "status_change", "task-10", "聚焦四類認知扭曲定義", "完成文獻定義並更新為 done"],
  [8, 1, "tasks", "status_change", "task-9", "完成情緒調節與外化文獻探討初稿", "完成階段一文獻初稿並標記 done"],
  [9, 0, "phases", "check_item", "p1-3", "聚焦四類認知扭曲並完成初稿", "周小晴勾選完成階段一細項"],
  [11, 4, "tasks", "assign", "task-5", "規劃雙重危機字詞偵測", "新增小安為協同負責人"],
  [13, 3, "announcements", "create", "ann-3", "Google Drive 檔案命名與去識別化規則", "提醒全體組員測試資料去識別化"],
  [15, 2, "tasks", "update", "task-3", "怪獸視覺風格原型", "補充 6 隻小怪獸表情關鍵影格"],
  [17, 0, "settings", "update", "project_settings", "專案基本設定", "設定專案全期 2026-09-01 至 2027-06-05"],
  [19, 1, "resources", "create", "res-3", "文獻矩陣與量表授權追蹤表", "新增 32 篇文獻 Google Sheets 連結"],
  [21, 5, "tasks", "update", "task-1", "專題製作計劃書", "補齊統計方法 t-test 與 Wilcoxon 段落"],
  [23, 0, "team", "permission_change", "role_templates", "角色預設權限模板", "初始化 Admin / Member / Advisor 權限矩陣"],
  [25, 0, "phases", "check_item", "p1-1", "擬訂研究主題與四項研究問題", "王小明完成階段一細項"],
  [27, 0, "auth", "login", "s001@example.edu", "白名單登入驗證", "初始化《腦中的小怪獸製造所》工作區"],
];

/**
 * Build 22 realistic Audit Log entries across the past 4 weeks for heatmap & charts.
 * @param members Member profile array.
 * @returns AuditLogEntry list ordered newest-first.
 */
export function buildDemoAuditLogs(members: readonly MemberProfile[]): AuditLogEntry[] {
  const baseMs = Date.parse("2026-11-27T11:30:00+08:00");
  return AUDIT_SPECS.map(([daysAgo, memberIdx, mod, act, targetId, targetTitle, summary], idx) => {
    const actor = members[memberIdx % members.length];
    const ts = new Date(baseMs - daysAgo * 86_400_000 - idx * 600_000).toISOString();
    return {
      id: `audit-seed-${idx + 1}`,
      created_at: ts,
      actor_email: actor.email,
      actor_name: actor.display_name,
      module: mod,
      action: act,
      target_id: targetId,
      target_title: targetTitle,
      before_data: act === "status_change" ? { status: "in_progress" } : null,
      after_data: act === "status_change" ? { status: targetId === "task-2" ? "review" : "done" } : { summary },
      summary,
    };
  });
}
