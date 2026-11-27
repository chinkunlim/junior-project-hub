/**
 * @file Pre-built AI Bundle templates, ready-to-copy AI System Prompt, and guided form-to-JSON builder.
 */

export interface BundleTemplateItem {
  readonly id: "weekly_meeting" | "advisor_feedback" | "announcement_resources" | "full_bundle";
  readonly label: string;
  readonly description: string;
  readonly jsonText: string;
}

export interface BundleWizardInput {
  readonly bundleTitle: string;
  readonly announcementTitle?: string;
  readonly announcementBody?: string;
  readonly announcementPinned?: boolean;
  readonly meetingTitle?: string;
  readonly meetingType?: "team" | "advisor";
  readonly meetingSummary?: string;
  readonly taskLines?: string;
  readonly phaseId?: string | null;
  readonly priority?: "high" | "medium" | "low";
  readonly assignees?: readonly string[];
  readonly discussionTitle?: string;
  readonly resourceTitle?: string;
  readonly resourceUrl?: string;
}

export const AI_BUNDLE_SYSTEM_PROMPT = `請將以下會議逐字稿／對話／分工內容，整理成《腦中的小怪獸製造所》專用的 AI 批次發佈 JSON（嚴禁加入多餘說明文字，只輸出合法 JSON 物件）：

{
  "bundle_title": "本週彙整主題名稱",
  "source": "antigravity",
  "announcements": [
    { "title": "公告標題", "body": "公告詳細內容", "category": "一般通知", "is_pinned": false }
  ],
  "meeting_notes": [
    {
      "meeting_type": "team | advisor",
      "title": "會議標題",
      "meeting_date": "YYYY-MM-DD",
      "attendees": ["成員姓名"],
      "summary": "討論摘要與決議重點",
      "advisor_feedback": "指導老師回饋（無則留空）",
      "action_items": [{ "title": "行動項目", "assignee_email": "", "due_date": "YYYY-MM-DD" }]
    }
  ],
  "tasks": [
    { "title": "任務名稱", "description": "任務說明", "priority": "high | medium | low", "due_date": "YYYY-MM-DD", "phase_id": null, "tags": ["AI彙整"] }
  ],
  "discussions": [
    { "title": "待討論議題", "items": ["決策選項 A", "決策選項 B"], "phase_id": null }
  ],
  "resources": [
    { "title": "資源名稱", "url": "https://drive.google.com/...", "description": "資源說明" }
  ]
}
注意：若某個分類本次無內容，請省略該鍵或留空陣列 []；所有 URL 必須為 http:// 或 https:// 開頭。`;

