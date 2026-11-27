/**
 * @file Pure phase execution state resolver supporting early-started future phases for pre-work.
 */
import type { Phase } from "./types.ts";

export type PhaseExecutionCode = "completed" | "blocked" | "in_progress" | "early_started" | "upcoming";

export interface PhaseExecutionState {
  readonly code: PhaseExecutionCode;
  readonly label: string;
  readonly pillTone: "good" | "danger" | "warn" | "";
  readonly isFuture: boolean;
  readonly isActive: boolean;
  readonly canStartEarly: boolean;
  readonly canRevertEarly: boolean;
}

/**
 * Resolve execution status of a project phase against a reference date.
 * @param phase Phase record with checklist and early-start metadata.
 * @param todayDate Reference date in YYYY-MM-DD format.
 * @returns Normalized PhaseExecutionState describing UI labels and allowed actions.
 */
export function resolvePhaseExecutionState(phase: Phase, todayDate: string): PhaseExecutionState {
  const total = phase.checklist.length;
  const done = phase.checklist.filter((c) => c.completed).length;
  const isFuture = phase.start_date > todayDate;

  if (total > 0 && done === total) {
    return { code: "completed", label: "已完成", pillTone: "good", isFuture, isActive: false, canStartEarly: false, canRevertEarly: false };
  }
  if (phase.blocked) {
    return { code: "blocked", label: "卡關中", pillTone: "danger", isFuture, isActive: true, canStartEarly: false, canRevertEarly: false };
  }
  if (isFuture && (phase.started_early || done > 0)) {
    return { code: "early_started", label: "提前執行中", pillTone: "warn", isFuture, isActive: true, canStartEarly: false, canRevertEarly: done === 0 };
  }
  if (isFuture) {
    return { code: "upcoming", label: "未來階段", pillTone: "", isFuture, isActive: false, canStartEarly: true, canRevertEarly: false };
  }
  return { code: "in_progress", label: "進行中", pillTone: "warn", isFuture, isActive: true, canStartEarly: false, canRevertEarly: false };
}
