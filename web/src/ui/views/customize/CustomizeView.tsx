/**
 * @file NotebookLM Studio Customize view (5 dual-mode palettes, Light/Dark/Auto, 3 styles, Glass mode).
 */
import type { PaletteName, ThemeMode, UserPreferences, VisualStyle } from "../../../domain/types.ts";
import { MonsterPickerGrid } from "../../components/MonsterPickerGrid.tsx";
import { SegmentedControl } from "../../components/SegmentedControl.tsx";

const PALETTES: readonly { readonly id: PaletteName; readonly label: string }[] = [
  { id: "forest", label: "森林綠（預設）" },
  { id: "sage", label: "鼠尾草" },
  { id: "espresso", label: "濃縮咖啡" },
  { id: "clay", label: "陶土紅" },
  { id: "indigo", label: "靛藍" },
];

/**
 * Render the NotebookLM Studio visual customization view backed by `user_preferences`.
 * @param props Active preferences and update callback.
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
            <div className="eyebrow">資料表：user_preferences（個人視覺偏好同步寫入資料庫）</div>
            <div className="h2">設計與自訂（NotebookLM Studio 主題引擎）</div>
          </div>
        </div>

        <div className="stack" style={{ gap: 10 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>1. 主題配色盤（5 組日光 / 暗夜調校色盤）</div>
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

        <div className="grid-3" style={{ marginTop: 8 }}>
          <div className="subcard stack" style={{ gap: 10 }}>
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>2. 明暗模式</div>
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
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>3. 視覺風格</div>
            <SegmentedControl
              value={props.prefs.style}
              onChange={(style: VisualStyle) => void props.onUpdatePrefs({ style })}
              options={[
                { id: "flow", label: "認知心流" },
                { id: "editorial", label: "編輯典藏" },
                { id: "practice", label: "緊湊實戰" },
              ]}
            />
          </div>

          <div className="subcard stack" style={{ gap: 10 }}>
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>4. 玻璃質感 & 側欄展開</div>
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

        <div className="stack" style={{ gap: 10, marginTop: 8 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>5. 我的小怪獸頭像（Thiings.co 3D 頭像，點擊立即切換）</div>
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
