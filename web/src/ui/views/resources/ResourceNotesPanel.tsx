/**
 * @file Shared quote + note panel for any resource (PDF, Docs, Slides, Sheets): compose, list, edit, delete, and copy Markdown digest.
 */
import { useEffect, useMemo, useState } from "react";
import { createLogger } from "../../../config/logger.ts";
import type { CreateResourceAnnotationInput, UpdateResourceAnnotationInput } from "../../../adapters/repository.ts";
import { buildAnnotationDigestMarkdown, buildQuoteNoteInput } from "../../../domain/pdfAnnotations.ts";
import { hasPermission } from "../../../domain/permissions.ts";
import type { MemberProfile, ResourceAnnotation, ResourceItem } from "../../../domain/types.ts";

const logger = createLogger("ui/ResourceNotesPanel");

/** A quote handed over from the PDF.js viewer; `nonce` makes repeated quotes of the same text re-trigger. */
export interface QuoteRequest {
  readonly quote: string;
  readonly pageNumber: number;
  readonly nonce: number;
}

/**
 * Render the composer form for a new quote + note.
 * @param props Resource ID, incoming quote request, saving flag, and save callback.
 * @returns Composer form JSX.
 */
function NoteComposer(props: {
  readonly resourceId: string;
  readonly quoteRequest: QuoteRequest | null;
  readonly onSave: (input: CreateResourceAnnotationInput) => Promise<void>;
  readonly onToast: (msg: string) => void;
}) {
  const [page, setPage] = useState(1);
  const [quote, setQuote] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!props.quoteRequest) return;
    setQuote(props.quoteRequest.quote);
    setPage(props.quoteRequest.pageNumber);
  }, [props.quoteRequest]);

  /**
   * Validate and persist the composed quote-note, then reset the form.
   * @param e Form submit event.
   */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let input;
    try {
      input = buildQuoteNoteInput({ resourceId: props.resourceId, pageNumber: page, quote, note });
    } catch (err) {
      props.onToast((err as Error).message);
      return;
    }
    setSaving(true);
    try {
      await props.onSave(input);
      setQuote("");
      setNote("");
    } catch (err) {
      logger.warn(`note save failed, keeping draft: ${String(err)}`);
      props.onToast((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="subcard stack note-composer" style={{ gap: 6 }} onSubmit={handleSubmit}>
      <label className="small row" style={{ gap: 6, alignItems: "center" }}>
        頁碼
        <input type="number" className="input" min={1} value={page} style={{ width: 72 }}
          onChange={(e) => setPage(Math.max(1, Number(e.target.value) || 1))} />
      </label>
      <textarea className="textarea" rows={2} value={quote} onChange={(e) => setQuote(e.target.value)}
        placeholder="引用原文（選填）：PDF 可在劃記模式選字自動帶入，其他檔案可從預覽複製貼上" />
      <textarea className="textarea" rows={2} value={note} onChange={(e) => setNote(e.target.value)}
        placeholder="你的筆記或想法..." />
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <button type="submit" className="btn btn-primary btn-sm" disabled={saving || (!quote.trim() && !note.trim())}>
          {saving ? "儲存中..." : "新增筆記"}
        </button>
      </div>
    </form>
  );
}

/**
 * Render one saved quote-note card with inline edit and delete for its author or managers.
 * @param props Annotation record, modify permission, and update/delete callbacks.
 * @returns Note card JSX.
 */
function NoteCard(props: {
  readonly ann: ResourceAnnotation;
  readonly canModify: boolean;
  readonly onUpdate: (id: string, patch: UpdateResourceAnnotationInput) => Promise<void>;
  readonly onDelete: (id: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [quoteDraft, setQuoteDraft] = useState(props.ann.quote);
  const [noteDraft, setNoteDraft] = useState(props.ann.note);

  /**
   * Open edit mode with the current saved values.
   */
  const startEdit = () => {
    setQuoteDraft(props.ann.quote);
    setNoteDraft(props.ann.note);
    setEditing(true);
  };

  /**
   * Persist edited quote and note, then close edit mode; stays in edit mode when the write fails.
   */
  const saveEdit = async () => {
    try {
      await props.onUpdate(props.ann.id, { quote: quoteDraft.trim(), note: noteDraft.trim() });
      setEditing(false);
    } catch (err) {
      logger.warn(`note update failed, keeping edit draft: ${String(err)}`);
    }
  };

  /**
   * Delete this note; failures are already reported by the app error banner.
   */
  const handleDelete = async () => {
    try {
      await props.onDelete(props.ann.id);
    } catch (err) {
      logger.warn(`note delete failed: ${String(err)}`);
    }
  };

  return (
    <div className="pdf-note-card">
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center", gap: 6 }}>
        <span className="pill-tag">P.{props.ann.page_number}</span>
        <span className="small muted">{props.ann.author_name || props.ann.author_email}</span>
      </div>
      {editing ? (
        <div className="stack" style={{ gap: 6 }}>
          <textarea className="textarea" rows={2} value={quoteDraft} placeholder="引用原文（選填）"
            onChange={(e) => setQuoteDraft(e.target.value)} />
          <textarea className="textarea" rows={2} value={noteDraft} placeholder="筆記"
            onChange={(e) => setNoteDraft(e.target.value)} />
          <div className="row" style={{ gap: 6, justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>取消</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void saveEdit()}>儲存</button>
          </div>
        </div>
      ) : (
        <>
          {props.ann.quote ? <blockquote className="pdf-note-quote">{props.ann.quote}</blockquote> : null}
          {props.ann.note ? <div className="small" style={{ whiteSpace: "pre-wrap" }}>{props.ann.note}</div> : null}
        </>
      )}
      {props.canModify && !editing ? (
        <div className="row" style={{ gap: 6, justifyContent: "flex-end" }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={startEdit}>編輯</button>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => void handleDelete()}>刪除</button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Render the quote + note sidebar for a resource: composer, sorted note list, and Markdown digest copy.
 * @param props Resource, user, all annotations, incoming quote request, CRUD callbacks, and toast notifier.
 * @returns Notes sidebar JSX.
 */
export function ResourceNotesPanel(props: {
  readonly resource: ResourceItem;
  readonly user: MemberProfile;
  readonly annotations: readonly ResourceAnnotation[];
  readonly quoteRequest: QuoteRequest | null;
  readonly onCreateAnnotation: (input: CreateResourceAnnotationInput) => Promise<void>;
  readonly onUpdateAnnotation: (id: string, patch: UpdateResourceAnnotationInput) => Promise<void>;
  readonly onDeleteAnnotation: (id: string) => Promise<void>;
  readonly onToast: (msg: string) => void;
}) {
  const canManageAll = hasPermission(props.user, "resources.manage");
  const notes = useMemo(
    () =>
      props.annotations
        .filter((a) => a.resource_id === props.resource.id)
        .sort((a, b) => (a.page_number !== b.page_number ? a.page_number - b.page_number : a.created_at.localeCompare(b.created_at))),
    [props.annotations, props.resource.id],
  );

  /**
   * Copy all quotes and notes for this resource as Markdown to the clipboard.
   */
  const handleCopyDigest = async () => {
    const md = buildAnnotationDigestMarkdown(props.resource.title, notes);
    try {
      await navigator.clipboard.writeText(md);
      props.onToast("已複製 Markdown 筆記整理，可直接貼到講義或討論區");
    } catch (err) {
      logger.warn(`clipboard write failed: ${String(err)}`);
      props.onToast("無法自動寫入剪貼簿，請手動複製筆記內容");
    }
  };

  return (
    <aside className="pdf-notes-sidebar">
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center", gap: 6 }}>
        <strong style={{ fontSize: 13 }}>引用與筆記 ({notes.length})</strong>
        <button type="button" className="btn btn-ghost btn-sm" disabled={notes.length === 0} onClick={handleCopyDigest}>
          複製整理 MD
        </button>
      </div>
      <NoteComposer resourceId={props.resource.id} quoteRequest={props.quoteRequest}
        onSave={props.onCreateAnnotation} onToast={props.onToast} />
      {notes.length === 0 ? (
        <div className="small muted" style={{ padding: "8px 0" }}>還沒有筆記，寫下第一則吧。所有筆記會存到資料庫，組員都看得到。</div>
      ) : (
        <div className="stack" style={{ gap: 8 }}>
          {notes.map((ann) => (
            <NoteCard key={ann.id} ann={ann}
              canModify={canManageAll || ann.author_email.toLowerCase() === props.user.email.toLowerCase()}
              onUpdate={props.onUpdateAnnotation} onDelete={props.onDeleteAnnotation} />
          ))}
        </div>
      )}
    </aside>
  );
}
