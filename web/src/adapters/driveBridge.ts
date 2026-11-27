/**
 * @file HTTP client adapter communicating with Google Apps Script (gas/DriveBridge.gs).
 */
import { createLogger } from "../config/logger.ts";
import { detectResourceCategory } from "../domain/driveUrl.ts";
import type { ProjectSettings } from "../domain/types.ts";
import type { CreateResourceInput } from "./repository.ts";

const logger = createLogger("adapters/driveBridge");

export interface DriveBridgeFile {
  readonly id: string;
  readonly name: string;
  readonly mimeType: string;
  readonly url: string;
  readonly updatedAt: string;
}

/**
 * Fetch real file list from the team's Google Drive folder via deployed GAS Web App.
 * @param settings Project settings containing `gas_bridge_url` and optional token.
 * @returns List of Drive files normalized as CreateResourceInput items.
 */
export async function listDriveFolderFiles(settings: ProjectSettings): Promise<CreateResourceInput[]> {
  const endpoint = (settings.gas_bridge_url || "").trim();
  if (!endpoint) {
    throw new Error("尚未於 Admin 設定填寫 GAS Drive Bridge URL。");
  }
  const url = new URL(endpoint);
  if (settings.gas_bridge_token) url.searchParams.set("token", settings.gas_bridge_token);
  logger.info("requesting Drive folder listing from GAS bridge");
  const res = await fetch(url.toString(), { method: "GET" });
  if (!res.ok) {
    throw new Error(`GAS Drive Bridge 回應錯誤 (${res.status})`);
  }
  const data = (await res.json()) as { files?: DriveBridgeFile[]; error?: string };
  if (data.error) throw new Error(data.error);
  return (data.files ?? []).map((file) => ({
    title: file.name,
    url: file.url,
    category: detectResourceCategory(file.url, file.mimeType, file.name),
    description: `同步自 Google Drive (${file.mimeType}) · 更新於 ${file.updatedAt.slice(0, 10)}`,
    source: "gas_drive" as const,
  }));
}

/**
 * Upload a browser File (base64 encoded) to the configured Google Drive folder via GAS.
 * @param settings Project settings containing `gas_bridge_url` and token.
 * @param filePayload File name, MIME type, and base64 content.
 * @returns Created Drive resource metadata ready to save in repository.
 */
export async function uploadDriveFile(
  settings: ProjectSettings,
  filePayload: { readonly name: string; readonly mimeType: string; readonly base64: string },
): Promise<CreateResourceInput> {
  const endpoint = (settings.gas_bridge_url || "").trim();
  if (!endpoint) {
    throw new Error("尚未於 Admin 設定填寫 GAS Drive Bridge URL。");
  }
  logger.info(`uploading file to Drive via GAS: ${filePayload.name}`);
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      token: settings.gas_bridge_token || "",
      name: filePayload.name,
      mimeType: filePayload.mimeType,
      base64: filePayload.base64,
    }),
  });
  if (!res.ok) {
    throw new Error(`GAS 上傳失敗 (${res.status})`);
  }
  const data = (await res.json()) as { file?: DriveBridgeFile; error?: string };
  if (data.error || !data.file) throw new Error(data.error || "GAS 未回傳檔案資訊");
  return {
    title: data.file.name,
    url: data.file.url,
    category: detectResourceCategory(data.file.url),
    description: "透過網頁直接上傳至團隊 Google Drive 資料夾",
    source: "gas_drive",
  };
}
