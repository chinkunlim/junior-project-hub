/**
 * @file HTTP client adapter communicating with Google Apps Script (gas/DriveBridge.gs).
 */
import { createLogger } from "../config/logger.ts";
import { detectResourceCategory } from "../domain/driveUrl.ts";
import type { ProjectSettings } from "../domain/types.ts";
import type { CreateResourceInput } from "./repository.ts";

const logger = createLogger("adapters/driveBridge");

/**
 * Normalize and trim the configured GAS Bridge Token.
 * @param settings Project settings containing `gas_bridge_token`.
 * @returns Trimmed token string (empty when unset).
 */
function resolveBridgeToken(settings: ProjectSettings): string {
  return (settings.gas_bridge_token || "").trim();
}

/**
 * Translate raw GAS bridge error strings into actionable user-facing errors.
 * @param raw Raw error string returned by GAS DriveBridge.
 * @returns Error instance with guidance for token mismatches.
 */
function formatBridgeError(raw: string): Error {
  if (/unauthorized/i.test(raw)) {
    return new Error(
      "Drive Bridge Token 驗證失敗（Unauthorized）：請於「Admin 設定 → 專案連結與備份 → GAS Bridge Token」確認已填入與 Apps Script Script Properties (BRIDGE_TOKEN) 一致的值。",
    );
  }
  return new Error(raw);
}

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
  const token = resolveBridgeToken(settings);
  if (token) url.searchParams.set("token", token);
  logger.info("requesting Drive folder listing from GAS bridge");
  const res = await fetch(url.toString(), { method: "GET" });
  if (!res.ok) {
    throw new Error(`GAS Drive Bridge 回應錯誤 (${res.status})`);
  }
  const data = (await res.json()) as { files?: DriveBridgeFile[]; error?: string };
  if (data.error) throw formatBridgeError(data.error);
  return (data.files ?? []).map((file) => ({
    title: file.name,
    url: file.url,
    category: detectResourceCategory(file.url, file.mimeType, file.name),
    description: `同步自 Google Drive (${file.mimeType}) · 更新於 ${file.updatedAt.slice(0, 10)}`,
    source: "gas_drive" as const,
  }));
}

export interface DrivePreviewPayload {
  readonly id: string;
  readonly name: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
}

/**
 * Decode a base64 string into a Uint8Array without Node-only Buffer dependency.
 * @param base64 Base64-encoded binary payload.
 * @returns Decoded byte array.
 */
function decodeBase64Bytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

const previewMemoryCache = new Map<string, DrivePreviewPayload>();

/**
 * Fetch a Google Drive file's PDF bytes through the deployed GAS Bridge (bypasses iOS third-party cookie limits).
 * Uses an in-memory cache so re-opening the same PDF is instantaneous.
 * @param settings Project settings containing `gas_bridge_url` and optional token.
 * @param fileId Google Drive file ID.
 * @returns Decoded PDF/binary bytes and metadata.
 */
export async function fetchDriveFilePreview(
  settings: ProjectSettings,
  fileId: string,
): Promise<DrivePreviewPayload> {
  const cached = previewMemoryCache.get(fileId);
  if (cached) {
    logger.info(`serving Drive file preview from memory cache: ${fileId}`);
    return cached;
  }
  const endpoint = (settings.gas_bridge_url || "").trim();
  if (!endpoint) {
    throw new Error("尚未於 Admin 設定填寫 GAS Drive Bridge URL。");
  }
  const url = new URL(endpoint);
  url.searchParams.set("action", "preview");
  url.searchParams.set("fileId", fileId);
  const token = resolveBridgeToken(settings);
  if (token) url.searchParams.set("token", token);
  logger.info(`fetching Drive file preview via GAS bridge: ${fileId}`);
  const res = await fetch(url.toString(), { method: "GET" });
  if (!res.ok) {
    throw new Error(`GAS 預覽代理回應錯誤 (${res.status})`);
  }
  const data = (await res.json()) as {
    file?: { id: string; name: string; mimeType: string; base64: string };
    error?: string;
  };
  if (data.error || !data.file) {
    throw formatBridgeError(data.error || "GAS 未回傳預覽檔案內容");
  }
  const payload: DrivePreviewPayload = {
    id: data.file.id,
    name: data.file.name,
    mimeType: data.file.mimeType,
    bytes: decodeBase64Bytes(data.file.base64),
  };
  previewMemoryCache.set(fileId, payload);
  return payload;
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
      token: resolveBridgeToken(settings),
      name: filePayload.name,
      mimeType: filePayload.mimeType,
      base64: filePayload.base64,
    }),
  });
  if (!res.ok) {
    throw new Error(`GAS 上傳失敗 (${res.status})`);
  }
  const data = (await res.json()) as { file?: DriveBridgeFile; error?: string };
  if (data.error || !data.file) throw formatBridgeError(data.error || "GAS 未回傳檔案資訊");
  return {
    title: data.file.name,
    url: data.file.url,
    category: detectResourceCategory(data.file.url),
    description: "透過網頁直接上傳至團隊 Google Drive 資料夾",
    source: "gas_drive",
  };
}
