/**
 * @file Dynamic 14-permission matrix definitions, default role templates, and authorization helpers.
 */
import type { Announcement, MemberProfile, PermissionKey, PermissionMap, RoleTemplate, RoleType, Task } from "./types.ts";

export interface PermissionDescriptor {
  readonly key: PermissionKey;
  readonly label: string;
  readonly group: string;
}

export const PERMISSION_DESCRIPTORS: readonly PermissionDescriptor[] = Object.freeze([
  { key: "tasks.create", label: "建立任務", group: "任務" },
  { key: "tasks.edit_own", label: "編輯自己任務", group: "任務" },
  { key: "tasks.edit_any", label: "編輯任意任務", group: "任務" },
  { key: "tasks.delete", label: "刪除任務", group: "任務" },
  { key: "tasks.assign", label: "指派負責人", group: "任務" },
  { key: "announcements.create", label: "發佈公告", group: "公告" },
  { key: "announcements.pin_or_delete_any", label: "置頂/刪公告", group: "公告" },
  { key: "schedule.manage", label: "管理行程與 Meeting", group: "行程" },
  { key: "meetings.manage", label: "管理會議與討論", group: "會議" },
  { key: "resources.manage", label: "管理 Drive 資源", group: "資源" },
  { key: "audit.view_all", label: "檢視全部 Audit Log", group: "稽核" },
  { key: "audit.export", label: "匯出 Audit Log", group: "稽核" },
  { key: "team.manage_permissions", label: "管理白名單與權限", group: "管理" },
  { key: "settings.manage", label: "管理後台設定", group: "管理" },
]);

export const PERMISSION_KEYS: readonly PermissionKey[] = Object.freeze(
  PERMISSION_DESCRIPTORS.map((item) => item.key),
);

/**
 * Create a PermissionMap by turning specified keys on and defaulting others to `baseValue`.
 * @param baseValue Default boolean value for all 14 keys.
 * @param overrides Partial overrides for specific permission keys.
 * @returns Complete 14-key PermissionMap.
 */
export function buildPermissionMap(
  baseValue: boolean,
  overrides: Partial<PermissionMap> = {},
): PermissionMap {
  const result = {} as PermissionMap;
  for (const key of PERMISSION_KEYS) {
    result[key] = overrides[key] ?? baseValue;
  }
  return result;
}

export const DEFAULT_ROLE_TEMPLATES: readonly RoleTemplate[] = Object.freeze([
  {
    role: "admin",
    label: "Admin 隊長 / 管理者",
    permissions: buildPermissionMap(true),
  },
  {
    role: "member",
    label: "Member 團隊組員",
    permissions: buildPermissionMap(true, {
      "tasks.delete": false,
      "announcements.pin_or_delete_any": false,
      "audit.export": false,
      "team.manage_permissions": false,
      "settings.manage": false,
    }),
  },
  {
    role: "advisor",
    label: "Advisor 指導老師（檢視與建議）",
    permissions: buildPermissionMap(false, {
      "schedule.manage": true,
      "meetings.manage": true,
      "audit.view_all": true,
    }),
  },
]);

/**
 * Resolve default permissions for a role from current database templates.
 * @param role Target role identifier.
 * @param templates Database role templates array.
 * @returns Cloned PermissionMap for the requested role.
 */
export function resolveRolePermissions(
  role: RoleType,
  templates: readonly RoleTemplate[] = DEFAULT_ROLE_TEMPLATES,
): PermissionMap {
  const matched = templates.find((t) => t.role === role) ?? DEFAULT_ROLE_TEMPLATES.find((t) => t.role === role);
  return { ...(matched ? matched.permissions : buildPermissionMap(false)) };
}

/**
 * Check whether a member currently holds a specific dynamic permission key.
 * @param user Active member profile or null.
 * @param key One of the 14 dynamic permission keys.
 * @returns True if authorized and active.
 */
export function hasPermission(user: MemberProfile | null, key: PermissionKey): boolean {
  if (!user || !user.is_active) return false;
  return Boolean(user.permissions[key]);
}

/**
 * Determine whether a member can edit a given task based on dynamic permissions.
 * @param user Active member profile.
 * @param task Target task record.
 * @returns True if member may edit any task or owns/is assigned to this task.
 */
export function canEditTask(user: MemberProfile | null, task: Task): boolean {
  if (!user || !user.is_active) return false;
  if (hasPermission(user, "tasks.edit_any")) return true;
  if (!hasPermission(user, "tasks.edit_own")) return false;
  return task.created_by === user.email || task.assignees.includes(user.email);
}

/**
 * Determine whether a member can pin or delete an announcement.
 * @param user Active member profile.
 * @param announcement Target announcement record.
 * @returns True when member has `announcements.pin_or_delete_any`.
 */
export function canModifyAnnouncement(user: MemberProfile | null, announcement: Announcement): boolean {
  if (!user || !user.is_active || !announcement.id) return false;
  return hasPermission(user, "announcements.pin_or_delete_any");
}
