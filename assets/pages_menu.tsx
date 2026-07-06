/* ============================================================
   菜单管理 — pages_menu.tsx
   ------------------------------------------------------------
   源真相：frontend/src/v3/pages/MenuAdmin.tsx（反向移植，近逐字）。
   <script data-presets="typescript,react"> 加载。改写：删 import（依赖走全局：
   React/Icon/Button/Card/Skel/EmptyState/Toast/Breadcrumb/api）；export→function；
   IIFE 隔离；注入图标补扫 effect。数据/接口见 pages_menu_data.jsx。
   ============================================================ */
(function () {

type MenuNode = PermissionMenuItem & { group?: string };

const SCOPE_LABELS: Record<PermissionMenuScope, string> = {
  workbench: "管理工作台",
  project_mother: "规划工作台",
  project_child: "项目工作台",
};

const EMPTY_FORM: PermissionMenuWriteInput = {
  id: "",
  parentId: null,
  routeId: "",
  label: "",
  icon: "circle",
  scope: "workbench",
  kind: "item",
  sortOrder: 10,
  enabled: true,
};

function flatten(sections: PermissionMenuSection[]): MenuNode[] {
  return sections.flatMap((section) => [
    {
      id: section.id,
      parentId: null,
      routeId: null,
      label: section.group,
      icon: section.icon,
      scope: section.scope,
      kind: "group" as const,
      sortOrder: section.sortOrder,
      enabled: section.enabled,
      group: section.group,
    },
    ...section.items.map((item) => ({ ...item, group: section.group })),
  ]);
}

function sectionsOf(snapshot: PermissionMenuSection[] | null, scope: PermissionMenuScope) {
  return (snapshot ?? []).filter((section) => section.scope === scope);
}

function MenuAdmin({ onNavigate }: PageProps) {
  void onNavigate;
  React.useEffect(() => { refreshIcons(); const t = setTimeout(() => { try { window.lucide && window.lucide.createIcons({ attrs: { 'stroke-width': 1.5 } }); } catch (e) {} }, 0); return () => clearTimeout(t); });
  const [sections, setSections] = React.useState<PermissionMenuSection[] | null>(null);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [form, setForm] = React.useState<PermissionMenuWriteInput>(EMPTY_FORM);
  const [creating, setCreating] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [toast, setToast] = React.useState<ToastPayload | null>(null);

  const nodes = React.useMemo(() => flatten(sections ?? []), [sections]);
  const active = nodes.find((node) => node.id === activeId) ?? null;
  const parentOptions = React.useMemo(
    () => sectionsOf(sections, form.scope).filter((section) => section.id !== form.id),
    [form.id, form.scope, sections],
  );

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const tree = await api.getPermissionMenus();
      setSections([
        ...tree.scopes.workbench,
        ...tree.scopes.project_mother,
        ...tree.scopes.project_child,
      ]);
    } catch {
      setToast({ msg: "菜单加载失败" });
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const beginCreate = (kind: PermissionMenuKind, scope: PermissionMenuScope) => {
    const firstParent = sectionsOf(sections, scope)[0]?.id ?? null;
    setCreating(true);
    setActiveId(null);
    setForm({
      ...EMPTY_FORM,
      kind,
      scope,
      parentId: kind === "item" ? firstParent : null,
      routeId: kind === "item" ? "" : null,
    });
  };

  const beginEdit = (node: MenuNode) => {
    setCreating(false);
    setActiveId(node.id);
    setForm({
      id: node.id,
      parentId: node.parentId,
      routeId: node.routeId ?? "",
      label: node.label,
      icon: node.icon,
      scope: node.scope,
      kind: node.kind,
      sortOrder: node.sortOrder,
      enabled: node.enabled,
    });
  };

  const save = async () => {
    const payload: PermissionMenuWriteInput = {
      ...form,
      id: form.id.trim(),
      label: form.label.trim(),
      icon: form.icon.trim() || "circle",
      parentId: form.kind === "group" ? null : form.parentId,
      routeId: form.kind === "group" ? null : (form.routeId || form.id).trim(),
      sortOrder: Number(form.sortOrder) || 0,
      enabled: Boolean(form.enabled),
    };
    if (!payload.id || !payload.label) {
      setToast({ msg: "请填写菜单 ID 和名称" });
      return;
    }
    if (payload.kind === "item" && !payload.parentId) {
      setToast({ msg: "请选择所属分组" });
      return;
    }
    try {
      if (creating) {
        await api.createPermissionMenu(payload);
        setToast({ msg: "菜单已新增" });
      } else {
        await api.updatePermissionMenu(payload.id, {
          parentId: payload.parentId,
          routeId: payload.routeId,
          label: payload.label,
          icon: payload.icon,
          scope: payload.scope,
          kind: payload.kind,
          sortOrder: payload.sortOrder,
          enabled: payload.enabled,
        });
        setToast({ msg: "菜单已保存" });
      }
      await load();
      setCreating(false);
      setActiveId(payload.id);
    } catch {
      setToast({ msg: "菜单保存失败" });
    }
  };

  const remove = async (node: MenuNode) => {
    try {
      await api.deletePermissionMenu(node.id);
      setToast({ msg: "菜单已删除" });
      if (activeId === node.id) setActiveId(null);
      await load();
    } catch {
      setToast({ msg: "菜单删除失败" });
    }
  };

  return (
    <div className="content-inner page-fade">
      <Breadcrumb items={[{ label: "管理工作台" }, { label: "治理" }, { label: "菜单管理" }]} />
      <div className="page-head">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="page-head-ico"><Icon name="list-tree" size={22} color="var(--blue-primary)" /></span>
          <div><h1 className="t-h1">菜单管理</h1></div>
        </div>
        <div className="page-head-right">
          <Button variant="secondary" icon="folder-plus" onClick={() => beginCreate("group", "workbench")}>新增分组</Button>
          <Button variant="primary" icon="plus" onClick={() => beginCreate("item", "workbench")}>新增菜单</Button>
        </div>
      </div>

      {loading ? (
        <div className="menu-admin-grid">
          <Card style={{ padding: 18 }}><Skel w="100%" h={320} /></Card>
          <Card style={{ padding: 18 }}><Skel w="100%" h={320} /></Card>
        </div>
      ) : !sections?.length ? (
        <Card><EmptyState glyph="list-tree" title="暂无菜单" action={<Button variant="primary" icon="plus" onClick={() => beginCreate("group", "workbench")}>新增分组</Button>} /></Card>
      ) : (
        <div className="menu-admin-grid">
          <Card className="menu-tree-panel">
            {(["workbench", "project_mother", "project_child"] as PermissionMenuScope[]).map((scope) => (
              <div className="menu-scope" key={scope}>
                <div className="menu-scope-head">
                  <span><Icon name="layers" size={14} color="var(--text-500)" />{SCOPE_LABELS[scope]}</span>
                  <button className="menu-inline-btn" onClick={() => beginCreate("item", scope)}><Icon name="plus" size={13} color="var(--blue-primary)" />菜单</button>
                </div>
                {sectionsOf(sections, scope).map((section) => (
                  <div className="menu-group" key={section.id}>
                    <button className="menu-row group" data-on={activeId === section.id} onClick={() => beginEdit(flatten([section])[0])}>
                      <Icon name={section.icon} size={16} color="var(--blue-primary)" />
                      <span>{section.group}</span>
                      <em>{section.items.length}</em>
                    </button>
                    {section.items.map((item) => (
                      <button className="menu-row item" data-on={activeId === item.id} key={item.id} onClick={() => beginEdit({ ...item, group: section.group })}>
                        <Icon name={item.icon} size={15} color={item.enabled ? "var(--text-500)" : "var(--text-300)"} />
                        <span>{item.label}</span>
                        <code>{item.routeId}</code>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </Card>

          <Card className="menu-form-panel">
            <div className="menu-form-head">
              <div>
                <div className="menu-form-title">{creating ? "新增菜单" : active ? "编辑菜单" : "选择菜单"}</div>
                <div className="menu-form-sub">{active?.id ?? (form.id || "menu")}</div>
              </div>
              {active && <Button variant="secondary" size="sm" icon="trash-2" onClick={() => remove(active)}>删除</Button>}
            </div>
            <div className="menu-form">
              <label>ID<input disabled={!creating} value={form.id} onChange={(event) => setForm({ ...form, id: event.target.value })} /></label>
              <label>名称<input value={form.label} onChange={(event) => setForm({ ...form, label: event.target.value })} /></label>
              <label>图标<input value={form.icon} onChange={(event) => setForm({ ...form, icon: event.target.value })} /></label>
              <label>路由<input disabled={form.kind === "group"} value={form.routeId ?? ""} onChange={(event) => setForm({ ...form, routeId: event.target.value })} /></label>
              <label>范围<select value={form.scope} onChange={(event) => setForm({ ...form, scope: event.target.value as PermissionMenuScope })}>
                <option value="workbench">管理工作台</option>
                <option value="project_mother">规划工作台</option>
                <option value="project_child">项目工作台</option>
              </select></label>
              <label>类型<select value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value as PermissionMenuKind, parentId: event.target.value === "group" ? null : parentOptions[0]?.id ?? null })}>
                <option value="group">分组</option>
                <option value="item">菜单项</option>
              </select></label>
              <label>所属分组<select disabled={form.kind === "group"} value={form.parentId ?? ""} onChange={(event) => setForm({ ...form, parentId: event.target.value || null })}>
                {parentOptions.map((section) => <option key={section.id} value={section.id}>{section.group}</option>)}
              </select></label>
              <label>排序<input type="number" value={form.sortOrder ?? 0} onChange={(event) => setForm({ ...form, sortOrder: Number(event.target.value) })} /></label>
              <label className="menu-check"><input type="checkbox" checked={form.enabled ?? true} onChange={(event) => setForm({ ...form, enabled: event.target.checked })} />启用</label>
            </div>
            <div className="menu-form-actions">
              <Button variant="secondary" onClick={() => { setCreating(false); setActiveId(null); setForm(EMPTY_FORM); }}>取消</Button>
              <Button variant="primary" icon="save" onClick={save}>保存</Button>
            </div>
          </Card>
        </div>
      )}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}



Object.assign(window, { MenuAdmin });
})();
