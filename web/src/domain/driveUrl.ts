/**
 * @file Google Drive / Docs / Slides / Sheets URL preview converter and category detector.
 */
import type { ResourceCategory } from "./types.ts";

/**
 * Validate that a URL uses an explicit safe `http:` or `https:` protocol (blocking `javascript:` / `data:` XSS URIs).
 * @param rawUrl Candidate URL string.
 * @param label Field label for clear validation error message.
 * @returns Normalized safe HTTP/HTTPS URL string.
 */
export function assertSafeHttpUrl(rawUrl: string, label = "連結"): string {
  const trimmed = String(rawUrl ?? "").trim();
  if (!trimmed) throw new Error(`${label} 不可為空白，請填入有效的 http:// 或 https:// 網址。`);
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${label} URL 格式不合法，僅允許 http:// 或 https:// 安全連結。`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`${label} URL 格式不合法，僅允許 http:// 或 https:// 安全連結。`);
  }
  return trimmed;
}

/**
 * Check whether a URL uses an explicit `http:` or `https:` protocol without throwing.
 * @param rawUrl Candidate URL string.
 * @returns True if safe HTTP/HTTPS URL.
 */
export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    assertSafeHttpUrl(rawUrl);
    return true;
  } catch {
    return false;
  }
}

/**
 * Extract the Google Drive or Google Docs file ID from a URL.
 * @param rawUrl Original Drive/Docs sharing or edit URL.
 * @returns File ID string, or empty string when not a recognized Drive/Docs URL.
 */
export function extractDriveFileId(rawUrl: string): string {
  const url = (rawUrl || "").trim();
  if (!url) return "";
  const googleDocMatch = url.match(
    /^https:\/\/docs\.google\.com\/(?:document|presentation|spreadsheets)\/d\/([a-zA-Z0-9_-]+)/,
  );
  if (googleDocMatch) return googleDocMatch[1];
  const driveFileMatch = url.match(/^https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveFileMatch) return driveFileMatch[1];
  const driveOpenMatch = url.match(/^https:\/\/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/);
  if (driveOpenMatch) return driveOpenMatch[1];
  return "";
}

/**
 * Convert a Google Docs, Slides, Sheets, or Drive file URL into an embeddable `/preview` URL.
 * @param rawUrl Original sharing or edit URL.
 * @returns Embeddable preview URL when convertible, else original URL.
 */
export function toDriveEmbedUrl(rawUrl: string): string {
  const url = (rawUrl || "").trim();
  if (!url) return "";
  const googleDocMatch = url.match(
    /^https:\/\/docs\.google\.com\/(document|presentation|spreadsheets)\/d\/([a-zA-Z0-9_-]+)/,
  );
  if (googleDocMatch) {
    return `https://docs.google.com/${googleDocMatch[1]}/d/${googleDocMatch[2]}/preview`;
  }
  const driveFileMatch = url.match(/^https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveFileMatch) {
    return `https://drive.google.com/file/d/${driveFileMatch[1]}/preview`;
  }
  const driveOpenMatch = url.match(/^https:\/\/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/);
  if (driveOpenMatch) {
    return `https://drive.google.com/file/d/${driveOpenMatch[1]}/preview`;
  }
  return url;
}

/**
 * Infer resource category from URL host/path, optional MIME type, and optional file name.
 * @param rawUrl Resource URL string.
 * @param mimeType Optional MIME type string (e.g. `application/pdf`).
 * @param fileName Optional file name or title (e.g. `report.pdf`).
 * @returns ResourceCategory classification.
 */
export function detectResourceCategory(rawUrl: string, mimeType = "", fileName = ""): ResourceCategory {
  const lower = (rawUrl || "").toLowerCase();
  const mime = (mimeType || "").toLowerCase();
  const name = (fileName || "").toLowerCase();
  if (lower.includes("github.com")) return "github";
  if (lower.includes("/presentation/") || mime.includes("presentation") || mime.includes("powerpoint") || name.endsWith(".ppt") || name.endsWith(".pptx")) return "slides";
  if (lower.includes("/spreadsheets/") || mime.includes("spreadsheet") || mime.includes("excel") || name.endsWith(".xls") || name.endsWith(".xlsx") || name.endsWith(".csv")) return "sheets";
  if (lower.includes("/document/") || mime.includes("wordprocessingml") || mime.includes("msword") || mime.includes("google-apps.document") || mime.includes("markdown") || name.endsWith(".doc") || name.endsWith(".docx") || name.endsWith(".md")) return "docs";
  if (lower.endsWith(".pdf") || mime.includes("pdf") || name.endsWith(".pdf")) return "pdf";
  return "other";
}
