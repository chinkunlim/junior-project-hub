/**
 * @file Workspace visual customization view (palettes, light/dark/auto, 3 Google Font styles, glass, and monster avatars).
 */
import { GOOGLE_EN_FONTS, GOOGLE_ZH_FONTS } from "../../../domain/fonts.ts";
import { HOLIDAY_OPTIONS } from "../../../domain/holidays.ts";
import type { HolidayEffectId, PaletteName, ThemeMode, UserPreferences, VisualStyle } from "../../../domain/types.ts";
import { MonsterPickerGrid } from "../../components/MonsterPickerGrid.tsx";
import { SegmentedControl } from "../../components/SegmentedControl.tsx";

const PALETTES: readonly { readonly id: PaletteName; readonly label: string }[] = [
  { id: "forest", label: "森林綠（預設）" },
  { id: "sage", label: "鼠尾草" },
  { id: "espresso", label: "濃縮咖啡" },
  { id: "clay", label: "陶土紅" },
  { id: "indigo", label: "靛藍" },
  { id: "paper", label: "暖紙實驗室" },
];

/**
 * Render the visual customization and monster avatar view backed by `user_preferences`.
 * @param props User email, active preferences, and update callback.
 * @returns Customize section JSX.
 */
export function CustomizeView(props: {
  readonly userEmail: string;
  readonly prefs: UserPreferences;
  readonly onUpdatePrefs: (patch: Partial<UserPreferences>) => Promise<void>;
}) {
  return (
    <section className="view-enter">
      <div className="card stack">
        <div className="card-head" style={{ marginBottom: 0 }}>
          <div>
            <div className="eyebrow">個人視覺與角色偏好 · 即時同步儲存</div>
            <div className="h2">個人化外觀與小怪獸設定</div>
          </div>
        </div>

        <div className="stack" style={{ gap: 10 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>主題配色盤（日光 / 暗夜調校色盤）</div>
          <div className="row">
            {PALETTES.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`btn ${props.prefs.palette === p.id ? "btn-soft" : "btn-ghost"}`}
                onClick={() => props.onUpdatePrefs({ palette: p.id })}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid-2" style={{ marginTop: 8 }}>
          <div className="subcard stack" style={{ gap: 10 }}>
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>明暗模式</div>
            <SegmentedControl
              value={props.prefs.mode}
              onChange={(mode: ThemeMode) => void props.onUpdatePrefs({ mode })}
              options={[
                { id: "light", label: "日光" },
                { id: "dark", label: "暗夜" },
                { id: "auto", label: "自動" },
              ]}
            />
          </div>

          <div className="subcard stack" style={{ gap: 10 }}>
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>視覺風格與字體</div>
            <SegmentedControl
              value={props.prefs.style}
              onChange={(style: VisualStyle) => void props.onUpdatePrefs({ style })}
              options={[
                { id: "flow", label: "認知心流" },
                { id: "editorial", label: "編輯典藏" },
                { id: "practice", label: "緊湊實戰" },
                { id: "lab", label: "實驗室" },
              ]}
            />
            <div className="small muted">
              {props.prefs.style === "lab"
                ? "編輯感工作台（Noto Sans TC + JetBrains Mono）"
                : props.prefs.style === "editorial"
                  ? "正式學術襯線體（Playfair + Noto Serif TC）"
                  : props.prefs.style === "practice"
                    ? "復古像素怪獸機（Silkscreen + DotGothic16 + 粉圓）"
                    : "手寫怪獸筆記風（Fredoka + 芫荽體 Iansui）"}
            </div>
          </div>

          <div className="subcard stack" style={{ gap: 10 }}>
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>玻璃質感 & 側欄展開</div>
            <label className="row small" style={{ cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={props.prefs.glass}
                onChange={(e) => props.onUpdatePrefs({ glass: e.target.checked })}
              />
              玻璃半透明質感（Glass Mode）
            </label>
            <label className="row small" style={{ cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={props.prefs.dock_expanded}
                onChange={(e) => props.onUpdatePrefs({ dock_expanded: e.target.checked })}
              />
              預設展開左側 Dock 文字標籤
            </label>
          </div>
        </div>

        <div className="subcard stack" style={{ gap: 10 }}>
          <div style={{ fontWeight: 600, fontSize: 13.5 }}>節慶與學期特效（2026–2027 全期自動切換 / 手動預覽）</div>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            {HOLIDAY_OPTIONS.map((opt) => {
              const active = (props.prefs.holiday_effect ?? "auto") === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`btn btn-sm ${active ? "btn-soft" : "btn-ghost"}`}
                  onClick={() => void props.onUpdatePrefs({ holiday_effect: opt.id as HolidayEffectId })}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <div className="small muted">
            依日期自動啟用聖誕節（12/21–27 飄雪與燈串積雪）、期末考週（12 月末週）、跨年（12/31–1/2）、農曆新年（2/5–14）、元宵節（2/20–21）、春假（4/2–5）與結案衝刺（5/24–6/5）。
          </div>
        </div>

        <div className="grid-2" style={{ marginTop: 4 }}>
          <div className="stack" style={{ gap: 6 }}>
            <label htmlFor="zh-font-select" style={{ fontWeight: 600, fontSize: 13.5 }}>中文字型（Google Fonts 自訂）</label>
            <select
              id="zh-font-select"
              className="select"
              value={props.prefs.zh_font || "auto"}
              onChange={(e) => void props.onUpdatePrefs({ zh_font: e.target.value })}
            >
              {GOOGLE_ZH_FONTS.map((f) => (
                <option key={f.id} value={f.id}>{f.label} — {f.vibe}</option>
              ))}
            </select>
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <label htmlFor="en-font-select" style={{ fontWeight: 600, fontSize: 13.5 }}>英數標題字型（Google Fonts 自訂）</label>
            <select
              id="en-font-select"
              className="select"
              value={props.prefs.en_font || "auto"}
              onChange={(e) => void props.onUpdatePrefs({ en_font: e.target.value })}
            >
              {GOOGLE_EN_FONTS.map((f) => (
                <option key={f.id} value={f.id}>{f.label} — {f.vibe}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="stack" style={{ gap: 10, marginTop: 8 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>我的小怪獸頭像（Thiings.co 3D 頭像，點擊立即切換）</div>
          <MonsterPickerGrid
            email={props.userEmail}
            currentAvatarId={props.prefs.avatar_id}
            onSelect={(avatarId) => void props.onUpdatePrefs({ avatar_id: avatarId })}
          />
        </div>
      </div>
    </section>
  );
}
