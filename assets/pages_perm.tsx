/* ============================================================
   权限设置（精细化重构）— pages_perm.tsx
   ------------------------------------------------------------
   源真相：frontend/src/v3/pages/PermissionSettings.tsx（反向移植，近逐字）。
   替换原型旧版 pages_b9_perm.jsx。<script data-presets="typescript,react"> 加载。
   改写：删 import（依赖走全局：React/Icon/Button/Card/Drawer/EmptyState/Skel/Toast/
   FeedbackEntry/Breadcrumb/api）；export→function；IIFE 隔离；注入图标补扫 effect。
   数据/接口见 pages_perm_data.jsx；样式 pages_perm.css 已替换为仓库版。
   ============================================================ */
(function () {
const WB_ROOT_LABEL = '管理工作台';

type PermLevel = "none" | "view" | "edit";
type PermMap = Record<string, PermLevel>;

const ROLE_RANK: Record<string, number> = { admin: 5, owner: 4, lead: 3, co: 2, viewer: 1 };
const PERM_RANK: Record<PermLevel, number> = { none: 0, view: 1, edit: 2 };
const ROLE_FILTERS: Array<{ id: "all" | PermissionRoleId; label: string }> = [
  { id: "all", label: "全部成员" },
  { id: "admin", label: "管理者" },
  { id: "owner", label: "项目集负责人" },
  { id: "lead", label: "主创" },
  { id: "co", label: "共创" },
  { id: "viewer", label: "查看者" },
];

function emptySnapshot(): PermissionSnapshotResponse {
  return {
    settings: { fineGrainedEnabled: false },
    roles: [],
    resourceGroups: [],
    menus: [],
    members: [],
    portfolios: [],
    parentProjects: [],
  };
}

function roleMap(roles: PermissionRoleItem[]): Record<string, PermissionRoleItem> {
  return Object.fromEntries(roles.map((role) => [role.id, role]));
}

function resourceFlat(groups: PermissionResourceGroup[]) {
  return groups.flatMap((group) => group.items);
}

function roleIdsOf(identities: PermissionMemberIdentity[]): PermissionRoleId[] {
  const ids = [...new Set(identities.map((identity) => identity.role))];
  return ids.sort((a, b) => ROLE_RANK[b] - ROLE_RANK[a]);
}

function primaryRole(identities: PermissionMemberIdentity[]): PermissionRoleId {
  return roleIdsOf(identities)[0] ?? "viewer";
}

function countPerms(perms: PermMap, resourceIds: string[]) {
  return resourceIds.reduce(
    (acc, id) => {
      if (perms[id] === "edit") acc.edit += 1;
      else if (perms[id] === "view") acc.view += 1;
      return acc;
    },
    { edit: 0, view: 0 },
  );
}

function unionPerms(identities: PermissionMemberIdentity[], roles: Record<string, PermissionRoleItem>, resourceIds: string[]): PermMap {
  const result = Object.fromEntries(resourceIds.map((id) => [id, "none" as PermLevel]));
  for (const identity of identities) {
    const permissions = roles[identity.role]?.permissions ?? {};
    for (const resourceId of resourceIds) {
      const next = permissions[resourceId] ?? "none";
      if (PERM_RANK[next] > PERM_RANK[result[resourceId]]) result[resourceId] = next;
    }
  }
  return result;
}

function nextPerm(current: PermLevel, kind: "view" | "edit"): PermLevel {
  if (kind === "view") return current === "view" || current === "edit" ? "none" : "view";
  return current === "edit" ? "view" : "edit";
}

function portfolioName(snapshot: PermissionSnapshotResponse, id: string | null | undefined): string | null {
  if (!id) return null;
  return snapshot.portfolios.find((item) => item.id === id)?.name ?? id;
}

function identityScope(snapshot: PermissionSnapshotResponse, identity: PermissionMemberIdentity): string {
  if (identity.role === "admin") return "跨全部项目集监督 · 平台级";
  if (identity.role === "viewer") return "只读浏览 · 平台级";
  const pf = portfolioName(snapshot, identity.pf) ?? "未指定项目集";
  if (identity.role === "owner") return `负责项目集 · ${pf}`;
  if (identity.role === "lead") return `主创 · ${identity.parentName || identity.parent || "未指定母项目"}（${pf}）`;
  return `所属项目集 · ${pf}`;
}

function memberWorkbench(identities: PermissionMemberIdentity[], roles: Record<string, PermissionRoleItem>): boolean {
  return identities.some((identity) => roles[identity.role]?.workbench);
}

function rolePill(identity: PermissionMemberIdentity, snapshot: PermissionSnapshotResponse, roles: Record<string, PermissionRoleItem>, key?: React.Key) {
  const role = roles[identity.role];
  if (!role) return null;
  const scope = identity.role === "lead" ? identity.parentName || identity.parent : portfolioName(snapshot, identity.pf);
  return (
    <span className="pm-id-pill" key={key} style={{ color: role.badgeC, background: role.badgeBg }}>
      <Icon name={role.icon} size={12} color={role.badgeC} />{role.name}{scope && <span className="pm-id-pill-pf"> · {scope}</span>}
    </span>
  );
}

function avatarColor(roleId: string, roles: Record<string, PermissionRoleItem>): string {
  return roles[roleId]?.c ?? "var(--text-400)";
}

interface PermMatrixProps {
  resources: PermissionResourceGroup[];
  perms: PermMap;
  workbench: boolean;
  editable: boolean;
  onToggle: (resourceId: string, kind: "view" | "edit") => void;
}

function PermMatrix({ resources, perms, workbench, editable, onToggle }: PermMatrixProps) {
  const managementIds = resources[0]?.items.map((item) => item.id) ?? [];
  const cell = (itemTitle: string, resourceId: string, kind: "view" | "edit") => {
    const value = perms[resourceId] ?? "none";
    const active = kind === "view" ? value === "view" || value === "edit" : value === "edit";
    return (
      <button
        className="pm-check"
        data-on={active}
        data-kind={kind}
        disabled={!editable}
        onClick={() => editable && onToggle(resourceId, kind)}
        aria-label={`${itemTitle}-${kind}`}
      >
        {active && <Icon name="check" size={14} color="#fff" />}
      </button>
    );
  };

  return (
    <div className="pm-matrix">
      <div className="pm-matrix-head">
        <span className="lbl">资源 / 模块</span>
        <span className="c view">查看</span>
        <span className="c edit">编辑</span>
      </div>
      {resources.map((group) => (
        <React.Fragment key={group.group}>
          <div className="pm-matrix-group-t"><Icon name={group.icon} size={13} color="var(--text-500)" />{group.group}</div>
          {group.items.map((item) => {
            const blocked = !workbench && managementIds.includes(item.id);
            return (
              <div className="pm-matrix-row" key={item.id}>
                <div>
                  <div className="pm-matrix-name">{item.t}</div>
                  {item.s && <div className="pm-matrix-sub">{item.s}</div>}
                  {item.scoped && <div className="pm-matrix-note"><Icon name="info" size={11} color="#7C3AED" />按身份作用域限制边界</div>}
                  {blocked && <div className="pm-matrix-note" style={{ color: "var(--text-400)" }}><Icon name="lock" size={11} color="var(--text-400)" />无工作台准入</div>}
                </div>
                <div className="pm-cell">{cell(item.t, item.id, "view")}</div>
                <div className="pm-cell">{cell(item.t, item.id, "edit")}</div>
              </div>
            );
          })}
        </React.Fragment>
      ))}
    </div>
  );
}

interface MenuMatrixProps {
  menus: PermissionMenuSection[];
  menuIds: string[];
  editable: boolean;
  onToggle: (menuId: string) => void;
}

function MenuMatrix({ menus = [], menuIds = [], editable, onToggle }: MenuMatrixProps) {
  const selected = new Set(menuIds);
  return (
    <div className="pm-matrix">
      <div className="pm-matrix-head" style={{ gridTemplateColumns: "1fr 58px" }}>
        <span className="lbl">菜单</span>
        <span className="c edit">可见</span>
      </div>
      {menus.map((group) => (
        <React.Fragment key={group.id}>
          <div className="pm-matrix-group-t"><Icon name={group.icon} size={13} color="var(--text-500)" />{group.group}</div>
          {group.items.map((item) => (
            <div className="pm-matrix-row" style={{ gridTemplateColumns: "1fr 58px" }} key={item.id}>
              <div>
                <div className="pm-matrix-name">{item.label}</div>
                <div className="pm-matrix-sub">{item.routeId || item.id}</div>
              </div>
              <div className="pm-cell">
                <button
                  className="pm-check"
                  data-on={selected.has(item.id)}
                  data-kind="edit"
                  disabled={!editable}
                  onClick={() => editable && onToggle(item.id)}
                  aria-label={`${item.label}-menu`}
                >
                  {selected.has(item.id) && <Icon name="check" size={14} color="#fff" />}
                </button>
              </div>
            </div>
          ))}
        </React.Fragment>
      ))}
    </div>
  );
}

interface RoleDrawerProps {
  role: PermissionRoleItem | null;
  resources: PermissionResourceGroup[];
  menus: PermissionMenuSection[];
  editable: boolean;
  memberCount: number;
  onTogglePermission: (role: PermissionRoleItem, resourceId: string, kind: "view" | "edit") => void;
  onToggleMenu: (role: PermissionRoleItem, menuId: string) => void;
  onToggleWorkbench: (role: PermissionRoleItem) => void;
  onReset: (role: PermissionRoleItem) => void;
  onClose: () => void;
}

function RoleDrawer({ role, resources, menus, editable, memberCount, onTogglePermission, onToggleMenu, onToggleWorkbench, onReset, onClose }: RoleDrawerProps) {
  if (!role) return null;
  return (
    <Drawer
      open
      onClose={onClose}
      width={560}
      title={`${role.name} · 权限模板`}
      sub={`${role.badge} · ${memberCount} 名成员继承该模板`}
      icon={{ name: role.icon, color: role.c }}
      footer={
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="t-micro" style={{ color: "var(--text-400)", flex: 1 }}>
            {editable ? "修改后立即写入权限配置，并影响所有持有该角色的成员。" : "开启顶部「精细化权限控制」后可编辑模板。"}
          </span>
          {editable && <Button variant="secondary" size="sm" icon="rotate-ccw" onClick={() => onReset(role)}>恢复默认模板</Button>}
        </div>
      }
    >
      <div className="pm-dr-hero">
        <span className="pm-dr-avatar" style={{ background: role.c }}><Icon name={role.icon} size={20} color="#fff" /></span>
        <div style={{ minWidth: 0 }}>
          <div className="pm-dr-name">{role.name}</div>
          <div className="pm-dr-sub">{role.sub}</div>
        </div>
      </div>

      <div className="pm-dr-label"><Icon name="log-in" size={14} color="var(--text-400)" />工作台准入</div>
      <div className="pm-wb-toggle">
        <span className="pm-toggle-ico" style={{ width: 34, height: 34, background: "#fff", border: "1px solid var(--border-200)" }}>
          <Icon name={role.workbench ? "check-circle-2" : "minus-circle"} size={17} color={role.workbench ? "var(--success)" : "var(--text-400)"} />
        </span>
        <div className="pm-wb-toggle-main">
          <div className="pm-wb-toggle-t">可进入「管理工作台」</div>
          <div className="pm-wb-toggle-s">{role.workbench ? "该角色可进入管理工作台" : "该角色仅能进入项目工作台"}</div>
        </div>
        <button className="pm-switch" data-on={role.workbench} disabled={!editable} onClick={() => editable && onToggleWorkbench(role)} aria-label={`${role.name}-workbench`}>
          <span className="pm-switch-knob" />
        </button>
      </div>

      <div className="pm-dr-label"><Icon name="sliders-horizontal" size={14} color="var(--text-400)" />模块权限 · 查看 / 编辑</div>
      <PermMatrix
        resources={resources}
        perms={role.permissions}
        workbench={role.workbench}
        editable={editable}
        onToggle={(resourceId, kind) => onTogglePermission(role, resourceId, kind)}
      />
      <div className="pm-dr-label"><Icon name="list-tree" size={14} color="var(--text-400)" />菜单可见性</div>
      <MenuMatrix
        menus={menus}
        menuIds={role.menuIds}
        editable={editable}
        onToggle={(menuId) => onToggleMenu(role, menuId)}
      />
    </Drawer>
  );
}

interface MemberDrawerProps {
  snapshot: PermissionSnapshotResponse;
  member: PermissionMemberItem | null;
  editable: boolean;
  onAddIdentity: (memberId: string, identity: { role: PermissionRoleId; pf: string | null; parent: string | null }) => void;
  onRemoveIdentity: (memberId: string, identityId: number) => void;
  onOpenRole: (roleId: PermissionRoleId) => void;
  onEnterProject?: PageProps["onEnterProject"];
  onClose: () => void;
}

function MemberDrawer({ snapshot, member, editable, onAddIdentity, onRemoveIdentity, onOpenRole, onEnterProject, onClose }: MemberDrawerProps) {
  const [roleId, setRoleId] = React.useState<PermissionRoleId | null>(null);
  const [portfolioId, setPortfolioId] = React.useState("");
  const [parentId, setParentId] = React.useState("");
  const roles = React.useMemo(() => roleMap(snapshot.roles), [snapshot.roles]);
  React.useEffect(() => {
    setRoleId(null);
    setPortfolioId("");
    setParentId("");
  }, [member?.id]);
  if (!member) return null;

  const identities = member.identities;
  const primary = primaryRole(identities);
  const union = unionPerms(identities, roles, resourceFlat(snapshot.resourceGroups).map((item) => item.id));
  const workbench = memberWorkbench(identities, roles);
  const needsPortfolio = roleId === "owner" || roleId === "lead" || roleId === "co";
  const needsParent = roleId === "lead";
  const parentOptions = snapshot.parentProjects.filter((project) => project.portfolio === portfolioId);
  const canAdd = !!roleId && (!needsPortfolio || !!portfolioId) && (!needsParent || !!parentId);
  const mainRole = roles[primary];

  const duplicate = (nextRole: PermissionRoleId, nextPf: string | null, nextParent: string | null) =>
    identities.some((identity) => identity.role === nextRole && identity.pf === nextPf && identity.parent === nextParent);

  const doAdd = () => {
    if (!roleId) return;
    const nextPf = needsPortfolio ? portfolioId : null;
    const nextParent = needsParent ? parentId : null;
    if (duplicate(roleId, nextPf, nextParent)) return;
    onAddIdentity(member.id, { role: roleId, pf: nextPf, parent: nextParent });
    setRoleId(null);
    setPortfolioId("");
    setParentId("");
  };

  return (
    <Drawer
      open
      onClose={onClose}
      width={640}
      title={`${member.name} · 权限身份`}
      sub={`${member.id} · ${member.title}`}
      icon={{ name: mainRole?.icon ?? "user", color: mainRole?.c ?? "var(--blue-primary)" }}
    >
      <div className="pm-dr-hero">
        <span className="pm-dr-avatar" style={{ background: avatarColor(primary, roles) }}>{member.short}</span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="pm-dr-name">{member.name}</div>
          <div className="pm-dr-sub">{member.title}</div>
        </div>
        {mainRole && <Button variant="secondary" size="sm" icon="sliders-horizontal" onClick={() => onOpenRole(primary)}>维护「{mainRole.name}」权限</Button>}
      </div>

      <div className="pm-dr-label"><Icon name="contact" size={14} color="var(--text-400)" />身份 · 角色 × 作用域</div>
      <div className="pm-id-list">
        {identities.length === 0 && <div className="pm-id-empty"><Icon name="user-x" size={15} color="var(--text-400)" />暂无任何身份 · 该成员当前无访问权限</div>}
        {identities.map((identity) => {
          const role = roles[identity.role];
          if (!role) return null;
          return (
            <div className="pm-id-row" key={identity.id}>
              <span className="pm-id-row-ico" style={{ background: role.bg }}><Icon name={role.icon} size={15} color={role.c} /></span>
              <div className="pm-id-row-main">
                <div className="pm-id-row-role" style={{ color: role.c }}>{role.name}</div>
                <div className="pm-id-row-scope">{identityScope(snapshot, identity)}</div>
              </div>
              {editable && (
                <button className="pm-id-remove" onClick={() => onRemoveIdentity(member.id, identity.id)} aria-label={`移除身份-${identity.id}`}>
                  <Icon name="x" size={14} color="var(--text-400)" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {editable && (
        <div className="pm-addid">
          <div className="pm-addid-t"><Icon name="plus" size={13} color="var(--blue-primary)" />添加身份</div>
          <div className="pm-addid-roles">
            {snapshot.roles.map((role) => (
              <button key={role.id} className="pm-addid-role" data-on={roleId === role.id} onClick={() => { setRoleId(role.id); setPortfolioId(""); setParentId(""); }}>
                <Icon name={role.icon} size={13} color={roleId === role.id ? role.c : "var(--text-500)"} />{role.name}
              </button>
            ))}
          </div>
          {needsPortfolio && (
            <div className="pm-addid-pf">
              <span className="pm-addid-pf-lbl">{needsParent ? "1. 选择项目集" : "选择项目集"}</span>
              <div className="pm-addid-pf-opts">
                {snapshot.portfolios.map((portfolio) => {
                  const isDuplicate = !needsParent && !!roleId && duplicate(roleId, portfolio.id, null);
                  return (
                    <button key={portfolio.id} className="pm-addid-pf-opt" data-on={portfolioId === portfolio.id} disabled={isDuplicate} onClick={() => { setPortfolioId(portfolio.id); setParentId(""); }}>
                      {portfolio.name}{isDuplicate && <span className="pm-addid-dup">已有</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {needsParent && portfolioId && (
            <div className="pm-addid-pf">
              <span className="pm-addid-pf-lbl">2. 选择母项目</span>
              <div className="pm-addid-pf-opts">
                {parentOptions.map((project) => {
                  const isDuplicate = !!roleId && duplicate(roleId, portfolioId, project.pid);
                  return (
                    <button key={project.pid} className="pm-addid-pf-opt" data-on={parentId === project.pid} disabled={isDuplicate} onClick={() => setParentId(project.pid)}>
                      {project.name}{isDuplicate && <span className="pm-addid-dup">已有</span>}
                    </button>
                  );
                })}
                {parentOptions.length === 0 && <span className="t-micro" style={{ color: "var(--text-400)" }}>该项目集暂无母项目</span>}
              </div>
            </div>
          )}
          {roleId && (
            <div className="pm-addid-acts">
              <Button variant="primary" size="sm" icon="check" disabled={!canAdd} onClick={doAdd}>添加身份</Button>
              <Button variant="text" size="sm" onClick={() => { setRoleId(null); setPortfolioId(""); setParentId(""); }}>取消</Button>
            </div>
          )}
        </div>
      )}

      <div className="pm-dr-label" style={{ marginTop: 20 }}><Icon name="log-in" size={14} color="var(--text-400)" />工作台准入与归属</div>
      <div className="pm-dr-caps" style={{ padding: "12px 14px" }}>
        <div className={`pm-cap${workbench ? "" : " off"}`}>
          <Icon name={workbench ? "check-circle-2" : "minus-circle"} size={16} color={workbench ? "var(--success)" : "var(--text-400)"} className="pm-cap-ico" />
          <span className="pm-cap-t">{workbench ? "可进入「管理工作台」" : "不可进入管理工作台 · 仅项目工作台"}</span>
        </div>
        {snapshot.parentProjects
          .filter((project) => identities.some((identity) => identity.parent === project.pid))
          .map((project) => (
            <button
              className="pm-belong"
              key={project.pid}
              style={{ paddingLeft: 26, marginTop: 8, border: "none", background: "transparent", cursor: "pointer" }}
              onClick={() => onEnterProject?.(project.pid, { name: project.name, pid: project.pid, pf: project.portfolio, portfolio: project.portfolio, portfolioName: portfolioName(snapshot, project.portfolio) })}
            >
              <Icon name="box" size={13} color="var(--blue-primary)" />负责母项目 · {project.name}<span className="mono">{project.pid}</span><Icon name="arrow-up-right" size={12} color="var(--text-400)" />
            </button>
          ))}
      </div>

      <div className="pm-dr-label" style={{ marginTop: 20 }}><Icon name="shield-check" size={14} color="var(--text-400)" />有效权限 · 全部身份并集</div>
      <div className="pm-inherit-note"><Icon name="info" size={14} color="var(--blue-primary)" />权限由各身份对应角色模板取并集（按最高）得来。要调整某档权限，请在对应角色的权限模板中修改。</div>
      <PermMatrix resources={snapshot.resourceGroups} perms={union} workbench={workbench} editable={false} onToggle={() => {}} />
    </Drawer>
  );
}

function PermissionSettings({ onNavigate, onEnterProject }: PageProps) {
  void onNavigate;
  React.useEffect(() => { refreshIcons(); const t = setTimeout(() => { try { window.lucide && window.lucide.createIcons({ attrs: { 'stroke-width': 1.5 } }); } catch (e) {} }, 0); return () => clearTimeout(t); });
  const [snapshot, setSnapshot] = React.useState<PermissionSnapshotResponse>(() => emptySnapshot());
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [roleFilter, setRoleFilter] = React.useState<"all" | PermissionRoleId>("all");
  const [query, setQuery] = React.useState("");
  const [activeRoleId, setActiveRoleId] = React.useState<PermissionRoleId | null>(null);
  const [activeMemberId, setActiveMemberId] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<ToastPayload | null>(null);

  const roles = React.useMemo(() => roleMap(snapshot.roles), [snapshot.roles]);
  const resourceIds = React.useMemo(() => resourceFlat(snapshot.resourceGroups).map((item) => item.id), [snapshot.resourceGroups]);
  const activeRole = activeRoleId ? roles[activeRoleId] ?? null : null;
  const activeMember = snapshot.members.find((member) => member.id === activeMemberId) ?? null;
  const custom = snapshot.settings.fineGrainedEnabled;

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSnapshot(await api.getPermissions());
    } catch (err) {
      setError(err instanceof Error ? err.message : "权限数据加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const replaceRole = (next: PermissionRoleItem) => {
    setSnapshot((prev) => ({ ...prev, roles: prev.roles.map((role) => role.id === next.id ? next : role) }));
  };

  const replaceMember = (next: PermissionMemberItem) => {
    setSnapshot((prev) => ({ ...prev, members: prev.members.map((member) => member.id === next.id ? next : member) }));
  };

  const roleMemberCount = (roleId: string) => snapshot.members.filter((member) => member.identities.some((identity) => identity.role === roleId)).length;

  const members = snapshot.members.filter((member) => {
    if (roleFilter !== "all" && !member.identities.some((identity) => identity.role === roleFilter)) return false;
    if (!query) return true;
    return `${member.name} ${member.id} ${member.title}`.toLowerCase().includes(query.toLowerCase());
  });

  const toggleCustom = async () => {
    const next = !custom;
    setSnapshot((prev) => ({ ...prev, settings: { fineGrainedEnabled: next } }));
    try {
      const settings = await api.updatePermissionSettings({ fineGrainedEnabled: next });
      setSnapshot((prev) => ({ ...prev, settings }));
      setToast({ msg: next ? "已开启精细化权限控制" : "已关闭精细化权限控制" });
    } catch {
      setSnapshot((prev) => ({ ...prev, settings: { fineGrainedEnabled: custom } }));
      setToast({ msg: "权限开关保存失败" });
    }
  };

  const toggleRolePermission = async (role: PermissionRoleItem, resourceId: string, kind: "view" | "edit") => {
    const permissions = { ...role.permissions, [resourceId]: nextPerm(role.permissions[resourceId] ?? "none", kind) };
    try {
      replaceRole(await api.updatePermissionRole(role.id, { permissions }));
      setToast({ msg: `已更新「${role.name}」权限模板` });
    } catch {
      setToast({ msg: "角色权限保存失败" });
    }
  };

  const toggleRoleMenu = async (role: PermissionRoleItem, menuId: string) => {
    const selected = new Set(role.menuIds);
    if (selected.has(menuId)) selected.delete(menuId);
    else selected.add(menuId);
    try {
      replaceRole(await api.updatePermissionRole(role.id, { menuIds: [...selected] }));
      setToast({ msg: `已更新「${role.name}」菜单可见性` });
    } catch {
      setToast({ msg: "角色菜单保存失败" });
    }
  };

  const toggleWorkbench = async (role: PermissionRoleItem) => {
    try {
      replaceRole(await api.updatePermissionRole(role.id, { workbench: !role.workbench }));
      setToast({ msg: `已更新「${role.name}」工作台准入` });
    } catch {
      setToast({ msg: "工作台准入保存失败" });
    }
  };

  const resetRole = async (role: PermissionRoleItem) => {
    try {
      replaceRole(await api.resetPermissionRole(role.id));
      setToast({ msg: `已恢复「${role.name}」默认权限模板` });
    } catch {
      setToast({ msg: "默认权限恢复失败" });
    }
  };

  const addIdentity = async (memberId: string, identity: { role: PermissionRoleId; pf: string | null; parent: string | null }) => {
    try {
      replaceMember(await api.addPermissionMemberIdentity(memberId, identity));
      setToast({ msg: "已添加身份 · 权限按并集继承" });
    } catch {
      setToast({ msg: "身份添加失败" });
    }
  };

  const removeIdentity = async (memberId: string, identityId: number) => {
    try {
      replaceMember(await api.removePermissionMemberIdentity(memberId, identityId));
      setToast({ msg: "已移除身份 · 权限已重新计算" });
    } catch {
      setToast({ msg: "身份移除失败" });
    }
  };

  const roleCounts = Object.fromEntries(ROLE_FILTERS.slice(1).map((filter) => [filter.id, roleMemberCount(filter.id)]));

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: WB_ROOT_LABEL }, { label: '治理' }, { label: '权限' }]} />
      <div className="page-head">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="page-head-ico"><Icon name="shield-check" size={22} color="var(--blue-primary)" /></span>
          <div><h1 className="t-h1">权限</h1></div>
        </div>
        <div className="page-head-right">
          <FeedbackEntry
            context={{ scene: "权限", did: "RBAC：角色 = 权限模板，成员持有角色 × 项目集身份并继承权限", ask: "角色模板、成员身份或资源边界" }}
            onClick={() => {}}
          />
        </div>
      </div>

      {loading ? (
        <>
          <div className="pm-compare">{[0, 1, 2, 3].map((item) => <Card key={item} style={{ padding: 18 }}><Skel w="50%" h={18} /><Skel w="100%" h={110} style={{ marginTop: 14 }} /></Card>)}</div>
          <Card style={{ padding: 18, marginTop: 16 }}>{[0, 1, 2, 3].map((item) => <Skel key={item} w="100%" h={44} style={{ marginBottom: 10 }} />)}</Card>
        </>
      ) : error ? (
        <Card><EmptyState glyph="shield-alert" title="权限数据加载失败" desc={error} action={<Button variant="secondary" icon="rotate-ccw" onClick={load}>重新加载</Button>} /></Card>
      ) : (
        <>
          <div className="pm-toggle-bar" data-on={custom}>
            <span className="pm-toggle-ico"><Icon name="sliders-horizontal" size={19} color={custom ? "var(--blue-primary)" : "var(--text-500)"} /></span>
            <div className="pm-toggle-main">
              <div className="pm-toggle-t">精细化权限控制<span className="pm-toggle-state" style={{ color: custom ? "var(--blue-primary)" : "var(--text-400)" }}>{custom ? "已开启" : "已关闭"}</span></div>
              <div className="pm-toggle-s">{custom ? "可维护角色权限模板，并增删成员身份。" : "关闭时全部只读。开启后可编辑角色模板并增删成员身份。"}</div>
            </div>
            <button className="pm-switch" data-on={custom} onClick={toggleCustom} aria-label="权限精细化开关"><span className="pm-switch-knob" /></button>
          </div>

          <div className="pm-sec-label"><Icon name="layers" size={14} color="var(--text-400)" />角色权限模板 · 点击集中维护</div>
          <div className="pm-rolelist">
            {snapshot.roles.map((role) => {
              const sum = countPerms(role.permissions, resourceIds);
              const none = resourceIds.length - sum.edit - sum.view;
              return (
                <button className="pm-rolerow" key={role.id} onClick={() => setActiveRoleId(role.id)}>
                  <span className="pm-rolerow-ico" style={{ background: role.bg }}><Icon name={role.icon} size={20} color={role.c} /></span>
                  <div className="pm-rolerow-main">
                    <div className="pm-rolerow-name">{role.name}<span className="pm-rolerow-badge" style={{ background: role.badgeBg, color: role.badgeC }}>{role.badge}</span></div>
                    <div className="pm-rolerow-sub">{role.sub}</div>
                  </div>
                  <span className={`pm-persona-access pm-rolerow-access ${role.workbench ? "can" : "cannot"}`}><Icon name={role.workbench ? "check" : "x"} size={11} color={role.workbench ? "var(--success)" : "var(--text-500)"} />{role.workbench ? "可进工作台" : "仅专属"}</span>
                  <div className="pm-rolerow-perms">
                    <div className="pm-rolerow-perm"><span className="v edit">{sum.edit}</span><span className="k">编辑</span></div>
                    <div className="pm-rolerow-perm"><span className="v">{sum.view}</span><span className="k">查看</span></div>
                    <div className="pm-rolerow-perm"><span className="v" style={{ color: "var(--text-400)" }}>{none}</span><span className="k">无权限</span></div>
                  </div>
                  <span className="pm-rolerow-members">{roleMemberCount(role.id)} 名成员</span>
                  <span className="pm-rolerow-cta">维护权限<Icon name="chevron-right" size={15} color="var(--blue-primary)" /></span>
                </button>
              );
            })}
          </div>

          <div className="pm-sec-label" style={{ marginTop: 20 }}><Icon name="users" size={14} color="var(--text-400)" />成员与身份 · 一人可跨项目集持有多个身份</div>
          <div className="b8-toolbar">
            <div className="b8-search">
              <Icon name="search" size={17} color="var(--text-400)" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="检索成员：姓名 / 工号 / 职务 / 项目..." />
              {query && <button className="icon-btn" style={{ width: 26, height: 26 }} onClick={() => setQuery("")}><Icon name="x" size={15} color="var(--text-400)" /></button>}
            </div>
            <div className="b8-seg">
              {ROLE_FILTERS.map((filter) => (
                <button key={filter.id} className="b8-seg-btn" data-on={roleFilter === filter.id} onClick={() => setRoleFilter(filter.id)}>
                  {filter.label}{filter.id !== "all" && <span style={{ marginLeft: 5, fontFamily: "var(--font-mono)", color: "var(--text-400)" }}>{roleCounts[filter.id] ?? 0}</span>}
                </button>
              ))}
            </div>
          </div>
          <div className="b8-count">共 <span className="mono">{members.length}</span> 名成员{query && <> · 匹配「{query}」</>}</div>

          {members.length === 0 ? (
            <Card><EmptyState glyph="users" title="无匹配成员" desc="换个姓名、工号、职务或角色试试。" action={<Button variant="secondary" icon="rotate-ccw" onClick={() => { setQuery(""); setRoleFilter("all"); }}>清除筛选</Button>} /></Card>
          ) : (
            <div className="st-tablewrap">
              <table className="dtable">
                <thead><tr>
                  <th><span className="th-in">成员 / 职务</span></th>
                  <th><span className="th-in">身份（角色 × 项目集）</span></th>
                  <th><span className="th-in">工作台准入</span></th>
                  <th><span className="th-in">继承权限</span></th>
                  <th style={{ width: 44 }}></th>
                </tr></thead>
                <tbody>
                  {members.map((member) => {
                    const primary = primaryRole(member.identities);
                    const workbench = memberWorkbench(member.identities, roles);
                    const sum = countPerms(unionPerms(member.identities, roles, resourceIds), resourceIds);
                    return (
                      <tr key={member.id} style={{ cursor: "pointer" }} onClick={() => setActiveMemberId(member.id)}>
                        <td>
                          <div className="pm-member-name">
                            <span className="pm-avatar" style={{ background: avatarColor(primary, roles) }}>{member.short}</span>
                            <div className="pm-member-main">
                              <div className="pm-member-t">{member.name}</div>
                              <div className="pm-member-id">{member.id} · {member.title}</div>
                            </div>
                          </div>
                        </td>
                        <td><div className="pm-id-cell">{member.identities.length ? member.identities.map((identity, index) => rolePill(identity, snapshot, roles, index)) : <span className="t-micro" style={{ color: "var(--text-400)" }}>无身份</span>}</div></td>
                        <td><span className={`pm-wb ${workbench ? "yes" : "no"}`}><Icon name={workbench ? "check-circle-2" : "x-circle"} size={14} color={workbench ? "var(--success)" : "var(--text-400)"} />{workbench ? "可进入" : "仅专属"}</span></td>
                        <td>
                          <span className="pm-perm-sum">
                            <span className="pm-perm-chip edit"><Icon name="pencil" size={11} color="var(--blue-primary)" />编辑 {sum.edit}</span>
                            <span className="pm-perm-chip view"><Icon name="eye" size={11} color="var(--text-500)" />查看 {sum.view}</span>
                          </span>
                        </td>
                        <td><span className="cb-bar-cta"><Icon name="chevron-right" size={16} color="var(--text-400)" /></span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <RoleDrawer
        role={activeRole}
        resources={snapshot.resourceGroups}
        menus={snapshot.menus ?? []}
        editable={custom}
        memberCount={activeRole ? roleMemberCount(activeRole.id) : 0}
        onTogglePermission={toggleRolePermission}
        onToggleMenu={toggleRoleMenu}
        onToggleWorkbench={toggleWorkbench}
        onReset={resetRole}
        onClose={() => setActiveRoleId(null)}
      />
      <MemberDrawer
        snapshot={snapshot}
        member={activeMember}
        editable={custom}
        onAddIdentity={addIdentity}
        onRemoveIdentity={removeIdentity}
        onOpenRole={(roleId) => { setActiveMemberId(null); setActiveRoleId(roleId); }}
        onEnterProject={onEnterProject}
        onClose={() => setActiveMemberId(null)}
      />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}



Object.assign(window, { PermissionSettings });
})();
