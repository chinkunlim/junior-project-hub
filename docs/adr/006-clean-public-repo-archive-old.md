# ADR-006：公開 repo 改為匿名化的乾淨歷史，舊 repo 改名封存為私人

- **狀態**：Accepted <!-- Proposed | Accepted | Superseded by ADR-NNN -->
- **日期**：2026-12-03
- **Agent**：`claude-code`
- **任務**：`-`

## 1. 背景與問題

公開 repo 的 git 歷史含組員與老師的真實姓名、學號、email；只改目前檔案無法移除舊 commit 中的資料，而直接 force-push 改寫又會讓 GitHub 仍可依 SHA 看到舊 commit。

## 2. 評估過的方案

| 方案 | 優點 | 缺點 |
|---|---|---|
| A：舊 repo 封存為私人＋同名新 repo 放匿名化歷史（採用） | 舊 SHA 在公開處完全消失；網址不變；保留完整（匿名化）歷史 | SHA 全部改變；要重設 secrets／Pages |
| B：在原 repo 改寫歷史後 force-push | 不必搬家 | 舊 commit 仍可依 SHA 在 GitHub 看到，需另請 GitHub Support 清除快取 |

## 3. 決策與理由

舊 repo 改名 junior-project-hub-archive、設為 private 並 archive（停止排程）；以 git filter-repo（uvx）在獨立 clone 中把所有版本的真實資料換成假名單，掃描確認 0 筆後推到同名的新公開 repo junior-project-hub，網址與 GitHub Pages 不變；本機完整原始歷史以 git bundle 備份在 ~/.config/junior-project-hub/（600）。

## 4. 影響與代價

所有 commit SHA 改變，舊紀錄中的 SHA 對不上；其他資料夾的舊 clone 必須重新 clone，不可 pull/push；新 repo 需重設 3 個 Actions secrets 與 Pages（已完成）；Supabase、Edge Functions、GAS 不受影響。
