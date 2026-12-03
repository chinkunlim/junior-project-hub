/**
 * @file Team Responsibility Overview card: displays active team members, roles, and assigned responsibilities on the main dashboard.
 */
import type { MemberProfile } from "../../../domain/types.ts";
import { MonsterAvatarImg } from "../../components/MonsterAvatarImg.tsx";

const ROLE_ORDER: Record<MemberProfile["role"], number> = { admin: 0, member: 1, advisor: 2 };
const ROLE_LABEL: Record<MemberProfile["role"], string> = { admin: "組長", member: "組員", advisor: "指導老師" };

/**
 * Render a single member responsibility card with avatar, role badge, and responsibility summary.
 * @param props Active member profile record.
 * @returns Member card JSX.
 */
function MemberResponsibilityItem(props: { readonly member: MemberProfile }) {
  const { member } = props;
  const badgeTone = member.role === "admin" ? "good" : member.role === "advisor" ? "warn" : "";
  return (
    <div className="subcard stack" style={{ gap: 6, padding: "12px 14px" }}>
      <div className="row" style={{ gap: 10, alignItems: "center" }}>
        <MonsterAvatarImg email={member.email} size={34} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="row" style={{ gap: 6, alignItems: "center" }}>
            <strong style={{ fontSize: 14 }}>{member.display_name}</strong>
            <span className={`pill-tag ${badgeTone}`} style={{ fontSize: 11, padding: "1px 7px" }}>
              {ROLE_LABEL[member.role]}
            </span>
          </div>
        </div>
      </div>
      <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.5 }}>
        {member.responsibility || "尚未設定個人分工"}
      </div>
    </div>
  );
}

/**
 * Render the Team Responsibility section on the Overview dashboard so every member can see current role assignments.
 * @param props Active member profiles list.
 * @returns TeamResponsibilityCard section JSX.
 */
export function TeamResponsibilityCard(props: { readonly members: readonly MemberProfile[] }) {
  const activeMembers = [...props.members]
    .filter((m) => m.is_active)
    .sort((a, b) => (ROLE_ORDER[a.role] ?? 9) - (ROLE_ORDER[b.role] ?? 9) || a.display_name.localeCompare(b.display_name, "zh-Hant"));

  if (activeMembers.length === 0) return null;

  return (
    <div className="card stack" style={{ gap: 12 }}>
      <div className="card-head" style={{ marginBottom: 0 }}>
        <div>
          <div className="eyebrow">專題分工公告</div>
          <div className="h2">團隊成員與個人分工</div>
        </div>
        <span className="pill-tag">{activeMembers.length} 位成員</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 10 }}>
        {activeMembers.map((member) => (
          <MemberResponsibilityItem key={member.email} member={member} />
        ))}
      </div>
    </div>
  );
}