export const BUNDLE_TEMPLATES: readonly BundleTemplateItem[] = [
  {
    id: "weekly_meeting",
    label: "週會紀錄＋分工任務",
    description: "最常用組合：1 份組內週會紀錄 + 多張待辦任務 + 1 則通知公告",
    jsonText: JSON.stringify({
      bundle_title: "第 12 週組內週會整理包",
      source: "antigravity",
      announcements: [{ title: "本週實驗記錄繳交提醒", body: "請於週五 22:00 前完成測試截圖上傳與任務回報。", category: "週會通知", is_pinned: false }],
      meeting_notes: [{ meeting_type: "team", title: "第 12 週進度同步與前後端整合討論", meeting_date: "2026-11-27", attendees: ["小明", "組員群"], summary: "確認任務檢查器、階段討論串與資料備份流程定案。", action_items: [{ title: "補齊模型延遲測試報告", assignee_email: "", due_date: "2026-12-03" }] }],
      tasks: [
        { title: "補齊模型延遲測試報告", description: "記錄本機與雲端推論時間比較。", priority: "high", due_date: "2026-12-03", tags: ["週會待辦"] },
        { title: "整理使用者測試問卷草稿", description: "預計下週三課堂前定稿。", priority: "medium", due_date: "2026-12-04", tags: ["週會待辦"] },
      ],
    }, null, 2),
  },
  {
    id: "advisor_feedback",
    label: "老師回饋＋階段調整",
    description: "指導老師 Meeting 後快速同步老師意見、階段狀態與待確認討論",
    jsonText: JSON.stringify({
      bundle_title: "指導老師第 3 次期中指導回饋",
      source: "antigravity",
      meeting_notes: [{ meeting_type: "advisor", title: "期中評量前導師建議彙整", meeting_date: "2026-11-27", attendees: ["黃老師", "全體組員"], summary: "加強臨床倫理匿名化與訪談紀錄防呆說明。", advisor_feedback: "建議於階段三補充提示詞版控與風險揭露。", action_items: [] }],
      phase_updates: [{ phase_id: "phase-3", started_early: true }],
      tasks: [{ title: "撰寫臨床倫理與匿名化檢核表", priority: "high", due_date: "2026-12-05", phase_id: "phase-3", tags: ["老師交代"] }],
      discussions: [{ title: "小怪獸生成提示詞倫理邊界規範", items: ["是否全面禁用敏感誘導詞彙？", "是否加入老師審閱簽核步驟？"], phase_id: "phase-3" }],
    }, null, 2),
  },
  {
    id: "announcement_resources",
    label: "置頂公告＋Drive 資源",
    description: "快速發佈重要置頂公告並批次收錄 Google Drive / 參考文獻連結",
    jsonText: JSON.stringify({
      bundle_title: "期中簡報模板與文獻資源彙整",
      source: "antigravity",
      announcements: [{ title: "期中簡報模板已更新，請統一使用 V3", body: "所有組員請自 Drive 資源庫下載最新 V3 簡報底稿。", category: "重要公告", is_pinned: true }],
      resources: [
        { title: "腦中的小怪獸期中簡報 V3", url: "https://docs.google.com/presentation/d/demo-v3/edit", description: "統一封面與系統架構圖模板" },
        { title: "專題測試設計文獻資料夾", url: "https://drive.google.com/drive/folders/demo-refs", description: "HCI 與心理諮商輔助系統參考文獻" },
      ],
    }, null, 2),
  },
  {
    id: "full_bundle",
    label: "完整全類型範本",
    description: "涵蓋公告、會議、任務、階段、討論、資源與行程的完整參考包",
    jsonText: JSON.stringify({
      bundle_title: "全模組綜合整理範例包",
      source: "antigravity",
      announcements: [{ title: "全模組演練公告", body: "示範單一 JSON 同時建立各類型資料。", category: "一般通知", is_pinned: false }],
      meeting_notes: [{ meeting_type: "team", title: "綜合同步會", meeting_date: "2026-11-27", attendees: ["全體組員"], summary: "演練全模組資料連動。" }],
      tasks: [{ title: "完成使用者情境演練清單", priority: "medium", due_date: "2026-12-06", tags: ["演練"] }],
      phase_updates: [{ phase_id: "phase-2", blocked: false, blocked_reason: "" }],
      discussions: [{ title: "展示順序與講者分配", items: ["由系統組先展示雙模式或情境組先開場？"] }],
      resources: [{ title: "專案系統架構簡圖", url: "https://drive.google.com/file/d/demo-arch/view", description: "匯報用系統圖" }],
      schedule_events: [{ event_type: "milestone", title: "專題內部驗收彩排", start_at: "2026-12-10T14:00:00+08:00", end_at: "2026-12-10T16:00:00+08:00", location_or_meet: "線上 Google Meet" }],
    }, null, 2),
  },
];

/**
 * Convert simple guided wizard form inputs into a validated AI Publish Bundle JSON string.
 * @param input Wizard form field values entered by non-technical team members.
 * @returns Formatted JSON string matching `parsePublishBundle`.
 */
export function buildBundleFromWizard(input: BundleWizardInput): string {
  const today = new Date().toISOString().slice(0, 10);
  const announcements = input.announcementTitle?.trim()
    ? [{ title: input.announcementTitle.trim(), body: (input.announcementBody || "").trim(), category: "公告", is_pinned: Boolean(input.announcementPinned) }]
    : [];
  const meeting_notes = input.meetingTitle?.trim()
    ? [{ meeting_type: input.meetingType ?? "team", title: input.meetingTitle.trim(), meeting_date: today, attendees: [], summary: (input.meetingSummary || "").trim() }]
    : [];
  const tasks = (input.taskLines || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((title) => ({
      title,
      priority: input.priority ?? "medium",
      phase_id: input.phaseId || null,
      assignees: input.assignees ? [...input.assignees] : [],
      tags: ["表單匯入"],
    }));
  const discussions = input.discussionTitle?.trim()
    ? [{ title: input.discussionTitle.trim(), items: ["待會議補充決議選項"], phase_id: input.phaseId || null }]
    : [];
  const resources = input.resourceTitle?.trim() && input.resourceUrl?.trim()
    ? [{ title: input.resourceTitle.trim(), url: input.resourceUrl.trim(), description: "由表單精靈新增" }]
    : [];

  return JSON.stringify({
    bundle_title: input.bundleTitle.trim() || "表單精靈批次發佈",
    source: "wizard",
    announcements,
    meeting_notes,
    tasks,
    discussions,
    resources,
  }, null, 2);
}
