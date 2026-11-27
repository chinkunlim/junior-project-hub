/**
 * @file Dismissible first-time member Onboarding Checklist card on OverviewView.
 */
import type { ViewId } from "../../components/DockNav.tsx";

/**
 * Render compact 4-step workspace onboarding guide with persistent dismiss button.
 * @param props Quick navigation handlers and persistent dismiss callback.
 * @returns Onboarding checklist card JSX.
 */
export function OnboardingCard(props: {
  readonly onNavigate: (view: ViewId) => void;
  readonly onOpenSearch: () => void;
  readonly onOpenBundle: () => void;
  readonly onDismiss: () => void;
}) {
  return (
    <div className="card stack" style={{ marginBottom: "var(--s5)" }}>
      <div className="card-head" style={{ marginBottom: 2 }}>
        <div>
          <div className="eyebrow">快速上手導覽 · ONBOARDING</div>
          <div className="h2">4 步熟悉《腦中的小怪獸製造所》協作流程</div>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={props.onDismiss}>
          我已熟悉，不再顯示
        </button>
      </div>
      <div className="grid-2" style={{ gap: 10 }}>
        <button type="button" className="subcard stack" style={{ textAlign: "left", gap: 4 }} onClick={props.onOpenSearch}>
          <strong className="small">1. 全域秒跳搜尋（⌘K / Ctrl+K）</strong>
          <span className="small muted">隨時跨任務、階段、討論、會議與 Drive 資源快速定位。</span>
        </button>
        <button type="button" className="subcard stack" style={{ textAlign: "left", gap: 4 }} onClick={() => props.onNavigate("schedule")}>
          <strong className="small">2. 甘特圖提前開工＋階段討論串</strong>
          <span className="small muted">未來階段可點選提前執行前置作業，並在階段下方直接追蹤討論解方。</span>
        </button>
        <button type="button" className="subcard stack" style={{ textAlign: "left", gap: 4 }} onClick={props.onOpenBundle}>
          <strong className="small">3. AI 模板／精靈一鍵批次發佈</strong>
          <span className="small muted">透過模板、表單精靈或 AI 提示詞一次建出公告、會議與分工任務。</span>
        </button>
        <button type="button" className="subcard stack" style={{ textAlign: "left", gap: 4 }} onClick={() => props.onNavigate("tasks")}>
          <strong className="small">4. 任務檢查器與 GAS 雲端上傳</strong>
          <span className="small muted">卡片支援編輯內容、即時同編衝突警示與直接上傳附件進 Drive。</span>
        </button>
      </div>
    </div>
  );
}
