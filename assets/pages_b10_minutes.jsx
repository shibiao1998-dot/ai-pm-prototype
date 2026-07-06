/* ============================================================
   战略蒸馏 · 会议纪要库 — pages_b10_minutes.jsx
   ------------------------------------------------------------
   定位：蒸馏与日更的【唯一取数来源】。后台每日定时（22:00）从源系统拉取最新
     会议纪要，按业务方向归类后落入专表；蒸馏（按窗全量）与日更（按日增量）
     都直接从本库取数，不临时调外部 API。本页提供：同步状态总览 + 立即同步 +
     按方向/状态/取数情况筛选的纪要清单 + 单条详情。
   页面契约：
     · 上游：源系统（飞书妙记 / 腾讯会议 / 录音转写），经后台 cron 同步入库。
     · 下游：蒸馏工作台 / 日更与版本（消费本库纪要）。
     · 数据/接口：pages_strategy_data.jsx（getMeetingMinutesSync / listMeetingMinutes /
       getMeetingMinute / syncMeetingMinutesNow / listStrategyDirections）。
   加载：<script data-presets="react">；依赖（React/Icon/Button/Drawer/EmptyState/
     Breadcrumb/FeedbackEntry/api/refreshIcons）走全局。
   ============================================================ */
(function () {
const WB_ROOT_LABEL = '管理工作台';

const SYNC_STATUS_META = {
  synced: { label: '已入库', cls: 'active', icon: 'circle-check' },
  pending: { label: '待同步', cls: 'probation', icon: 'clock' },
  failed: { label: '失败', cls: 'expired', icon: 'triangle-alert' },
};

const TYPE_ICON = {
  高层例会: 'crown', 项目评审: 'clipboard-check', 专题讨论: 'messages-square', 周会: 'calendar-days', 复盘: 'rotate-ccw',
};

function isManager(identity) { return identity && identity.canCharter === true; }

function fmtDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${d.toISOString().slice(0, 10)} ${d.toTimeString().slice(0, 5)}`;
}

function fmtChars(n) {
  if (!n) return '—';
  return n.toLocaleString();
}

function DirBadge({ direction }) {
  if (!direction) return null;
  return (
    <span className="sd-lnav-badge sdm-dirbadge">
      <Icon name={direction.kind === 'global' ? 'globe' : 'folder-kanban'} size={11} />
      {direction.name}
    </span>
  );
}

function SyncStatusBadge({ status }) {
  const meta = SYNC_STATUS_META[status] || SYNC_STATUS_META.synced;
  return (
    <span className={`sdt-status sdt-status-${meta.cls}`}>
      <Icon name={meta.icon} size={11} className={status === 'pending' ? '' : undefined} />
      {meta.label}
    </span>
  );
}

function UsageTags({ minute }) {
  if (!minute.usedInDistill && !minute.usedInDaily) {
    return <span className="sdm-usage none">未取数</span>;
  }
  return (
    <span className="sdm-usage-tags">
      {minute.usedInDistill && <span className="sdm-usage used"><Icon name="filter" size={10} />已蒸馏</span>}
      {minute.usedInDaily && <span className="sdm-usage used"><Icon name="calendar-clock" size={10} />已日更</span>}
    </span>
  );
}

function MinuteDrawer({ minute, direction, manager, onClose }) {
  return (
    <Drawer
      open={!!minute}
      onClose={onClose}
      width={560}
      icon={{ name: 'file-text' }}
      title="会议纪要详情"
      sub={minute ? `${minute.id} · 专表存储` : undefined}
    >
      {minute && (
        <div className="sdt-evidence">
          <section className="cd-sec">
            <div className="cd-sec-head">
              <span className="cd-sec-no">01</span>
              <Icon name="info" size={15} color="var(--blue-primary)" />
              <span className="cd-sec-title">基本信息</span>
            </div>
            <div className="cd-sec-body">
              <div className="sd-cit-stmt" style={{ fontWeight: 600 }}>{minute.title}</div>
              <div className="cd-meta-grid">
                <div className="cd-meta-item"><span className="cd-meta-k">会议日期</span><span className="cd-meta-v mono">{minute.date}</span></div>
                <div className="cd-meta-item"><span className="cd-meta-k">会议类型</span><span className="cd-meta-v">{minute.meetingType}</span></div>
                <div className="cd-meta-item"><span className="cd-meta-k">业务方向</span><span className="cd-meta-v">{direction ? direction.name : minute.directionId}</span></div>
                <div className="cd-meta-item"><span className="cd-meta-k">来源系统</span><span className="cd-meta-v">{minute.source}</span></div>
                <div className="cd-meta-item"><span className="cd-meta-k">字符量</span><span className="cd-meta-v mono">{fmtChars(minute.charCount)}</span></div>
                <div className="cd-meta-item"><span className="cd-meta-k">入库时间</span><span className="cd-meta-v mono">{fmtDateTime(minute.syncedAt)}</span></div>
              </div>
            </div>
          </section>

          <section className="cd-sec">
            <div className="cd-sec-head">
              <span className="cd-sec-no">02</span>
              <Icon name="link" size={15} color="var(--blue-primary)" />
              <span className="cd-sec-title">取数情况</span>
            </div>
            <div className="cd-sec-body">
              <div className="sdm-usage-row">
                <span className="sdm-usage-line"><Icon name={minute.usedInDistill ? 'circle-check' : 'circle'} size={13} color={minute.usedInDistill ? 'var(--success)' : 'var(--text-400)'} />{minute.usedInDistill ? '已被蒸馏收录' : '尚未被蒸馏收录'}</span>
                <span className="sdm-usage-line"><Icon name={minute.usedInDaily ? 'circle-check' : 'circle'} size={13} color={minute.usedInDaily ? 'var(--success)' : 'var(--text-400)'} />{minute.usedInDaily ? '已被日更增量收录' : '尚未被日更收录'}</span>
              </div>
            </div>
          </section>

          <section className="cd-sec">
            <div className="cd-sec-head">
              <span className="cd-sec-no">03</span>
              <Icon name="quote" size={15} color="var(--blue-primary)" />
              <span className="cd-sec-title">正文摘录</span>
            </div>
            <div className="cd-sec-body">
              {manager ? (
                minute.syncStatus === 'synced'
                  ? <blockquote className="cd-quote">{minute.excerpt}</blockquote>
                  : <div className="sdt-cite-lock"><Icon name="triangle-alert" size={13} color="var(--text-400)" /><b>未入库</b>{minute.excerpt}</div>
              ) : (
                <div className="sdt-cite-lock"><Icon name="lock" size={13} color="var(--text-400)" /><b>锁态</b>纪要正文仅管理层可见</div>
              )}
            </div>
          </section>
        </div>
      )}
    </Drawer>
  );
}

function StrategyMinutesPage({ onNavigate }) {
  void onNavigate;
  React.useEffect(() => {
    refreshIcons();
    const t = setTimeout(() => { try { window.lucide && window.lucide.createIcons({ attrs: { 'stroke-width': 1.5 } }); } catch (e) {} }, 0);
    return () => clearTimeout(t);
  });

  const [me, setMe] = React.useState(null);
  const [sync, setSync] = React.useState(null);
  const [directions, setDirections] = React.useState([]);
  const [minutes, setMinutes] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [syncing, setSyncing] = React.useState(false);
  const [drawer, setDrawer] = React.useState(null);

  const [filters, setFilters] = React.useState({ directionId: 'all', syncStatus: 'all', usage: 'all' });

  const manager = isManager(me);
  const dirMap = React.useMemo(() => Object.fromEntries(directions.map((d) => [d.id, d])), [directions]);

  React.useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true); setError(null);
      try {
        const [identity, syncMeta, dirs, list] = await Promise.all([
          api.getMe(),
          api.getMeetingMinutesSync(),
          api.listStrategyDirections(),
          api.listMeetingMinutes({}),
        ]);
        if (cancelled) return;
        setMe(identity);
        setSync(syncMeta);
        setDirections(dirs.items);
        setMinutes(list.items);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : '会议纪要库加载失败');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  /* 筛选变化 → 重新取数 */
  React.useEffect(() => {
    if (loading) return undefined;
    let cancelled = false;
    api.listMeetingMinutes(filters).then((list) => { if (!cancelled) setMinutes(list.items); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [filters, loading]);

  async function syncNow() {
    if (syncing) return;
    setSyncing(true);
    try {
      await api.syncMeetingMinutesNow();
      const [syncMeta, list] = await Promise.all([
        api.getMeetingMinutesSync(),
        api.listMeetingMinutes(filters),
      ]);
      setSync(syncMeta);
      setMinutes(list.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : '同步失败');
    } finally {
      setSyncing(false);
    }
  }

  const total = sync ? sync.totalCount : 0;

  return (
    <div className="content-inner page-fade">
      {/* 二级面包屑：战略工作台独立层，根「战略工作台」可点回默认蒸馏页（详见 shell CRUMB_ROUTE）。 */}
      <Breadcrumb items={[{ label: '战略工作台' }, { label: '会议纪要库' }]} />
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="page-head-ico"><Icon name="database" size={22} color="var(--blue-primary)" /></span>
          <div><h1 className="t-h1">会议纪要库</h1></div>
        </div>
        <div className="page-head-right">
          <FeedbackEntry
            context={{
              scene: '战略蒸馏 · 会议纪要库',
              did: '后台每日定时从源系统同步会议纪要入专表，按业务方向归类，供蒸馏与日更直接取数',
              ask: '某条纪要的归属方向、入库状态、取数情况，或同步频率与来源',
            }}
          />
        </div>
      </div>

      {error && <div className="sd-pub-block" role="alert">{error}</div>}
      {loading && <div className="sdt-card">会议纪要库加载中...</div>}

      {!loading && sync && (
        <>
          {/* —— 同步状态 —— */}
          <section className="sdt-card sdm-sync">
            <div className="sdm-sync-main">
              <span className={`sdm-sync-led ${sync.status === 'healthy' ? 'ok' : 'warn'}`} />
              <div className="sdm-sync-id">
                <div className="sdm-sync-title"><Icon name="refresh-cw" size={14} color="var(--text-500)" />{sync.schedule}</div>
              </div>
              <div className="sdm-sync-stats">
                <span className="sdm-sync-stat"><span className="sdm-sync-k">库内纪要</span><span className="sdm-sync-v"><b className="mono">{total}</b> 篇</span></span>
                <span className="sdm-sync-stat"><span className="sdm-sync-k">最近同步</span><span className="sdm-sync-v"><b className="mono">{fmtDateTime(sync.lastSyncAt)}</b><span className="sdm-sync-sub">新增 {sync.lastSyncCount}</span></span></span>
                <span className="sdm-sync-stat"><span className="sdm-sync-k">下次同步</span><span className="sdm-sync-v"><b className="mono">{fmtDateTime(sync.nextSyncAt)}</b></span></span>
              </div>
              <Button variant="secondary" icon={syncing ? 'loader-2' : 'refresh-cw'} disabled={!manager || syncing} onClick={syncNow}>
                {syncing ? '同步中…' : '立即同步'}
              </Button>
            </div>
            {!manager && <div className="sdt-gate-block" style={{ marginTop: 8 }}><Icon name="lock" size={12} />仅管理层可手动触发同步</div>}
          </section>

          {/* —— 纪要清单 —— */}
          <section className="sdt-card">
            <div className="sdt-card-head">
              <span className="sdt-card-t"><Icon name="list" size={15} color="var(--text-500)" />纪要清单</span>
              <span className="sdm-count">共 <b className="mono">{minutes.length}</b> 篇</span>
            </div>

            {minutes.length ? (
              <div className="sdm-table">
                <div className="sdm-th">
                  <span className="sdm-c-date">日期</span>
                  <span className="sdm-c-title">会议</span>
                  <span className="sdm-c-chars">字符量</span>
                  <span className="sdm-c-status">入库</span>
                </div>
                {minutes.map((m) => (
                  <button key={m.id} className="sdm-tr" onClick={() => setDrawer(m)}>
                    <span className="sdm-c-date mono">{m.date}</span>
                    <span className="sdm-c-title">
                      <span className="sdm-title-txt">{m.title}</span>
                    </span>
                    <span className="sdm-c-chars mono">{fmtChars(m.charCount)}</span>
                    <span className="sdm-c-status"><SyncStatusBadge status={m.syncStatus} /></span>
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState glyph="database" title="暂无纪要" desc="等待下一次定时同步入库。" />
            )}
          </section>
        </>
      )}

      <MinuteDrawer minute={drawer} direction={drawer ? dirMap[drawer.directionId] : null} manager={manager} onClose={() => setDrawer(null)} />
    </div>
  );
}

Object.assign(window, { StrategyMinutesPage });
})();
