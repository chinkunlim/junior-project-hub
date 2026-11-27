/**
 * @file Reusable monster avatar gallery picker with custom image upload support.
 */
import { useState } from "react";
import { isCustomAvatarDataUrl, MONSTER_AVATARS, resolveMemberAvatar } from "../../domain/avatars.ts";

/**
 * Resize an uploaded image file to a 160x160 center-cropped WebP/PNG data URL.
 * @param file Selected image File object.
 * @returns Compact base64 data URL string.
 */
async function resizeAvatarImage(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("無法讀取圖片檔案"));
      el.src = objectUrl;
    });
    const size = 160;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("無法初始化畫布");
    const minSide = Math.min(img.naturalWidth, img.naturalHeight) || size;
    const sx = (img.naturalWidth - minSide) / 2;
    const sy = (img.naturalHeight - minSide) / 2;
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
    const webp = canvas.toDataURL("image/webp", 0.86);
    return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Render a selectable grid of Thiings.co 3D monster avatars plus custom image upload for the user.
 * @param props User email, current custom avatar ID, selection callback, and optional compact flag.
 * @returns MonsterPickerGrid JSX.
 */
export function MonsterPickerGrid(props: {
  readonly email: string;
  readonly currentAvatarId?: string | null;
  readonly onSelect: (avatarId: string) => void;
  readonly compact?: boolean;
}) {
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const baseUrl = import.meta.env.BASE_URL || "./";
  const active = resolveMemberAvatar(props.email, props.currentAvatarId, baseUrl);
  const hasCustom = isCustomAvatarDataUrl(props.currentAvatarId);

  /**
   * Handle user picking a local image file and resizing it into a safe avatar data URL.
   * @param event File input change event.
   */
  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setUploadError("圖片請小於 4MB");
      return;
    }
    setUploadError(null);
    setUploading(true);
    try {
      const dataUrl = await resizeAvatarImage(file);
      props.onSelect(dataUrl);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "圖片處理失敗");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className={`monster-grid${props.compact ? " compact" : ""}`} role="radiogroup" aria-label="選擇我的小怪獸頭像">
        {MONSTER_AVATARS.map((monster) => {
          const isSelected = monster.id === active.id;
          const imgUrl = resolveMemberAvatar(props.email, monster.id, baseUrl).url;
          return (
            <button
              key={monster.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              className={`monster-choice${isSelected ? " on" : ""}`}
              onClick={() => props.onSelect(monster.id)}
              title={monster.tagline}
            >
              <img src={imgUrl} alt={monster.name} width={props.compact ? 40 : 52} height={props.compact ? 40 : 52} loading="lazy" />
              <span className="monster-choice-name">{monster.name}</span>
            </button>
          );
        })}

        {hasCustom ? (
          <button
            type="button"
            role="radio"
            aria-checked
            className="monster-choice on"
            onClick={() => props.onSelect(props.currentAvatarId!)}
            title="已上傳的自訂頭像"
          >
            <img src={props.currentAvatarId!} alt="自訂頭像" width={props.compact ? 40 : 52} height={props.compact ? 40 : 52} />
            <span className="monster-choice-name">自訂頭像</span>
          </button>
        ) : null}

        <label className="monster-choice" title="上傳自己的圖片作為頭像（自動裁切為正方形）">
          <span
            className="monster-upload-disc"
            style={{ width: props.compact ? 40 : 52, height: props.compact ? 40 : 52 }}
          >
            +
          </span>
          <span className="monster-choice-name">{uploading ? "處理中…" : "上傳自己的"}</span>
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden disabled={uploading} onChange={(e) => void handleFileChange(e)} />
        </label>
      </div>
      {uploadError ? <div className="small" style={{ color: "var(--danger)" }}>{uploadError}</div> : null}
    </div>
  );
}
