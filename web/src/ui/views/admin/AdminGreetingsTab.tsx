/**
 * @file Admin Tab 4: Greeting templates ({{nickname}}) and Daily micro-humor quotes editor.
 */
import { useState } from "react";
import type { DailyQuotesConfig, GreetingTemplates } from "../../../domain/types.ts";

/**
 * Render editor for time-of-day greetings, daily quote pool, and date-special easter eggs.
 * @param props Current greetings and daily quotes config plus save callback.
 * @returns Greetings Admin tab JSX.
 */
export function AdminGreetingsTab(props: {
  readonly greetings: GreetingTemplates;
  readonly quotes: DailyQuotesConfig;
  readonly onSave: (greetings: GreetingTemplates, quotes: DailyQuotesConfig) => Promise<void>;
}) {
  const [g, setG] = useState(props.greetings);
  const [enabled, setEnabled] = useState(props.quotes.enabled);
  const [poolText, setPoolText] = useState(props.quotes.pool.join("\n"));
  const [specialsText, setSpecialsText] = useState(
    Object.entries(props.quotes.date_specials)
      .map(([k, v]) => `${k} | ${v}`)
      .join("\n"),
  );

  /**
   * Parse pool lines and date specials, then save to repository.
   */
  const save = () => {
    const pool = poolText.split("\n").map((l) => l.trim()).filter(Boolean);
    const specials: Record<string, string> = {};
    for (const line of specialsText.split("\n")) {
      const [dateKey, ...rest] = line.split("|");
      if (dateKey?.trim() && rest.length) specials[dateKey.trim()] = rest.join("|").trim();
    }
    void props.onSave(g, { enabled, pool, date_specials: specials });
  };

  return (
    <div className="card stack" style={{ maxWidth: 820 }}>
      <div className="card-head" style={{ marginBottom: 0 }}>
        <div>
          <div className="eyebrow">資料表：project_settings (greeting_templates & daily_quotes)</div>
          <div className="h2">個人化問候語與每日微幽默動機語錄設定</div>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={save}>儲存至資料庫</button>
      </div>

      <label className="small">早安問候語（支援 &#123;&#123;nickname&#125;&#125;）<input className="input" value={g.morning} onChange={(e) => setG({ ...g, morning: e.target.value })} /></label>
      <label className="small">午安問候語<input className="input" value={g.afternoon} onChange={(e) => setG({ ...g, afternoon: e.target.value })} /></label>
      <label className="small">晚安問候語<input className="input" value={g.evening} onChange={(e) => setG({ ...g, evening: e.target.value })} /></label>

      <label className="row small">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        在頁首與每日總結 Email 中顯示每日動機一句話
      </label>

      <label className="small">
        特定日期彩蛋句（格式：YYYY-MM-DD | 句子，每行一則）
        <textarea className="textarea mono" style={{ minHeight: 110 }} value={specialsText} onChange={(e) => setSpecialsText(e.target.value)} />
      </label>

      <label className="small">
        每日輪播語錄池（每行一則）
        <textarea className="textarea" style={{ minHeight: 180 }} value={poolText} onChange={(e) => setPoolText(e.target.value)} />
      </label>
    </div>
  );
}
