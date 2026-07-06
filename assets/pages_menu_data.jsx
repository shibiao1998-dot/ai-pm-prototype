/* ============================================================
   菜单管理 · 数据与 API 模拟层 — pages_menu_data.jsx
   ------------------------------------------------------------
   定位：菜单管理页（MenuAdmin）专用 mock 后端，承接已建 window.api。
   源真相：数据 1:1 移自 frontend/src/api/mocks.ts（menuSections）；
          方法语义 1:1 复刻 frontend/src/api/handlers.ts 的 /api/menus 路由
          （GET 取树 / POST 新增分组|菜单项 / PATCH 改 / DELETE 删，含父子归属与重名/非空校验）。
   ⚠后端契约：getPermissionMenus / createPermissionMenu / updatePermissionMenu /
            deletePermissionMenu 对应 packages/api-client 同名契约。
   说明：本页编辑作用于独立 mock 菜单仓；原型侧栏导航仍走静态 NAV（shell.jsx），二者不联动
        （仓库侧由 getMyMenus 联动，原型未接动态菜单——属已知保真差，菜单管理页可独立演示完整 CRUD）。
   ============================================================ */

(function () {
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const delay = (v, ms = 120) => new Promise((res) => setTimeout(() => res(v), ms));
  const fail = (msg, ms = 120) => new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms));

  /* —— 菜单仓（可变；分组含 items；4 个 scope）—— */
  const MENUS_SEED = [
    {
      id: 'wb-management', group: '管理工作台', icon: 'layout-dashboard', scope: 'workbench', sortOrder: 10, enabled: true,
      items: [
        { id: 'home', parentId: 'wb-management', routeId: 'home', label: '项目总览', icon: 'layout-dashboard', scope: 'workbench', kind: 'item', sortOrder: 10, enabled: true },
        { id: 'projects', parentId: 'wb-management', routeId: 'projects', label: '项目列表', icon: 'box', scope: 'workbench', kind: 'item', sortOrder: 20, enabled: true },
        { id: 'mgr-intent', parentId: 'wb-management', routeId: 'mgr-intent', label: '管理者意图', icon: 'pen-line', scope: 'workbench', kind: 'item', sortOrder: 40, enabled: true },
        { id: 'pool', parentId: 'wb-management', routeId: 'pool', label: '项目备选池', icon: 'inbox', scope: 'workbench', kind: 'item', sortOrder: 50, enabled: true },
        { id: 'charter', parentId: 'wb-management', routeId: 'charter', label: '自动立项', icon: 'clipboard-check', scope: 'workbench', kind: 'item', sortOrder: 60, enabled: true },
      ],
    },
    {
      id: 'wb-governance', group: '治理', icon: 'shield-check', scope: 'workbench', sortOrder: 20, enabled: true,
      items: [
        { id: 'knowledge', parentId: 'wb-governance', routeId: 'knowledge', label: '经验资产库', icon: 'library', scope: 'workbench', kind: 'item', sortOrder: 20, enabled: true },
        { id: 'portfolios', parentId: 'wb-governance', routeId: 'portfolios', label: '项目集管理', icon: 'folder-kanban', scope: 'workbench', kind: 'item', sortOrder: 60, enabled: true },
        { id: 'perm', parentId: 'wb-governance', routeId: 'perm', label: '权限', icon: 'user-cog', scope: 'workbench', kind: 'item', sortOrder: 70, enabled: true },
        { id: 'menu-admin', parentId: 'wb-governance', routeId: 'menu-admin', label: '菜单管理', icon: 'list-tree', scope: 'workbench', kind: 'item', sortOrder: 80, enabled: true },
      ],
    },
    {
      id: 'pm-planning', group: '规划工作台', icon: 'compass', scope: 'project_mother', sortOrder: 10, enabled: true,
      items: [
        { id: 'p-home', parentId: 'pm-planning', routeId: 'p-home', label: '项目主页', icon: 'layout-dashboard', scope: 'project_mother', kind: 'item', sortOrder: 10, enabled: true },
        { id: 'p-tree', parentId: 'pm-planning', routeId: 'p-tree', label: '目标树', icon: 'git-fork', scope: 'project_mother', kind: 'item', sortOrder: 20, enabled: true },
        { id: 'p-intervene', parentId: 'pm-planning', routeId: 'p-intervene', label: '介入工作台', icon: 'hand', scope: 'project_mother', kind: 'item', sortOrder: 30, enabled: true },
      ],
    },
    {
      id: 'pc-project', group: '项目工作台', icon: 'box', scope: 'project_child', sortOrder: 10, enabled: true,
      items: [
        { id: 'pc-home', parentId: 'pc-project', routeId: 'p-home', label: '项目主页', icon: 'box', scope: 'project_child', kind: 'item', sortOrder: 10, enabled: true },
        { id: 'pc-tree', parentId: 'pc-project', routeId: 'p-tree', label: '目标树', icon: 'git-fork', scope: 'project_child', kind: 'item', sortOrder: 20, enabled: true },
        { id: 'pc-task', parentId: 'pc-project', routeId: 'p-task', label: '执行事务池', icon: 'square-check-big', scope: 'project_child', kind: 'item', sortOrder: 40, enabled: true },
      ],
    },
  ];

  const db = { menus: clone(MENUS_SEED) };
  const SCOPES = ['workbench', 'project_mother', 'project_child'];
  const bySort = (a, b) => (a.sortOrder || 0) - (b.sortOrder || 0);

  // 取菜单树：按 scope 分组、各组内排序（管理视图返回全部分组，便于增删与启停切换）
  function menuTree() {
    const scopes = {};
    SCOPES.forEach((sc) => { scopes[sc] = db.menus.filter((s) => s.scope === sc).sort(bySort).map((s) => ({ ...clone(s), items: [...s.items].sort(bySort) })); });
    return { scopes };
  }

  const menuApi = {
    getPermissionMenus: () => delay(menuTree()),

    createPermissionMenu: (body) => {
      if (db.menus.some((s) => s.id === body.id || s.items.some((it) => it.id === body.id))) return fail('permission menu already exists');
      if (body.kind === 'group') {
        db.menus.push({ id: body.id, group: body.label, icon: body.icon, scope: body.scope, sortOrder: body.sortOrder || 0, enabled: body.enabled !== false, items: [] });
        return delay({ id: body.id, parentId: null, routeId: body.routeId || null, label: body.label, icon: body.icon, scope: body.scope, kind: 'group', sortOrder: body.sortOrder || 0, enabled: body.enabled !== false });
      }
      const parent = db.menus.find((s) => s.id === body.parentId);
      if (!parent) return fail('menu parent group not found');
      const item = { id: body.id, parentId: body.parentId || null, routeId: body.routeId || null, label: body.label, icon: body.icon, scope: body.scope, kind: 'item', sortOrder: body.sortOrder || 0, enabled: body.enabled !== false };
      parent.items.push(item);
      return delay(clone(item));
    },

    updatePermissionMenu: (menuId, body) => {
      const section = db.menus.find((s) => s.id === menuId);
      if (section) {
        if (body.label !== undefined) section.group = body.label;
        if (body.icon !== undefined) section.icon = body.icon;
        if (body.scope !== undefined) section.scope = body.scope;
        if (body.sortOrder !== undefined) section.sortOrder = body.sortOrder;
        if (body.enabled !== undefined) section.enabled = body.enabled;
        return delay({ id: section.id, parentId: null, routeId: null, label: section.group, icon: section.icon, scope: section.scope, kind: 'group', sortOrder: section.sortOrder, enabled: section.enabled });
      }
      for (const parent of db.menus) {
        const item = parent.items.find((e) => e.id === menuId);
        if (!item) continue;
        if (body.parentId !== undefined && body.parentId !== item.parentId) {
          const nextParent = db.menus.find((e) => e.id === body.parentId);
          if (!nextParent) return fail('menu parent group not found');
          parent.items = parent.items.filter((e) => e.id !== menuId);
          item.parentId = body.parentId;
          nextParent.items.push(item);
        }
        if (body.routeId !== undefined) item.routeId = body.routeId;
        if (body.label !== undefined) item.label = body.label;
        if (body.icon !== undefined) item.icon = body.icon;
        if (body.scope !== undefined) item.scope = body.scope;
        if (body.sortOrder !== undefined) item.sortOrder = body.sortOrder;
        if (body.enabled !== undefined) item.enabled = body.enabled;
        return delay(clone(item));
      }
      return fail('permission menu not found');
    },

    deletePermissionMenu: (menuId) => {
      const si = db.menus.findIndex((s) => s.id === menuId);
      if (si >= 0) {
        if (db.menus[si].items.length) return fail('menu group still has children');
        db.menus.splice(si, 1);
        return delay({ id: menuId, deleted: true });
      }
      for (const section of db.menus) {
        const before = section.items.length;
        section.items = section.items.filter((it) => it.id !== menuId);
        if (section.items.length !== before) return delay({ id: menuId, deleted: true });
      }
      return fail('permission menu not found');
    },
  };

  window.api = Object.assign(window.api || {}, menuApi);
})();
