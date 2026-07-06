/* ============================================================
   权限设置 · 数据与 API 模拟层 — pages_perm_data.jsx
   ------------------------------------------------------------
   定位：权限设置页（PermissionSettings，路由 perm）专用 mock 后端，承接已建 window.api。
   源真相：数据 1:1 移自 frontend/src/api/mocks.ts（permissions：roles / resourceGroups /
          menus / members / portfolios / parentProjects / settings）；
          方法语义 1:1 复刻 frontend/src/api/handlers.ts 的 /api/permissions* 路由。
   ⚠后端契约：getPermissions / updatePermissionSettings / updatePermissionRole（permissions|
            menuIds|workbench 合并）/ resetPermissionRole / add|removePermissionMemberIdentity
            对应 packages/api-client 同名契约。
   ============================================================ */

(function () {
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const delay = (v, ms = 130) => new Promise((res) => setTimeout(() => res(v), ms));
  const fail = (msg, ms = 130) => new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms));

  /* —— 母项目（身份「主创」的归属）—— */
  const PARENT = { pid: 'PRJ-2026-0137', name: '智能履约调度中台', portfolio: 'service' };

  /* —— 菜单树（与菜单管理同源，供「菜单可见性」逐项勾选）—— */
  const MENUS = [
    { id: 'wb-management', group: '管理工作台', icon: 'layout-dashboard', scope: 'workbench', sortOrder: 10, enabled: true, items: [
      { id: 'home', parentId: 'wb-management', routeId: 'home', label: '项目总览', icon: 'layout-dashboard', scope: 'workbench', kind: 'item', sortOrder: 10, enabled: true },
      { id: 'projects', parentId: 'wb-management', routeId: 'projects', label: '项目列表', icon: 'box', scope: 'workbench', kind: 'item', sortOrder: 20, enabled: true },
      { id: 'mgr-intent', parentId: 'wb-management', routeId: 'mgr-intent', label: '管理者意图', icon: 'pen-line', scope: 'workbench', kind: 'item', sortOrder: 40, enabled: true },
      { id: 'pool', parentId: 'wb-management', routeId: 'pool', label: '项目备选池', icon: 'inbox', scope: 'workbench', kind: 'item', sortOrder: 50, enabled: true },
      { id: 'charter', parentId: 'wb-management', routeId: 'charter', label: '自动立项', icon: 'clipboard-check', scope: 'workbench', kind: 'item', sortOrder: 60, enabled: true },
    ] },
    { id: 'wb-governance', group: '治理', icon: 'shield-check', scope: 'workbench', sortOrder: 20, enabled: true, items: [
      { id: 'knowledge', parentId: 'wb-governance', routeId: 'knowledge', label: '知识库', icon: 'library', scope: 'workbench', kind: 'item', sortOrder: 20, enabled: true },
      { id: 'portfolios', parentId: 'wb-governance', routeId: 'portfolios', label: '项目集管理', icon: 'folder-kanban', scope: 'workbench', kind: 'item', sortOrder: 60, enabled: true },
      { id: 'perm', parentId: 'wb-governance', routeId: 'perm', label: '权限', icon: 'user-cog', scope: 'workbench', kind: 'item', sortOrder: 70, enabled: true },
      { id: 'menu-admin', parentId: 'wb-governance', routeId: 'menu-admin', label: '菜单管理', icon: 'list-tree', scope: 'workbench', kind: 'item', sortOrder: 80, enabled: true },
    ] },
    { id: 'pm-planning', group: '规划工作台', icon: 'compass', scope: 'project_mother', sortOrder: 10, enabled: true, items: [
      { id: 'p-home', parentId: 'pm-planning', routeId: 'p-home', label: '项目主页', icon: 'layout-dashboard', scope: 'project_mother', kind: 'item', sortOrder: 10, enabled: true },
      { id: 'p-tree', parentId: 'pm-planning', routeId: 'p-tree', label: '目标树', icon: 'git-fork', scope: 'project_mother', kind: 'item', sortOrder: 20, enabled: true },
      { id: 'p-intervene', parentId: 'pm-planning', routeId: 'p-intervene', label: '介入工作台', icon: 'hand', scope: 'project_mother', kind: 'item', sortOrder: 30, enabled: true },
    ] },
    { id: 'pc-project', group: '项目工作台', icon: 'box', scope: 'project_child', sortOrder: 10, enabled: true, items: [
      { id: 'pc-home', parentId: 'pc-project', routeId: 'p-home', label: '项目主页', icon: 'box', scope: 'project_child', kind: 'item', sortOrder: 10, enabled: true },
      { id: 'pc-tree', parentId: 'pc-project', routeId: 'p-tree', label: '目标树', icon: 'git-fork', scope: 'project_child', kind: 'item', sortOrder: 20, enabled: true },
      { id: 'pc-task', parentId: 'pc-project', routeId: 'p-task', label: '执行事务池', icon: 'square-check-big', scope: 'project_child', kind: 'item', sortOrder: 40, enabled: true },
    ] },
  ];
  const ALL_MENU_IDS = MENUS.flatMap((s) => s.items.map((i) => i.id));

  /* —— 角色权限模板（5 个）—— */
  const ROLES = [
    { id: 'admin', name: '管理者', sub: '全平台最高权限 · 超级管理员', icon: 'shield-check', workbench: true, c: 'var(--blue-primary)', bg: 'var(--blue-tint)', badge: 'ADMIN', badgeBg: 'var(--blue-tint)', badgeC: 'var(--blue-deep)', permissions: { 'p-exec': 'edit' }, menuIds: ALL_MENU_IDS.slice() },
    { id: 'owner', name: '项目集负责人', sub: '对整个项目集负责', icon: 'crown', workbench: true, c: '#7C3AED', bg: '#F1ECFE', badge: 'OWNER', badgeBg: '#F1ECFE', badgeC: '#6D28D9', permissions: { 'p-exec': 'edit' }, menuIds: ALL_MENU_IDS.filter((id) => id !== 'perm' && id !== 'menu-admin') },
    { id: 'lead', name: '主创', sub: '母项目负责人', icon: 'pen-tool', workbench: true, c: 'var(--blue-primary)', bg: 'var(--blue-tint)', badge: 'LEAD', badgeBg: 'var(--blue-tint)', badgeC: 'var(--blue-deep)', permissions: { 'p-exec': 'edit' }, menuIds: ['home', 'projects', 'p-home', 'p-tree', 'p-intervene', 'pc-home', 'pc-tree', 'pc-task'] },
    { id: 'co', name: '共创', sub: '项目集成员', icon: 'users-round', workbench: false, c: 'var(--success)', bg: 'var(--success-bg)', badge: 'CO', badgeBg: 'var(--success-bg)', badgeC: 'var(--success)', permissions: { 'p-exec': 'edit' }, menuIds: ['pc-home', 'pc-tree', 'pc-task'] },
    { id: 'viewer', name: '查看者', sub: '只读浏览', icon: 'eye', workbench: false, c: 'var(--text-500)', bg: 'var(--neutral-bg)', badge: 'VIEWER', badgeBg: 'var(--neutral-bg)', badgeC: 'var(--text-500)', permissions: { 'p-exec': 'view' }, menuIds: ['home', 'projects', 'knowledge', 'p-home', 'p-tree'] },
  ];

  const RESOURCE_GROUPS = [
    { group: '项目工作台', icon: 'box', items: [{ id: 'p-exec', t: '执行事务', s: '事务执行' }] },
  ];

  const MEMBERS = [
    { id: 'U-1090', name: '陆衡', short: '陆', title: '审计观察员', caps: ['risk'], identities: [{ id: 1, role: 'viewer', pf: null, parent: null }] },
    { id: 'U-1042', name: '苏婧', short: '苏', title: '客户服务负责人', caps: ['service', 'product'], identities: [{ id: 2, role: 'owner', pf: 'service', parent: null }, { id: 3, role: 'lead', pf: 'service', parent: PARENT.pid, parentName: PARENT.name }] },
    { id: 'U-1305', name: '罗敏', short: '罗', title: '客服运营 · 知识库', caps: ['service', 'risk'], identities: [{ id: 4, role: 'co', pf: 'service', parent: null }] },
  ];

  const PORTFOLIOS = [{ id: 'service', name: '客户服务自动化' }, { id: 'growth', name: '增长项目集' }];
  const PARENT_PROJECTS = [{ pid: PARENT.pid, name: PARENT.name, portfolio: PARENT.portfolio }];

  const SEED = {
    settings: { fineGrainedEnabled: false },
    roles: ROLES, resourceGroups: RESOURCE_GROUPS, menus: MENUS,
    members: MEMBERS, portfolios: PORTFOLIOS, parentProjects: PARENT_PROJECTS,
  };

  // 可变副本（写操作作用于此）
  const db = clone(SEED);

  const findRole = (id) => db.roles.find((r) => r.id === id);
  const findMember = (id) => db.members.find((m) => m.id === id);
  const nextIdentityId = () => Math.max(0, ...db.members.flatMap((m) => m.identities.map((i) => i.id))) + 1;
  // 快照（对齐 handlers.permissionSnapshot：portfolios 收窄为 {id,name}）
  const snapshot = () => clone(db);

  const permApi = {
    getPermissions: () => delay(snapshot()),

    updatePermissionSettings: (body) => {
      db.settings = { fineGrainedEnabled: body.fineGrainedEnabled };
      return delay(clone(db.settings));
    },

    updatePermissionRole: (roleId, body) => {
      const role = findRole(roleId);
      if (!role) return fail('permission role not found');
      if (body.workbench !== undefined) role.workbench = body.workbench;
      if (body.permissions) role.permissions = { ...role.permissions, ...body.permissions };
      if (body.menuIds) role.menuIds = body.menuIds;
      return delay(clone(role));
    },

    resetPermissionRole: (roleId) => {
      const seed = SEED.roles.find((r) => r.id === roleId);
      const idx = db.roles.findIndex((r) => r.id === roleId);
      if (!seed || idx < 0) return fail('permission role not found');
      db.roles[idx] = clone(seed);
      return delay(clone(db.roles[idx]));
    },

    addPermissionMemberIdentity: (memberId, identity) => {
      const member = findMember(memberId);
      if (!member) return fail('permission member not found');
      member.identities.push({ id: nextIdentityId(), role: identity.role, pf: identity.pf ?? null, parent: identity.parent ?? null });
      return delay(clone(member));
    },

    removePermissionMemberIdentity: (memberId, identityId) => {
      const member = findMember(memberId);
      if (!member) return fail('permission member not found');
      member.identities = member.identities.filter((i) => i.id !== identityId);
      return delay(clone(member));
    },
  };

  window.api = Object.assign(window.api || {}, permApi);
})();
