/**
 * @file Workspace visual customization view (palettes, light/dark/auto, 3 Google Font styles, glass, and monster avatars).
 */
import { useState } from "react";
import { normalizeHexColor, pickContrastInk } from "../../../domain/customPalette.ts";
import { GOOGLE_EN_FONTS, GOOGLE_ZH_FONTS } from "../../../domain/fonts.ts";
import { HOLIDAY_OPTIONS } from "../../../domain/holidays.ts";
import type { CustomPalette, HolidayEffectId, PaletteName, ThemeMode, UserPreferences, VisualStyle } from "../../../domain/types.ts";
import { Icon } from "../../components/Icons.tsx";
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

const COLOR_SLOT_LABELS = ["1. 畫布底色", "2. 強調重點色", "3. 深文字／側欄", "4. 主按鈕色"] as const;
const DEFAULT_CUSTOM_COLORS: readonly [string, string, string, string] = ["#ECEAE6", "#C9996B", "#5C514B", "#5A746E"];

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
  const [builderOpen, setBuilderOpen] = useState(false);
  const [newName, setNewName] = useState("暖沙森林");
  const [colors, setColors] = useState<[string, string, string, string]>([...DEFAULT_CUSTOM_COLORS]);
  const [hexError, setHexError] = useState<string | null>(null);
  const customPalettes = props.prefs.custom_palettes ?? [];

  /**
   * Update one of the 4 custom palette color slots.
   * @param idx Color slot index (0..3).
   * @param value Raw color string from picker or hex input.
   */
  const updateColorSlot = (idx: 0 | 1 | 2 | 3, value: string) => {
    setHexError(null);
    setColors((prev) => {
      const next = [...prev] as [string, string, string, string];
      next[idx] = value.toUpperCase();
      return next;
    });
  };

  /**
   * Validate all 4 hex codes, save a new custom palette, and apply it immediately.
   * @param e Form submit event.
   */
  const handleAddCustomPalette = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = colors.map(normalizeHexColor);
    if (normalized.some((c) => !c)) {
      setHexError("請為 4 個欄位都填入有效的 6 碼 Hex 色碼（例如 #C9996B）。");
      return;
    }
    const created: CustomPalette = {
      id: `cp-${Date.now()}`,
      name: newName.trim() || `自訂配色 ${customPalettes.length + 1}`,
      colors: normalized as [string, string, string, string],
    };
    void props.onUpdatePrefs({
      custom_palettes: [...customPalettes, created],
      active_custom_palette_id: created.id,
    });
    setBuilderOpen(false);
  };

  /**
   * Delete a saved custom palette and fall back to built-in palette if active.
   * @param id Target CustomPalette ID.
   */
  const handleDeleteCustomPalette = (id: string) => {
    const nextList = customPalettes.filter((p) => p.id !== id);
    const activeId = props.prefs.active_custom_palette_id === id ? "" : props.prefs.active_custom_palette_id;
    void props.onUpdatePrefs({ custom_palettes: nextList, active_custom_palette_id: activeId });
  };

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
            {PALETTES.map((p) => {
              const active = !props.prefs.active_custom_palette_id && props.prefs.palette === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`btn ${active ? "btn-soft" : "btn-ghost"}`}
                  onClick={() => props.onUpdatePrefs({ palette: p.id, active_custom_palette_id: "" })}
                >
                  {p.label}
                </button>
              );
            })}
            <button
              type="button"
              className={`btn ${builderOpen ? "btn-primary" : "btn-ghost"}`}
              onClick={() => setBuilderOpen((v) => !v)}
            >
              {builderOpen ? "收合新增配色" : "＋ 新增配色盤"}
            </button>
          </div>

          {customPalettes.length > 0 ? (
            <div className="row" style={{ gap: 12, flexWrap: "wrap", marginTop: 4 }}>
              {customPalettes.map((cp) => {
                const isActive = props.prefs.active_custom_palette_id === cp.id;
                return (
                  <div
                    key={cp.id}
                    className={`subcard stack${isActive ? " is-selected" : ""}`}
                    style={{ width: 170, padding: 10, gap: 8, cursor: "pointer" }}
                    onClick={() => void props.onUpdatePrefs({ active_custom_palette_id: cp.id })}
                  >
                    <div style={{ borderRadius: 10, overflow: "hidden", border: "1px solid var(--line)" }}>
                      {cp.colors.map((hex, i) => (
                        <div key={i} style={{ background: hex, color: pickContrastInk(hex), padding: "6px 8px", fontSize: 11, fontFamily: "var(--font-mono)", fontWeight: 600 }}>
                          {hex}
                        </div>
                      ))}
                    </div>
                    <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                      <span className="small" style={{ fontWeight: 600 }}>{cp.name}</span>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        aria-label={`刪除配色 ${cp.name}`}
                        onClick={(e) => { e.stopPropagation(); handleDeleteCustomPalette(cp.id); }}
                      >
                        <Icon name="trash" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}

          {builderOpen ? (
            <form className="subcard stack" style={{ gap: 10, marginTop: 4 }} onSubmit={handleAddCustomPalette}>
              <div className="row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>新增自訂 4 色配色盤（輸入 Hex 色碼）</div>
                <input
                  className="input"
                  style={{ maxWidth: 200 }}
                  placeholder="配色方案名稱"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                {([0, 1, 2, 3] as const).map((idx) => {
                  const validHex = normalizeHexColor(colors[idx]) ?? "#888888";
                  return (
                    <div key={idx} className="row" style={{ gap: 8, alignItems: "center" }}>
                      <input
                        type="color"
                        aria-label={COLOR_SLOT_LABELS[idx]}
                        value={validHex}
                        onChange={(e) => updateColorSlot(idx, e.target.value)}
                        style={{ width: 38, height: 34, border: "1px solid var(--line)", borderRadius: 8, padding: 2, background: "var(--surface)", cursor: "pointer" }}
                      />
                      <div className="stack" style={{ gap: 2, flex: 1 }}>
                        <span className="small muted">{COLOR_SLOT_LABELS[idx]}</span>
                        <input
                          className="input mono"
                          value={colors[idx]}
                          maxLength={7}
                          placeholder="#C9996B"
                          onChange={(e) => updateColorSlot(idx, e.target.value)}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              {hexError ? <div className="small" style={{ color: "var(--danger)" }}>{hexError}</div> : null}
              <div className="row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <div className="row" style={{ gap: 4 }}>
                  {colors.map((c, i) => {
                    const hex = normalizeHexColor(c) ?? "#888888";
                    return (
                      <span key={i} className="mono" style={{ background: hex, color: pickContrastInk(hex), padding: "3px 8px", borderRadius: 6, fontSize: 11, fontWeight: 600 }}>
                        {hex}
                      </span>
                    );
                  })}
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setBuilderOpen(false)}>取消</button>
                  <button type="submit" className="btn btn-primary btn-sm">儲存並套用 4 色配色盤</button>
                </div>
              </div>
            </form>
          ) : null}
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

        <div className="stack" style={{ gap: 6, marginTop: 4 }}>
          <div style={{ fontWeight: 600, fontSize: 13.5 }}>介面字體大小（依個人閱讀習慣即時縮放）</div>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            {([
              { id: "sm", label: "小 (92%)" },
              { id: "md", label: "標準 (100%)" },
              { id: "lg", label: "大 (108%)" },
              { id: "xl", label: "特大 (118%)" },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`btn btn-sm ${(props.prefs.font_scale ?? "md") === opt.id ? "btn-primary" : "btn-ghost"}`}
                onClick={() => void props.onUpdatePrefs({ font_scale: opt.id })}
              >
                {opt.label}
              </button>
            ))}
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
