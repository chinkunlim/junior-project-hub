/**
 * @file Google Drive / Docs / Slides / Sheets URL preview converter and category detector.
 */
import type { ResourceCategory } from "./types.ts";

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
 * Infer resource category from URL host and path.
 * @param rawUrl Resource URL string.
 * @returns ResourceCategory classification.
 */
export function detectResourceCategory(rawUrl: string): ResourceCategory {
  const lower = (rawUrl || "").toLowerCase();
  if (lower.includes("github.com")) return "github";
  if (lower.includes("/presentation/")) return "slides";
  if (lower.includes("/document/")) return "docs";
  if (lower.includes("/spreadsheets/")) return "sheets";
  if (lower.endsWith(".pdf")) return "pdf";
  return "other";
}
