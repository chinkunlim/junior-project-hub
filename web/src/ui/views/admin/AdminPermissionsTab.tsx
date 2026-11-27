/**
 * @file Admin Tab 2: Role Templates and Dynamic 14-Permission Matrix per member.
 */
import { PERMISSION_DESCRIPTORS } from "../../../domain/permissions.ts";
import type { MemberProfile, PermissionKey, PermissionMap, RoleTemplate, RoleType } from "../../../domain/types.ts";

/**
 * Render role templates editor and 14-permission dynamic matrix table.
 * @param props Role templates, member profiles, and permission update callbacks.
 * @returns Permissions Admin tab JSX.
 */
export function AdminPermissionsTab(props: {
  readonly roleTemplates: readonly RoleTemplate[];
  readonly members: readonly MemberProfile[];
  readonly onUpdateRoleTemplate: (role: RoleType, permissions: PermissionMap) => Promise<void>;
  readonly onUpdateMemberPerm: (email: string, patch: Partial<PermissionMap>) => Promise<void>;
}) {
  return (
    <div className="stack">
      <div className="card stack">
        <div className="card-head" style={{ marginBottom: 0 }}>
          <div>
            <div className="eyebrow">資料表：role_templates</div>
            <div className="h2">角色預設權限模板（Admin / Member / Advisor）</div>
          </div>
        </div>
        <div className="table-wrap">
          <table className="clean-table">
            <thead>
              <tr>
                <th>角色模板</th>
                {PERMISSION_DESCRIPTORS.map((d) => <th key={d.key} title={d.key}>{d.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {props.roleTemplates.map((tpl) => (
                <tr key={tpl.role}>
                  <td><strong>{tpl.role}</strong></td>
                  {PERMISSION_DESCRIPTORS.map((d) => (
                    <td key={d.key}>
                      <input
                        type="checkbox"
                        aria-label={`${tpl.role} ${d.key}`}
                        checked={Boolean(tpl.permissions[d.key])}
                        onChange={(e) =>
                          props.onUpdateRoleTemplate(tpl.role, {
                            ...tpl.permissions,
                            [d.key]: e.target.checked,
                          })
                        }
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card stack">
        <div className="card-head" style={{ marginBottom: 0 }}>
          <div>
            <div className="eyebrow">資料表：member_profiles.permissions（14 項動態細項權限 · 即時生效）</div>
            <div className="h2">個別組員動態細項權限矩陣</div>
          </div>
        </div>
        <div className="table-wrap">
          <table className="clean-table">
            <thead>
              <tr>
                <th>組員</th>
                {PERMISSION_DESCRIPTORS.map((d) => <th key={d.key} title={d.key}>{d.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {props.members.map((m) => (
                <tr key={m.email}>
                  <td>
                    <strong>{m.display_name}</strong>
                    <div className="mono small muted">{m.role}</div>
                  </td>
                  {PERMISSION_DESCRIPTORS.map((d) => (
                    <td key={d.key}>
                      <label className="switch">
                        <input
                          type="checkbox"
                          aria-label={`${m.display_name} ${d.key}`}
                          checked={Boolean(m.permissions[d.key as PermissionKey])}
                          onChange={(e) => props.onUpdateMemberPerm(m.email, { [d.key]: e.target.checked })}
                        />
                        <span className="slider" />
                      </label>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
