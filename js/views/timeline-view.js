/* 视图 1：全景时空总轴（纵向编年史流 + 横向多泳道时空矩阵 + 冷门黑马雷达） */
(function () {
  const state = {
    mode: 'feed', // 'feed' | 'swimlane'
    tiers: [], // empty = all
    regions: [], // empty = all
    eras: [], // empty = all
    dim: 'all',
    textbook: 'all',
    onlyDarkhorse: false
  };

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function render(container, app) {
    const DB = window.HistoryDB;
    const meta = DB.meta;
    const query = app.getGlobalQuery();

    const activeTiers = state.onlyDarkhorse ? ['darkhorse'] : state.tiers;
    const filtered = DB.filterEvents({
      query,
      tiers: activeTiers,
      regions: state.regions,
      eras: state.eras,
      dim: state.dim,
      textbook: state.textbook
    });

    app.setTopbar('全景时空总轴', `当前命中 ${filtered.length} / ${DB.getAllEvents().length} 个时空考点`);

    const textbookOpts = ['all', '纲要上', '纲要下', '选必1', '选必2', '选必3'];

    const filterHtml = `
      <div class="filter-panel">
        <div class="filter-row">
          <span class="filter-label">考点频度</span>
          <div class="chip-bar">
            <button class="chip ${!state.onlyDarkhorse && state.tiers.length === 0 ? 'active' : ''}" data-action="tier-all">全部汇总</button>
            <button class="chip tier-core ${!state.onlyDarkhorse && state.tiers.includes('core') ? 'active' : ''}" data-action="tier" data-val="core">🔴 高考必考核心</button>
            <button class="chip tier-important ${!state.onlyDarkhorse && state.tiers.includes('important') ? 'active' : ''}" data-action="tier" data-val="important">🟡 常见延伸 / 选必</button>
            <button class="chip tier-darkhorse ${state.onlyDarkhorse || state.tiers.includes('darkhorse') ? 'active' : ''}" data-action="darkhorse-radar">🟣 冷门黑马排雷雷达</button>
          </div>
        </div>

        <div class="filter-row">
          <span class="filter-label">空间分区</span>
          <div class="chip-bar">
            <button class="chip ${state.regions.length === 0 ? 'active' : ''}" data-action="region-all">全球八区</button>
            ${meta.regions.map((r) => `
              <button class="chip ${state.regions.includes(r.id) ? 'active' : ''}"
                style="${state.regions.includes(r.id) ? `background:${r.color};border-color:${r.color};color:#fff;` : ''}"
                data-action="region" data-val="${r.id}">${r.icon} ${esc(r.short)}</button>
            `).join('')}
          </div>
        </div>

        <div class="filter-row">
          <span class="filter-label">维度与教材</span>
          <div class="chip-bar">
            <button class="chip ${state.dim === 'all' ? 'active' : ''}" data-action="dim" data-val="all">全维度</button>
            ${Object.entries(meta.dimensions).map(([k, d]) => `
              <button class="chip ${state.dim === k ? 'active' : ''}" data-action="dim" data-val="${k}">${d.icon} ${esc(d.label)}</button>
            `).join('')}
            <span style="width:1px;height:18px;background:var(--border-strong);margin:0 4px;"></span>
            ${textbookOpts.map((tb) => `
              <button class="chip ${state.textbook === tb ? 'active' : ''}" data-action="tb" data-val="${tb}">${tb === 'all' ? '全部五册' : tb}</button>
            `).join('')}
          </div>
        </div>

        <div class="filter-row">
          <span class="filter-label">历史分期</span>
          <div class="chip-bar">
            <button class="chip ${state.eras.length === 0 ? 'active' : ''}" data-action="era-all">通史全段</button>
            ${meta.eras.map((e) => `
              <button class="chip ${state.eras.includes(e.id) ? 'active' : ''}" data-action="era" data-val="${e.id}">${esc(e.label)}</button>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    const toolbarHtml = `
      <div class="timeline-toolbar">
        <div class="seg-control">
          <button class="seg-btn ${state.mode === 'feed' ? 'active' : ''}" data-action="mode" data-val="feed">📜 编年史总表视图</button>
          <button class="seg-btn ${state.mode === 'swimlane' ? 'active' : ''}" data-action="mode" data-val="swimlane">📊 多文明横向时空矩阵</button>
        </div>
        <div class="chip-bar">
          <button class="btn btn-sm" id="tl-reset-filters">🔄 重置筛选</button>
          <button class="btn btn-sm" id="tl-send-compare">⚖️ 将当前地区送入自由对比台</button>
          <button class="btn btn-sm btn-nlm-quick" id="tl-copy-nlm">📋 复制当前视图为 NotebookLM 专题提问</button>
        </div>
      </div>
    `;

    let bodyHtml = '';
    if (filtered.length === 0) {
      bodyHtml = `<div class="card" style="text-align:center;padding:38px 20px;color:var(--text-muted);">
        <div style="font-size:28px;margin-bottom:8px;">🔎</div>
        <strong>当前筛选组合下暂无匹配事件</strong>
        <p style="margin-top:6px;">可点击「重置筛选」或清空搜索框，或点击左下角「➕ 新增时间点」补充专属考点。</p>
      </div>`;
    } else if (state.mode === 'feed') {
      bodyHtml = renderFeed(filtered, DB, app);
    } else {
      bodyHtml = renderSwimlane(filtered, DB);
    }

    container.innerHTML = filterHtml + toolbarHtml + bodyHtml;
    bindEvents(container, app, filtered);
  }

  function renderFeed(events, DB, app) {
    const meta = DB.meta;
    const notes = DB.getNotes();
    const groups = new Map();
    meta.eras.forEach((e) => groups.set(e.id, { era: e, list: [] }));
    events.forEach((ev) => {
      if (!groups.has(ev.era)) groups.set(ev.era, { era: DB.getEra(ev.era), list: [] });
      groups.get(ev.era).list.push(ev);
    });

    let html = '';
    groups.forEach(({ era, list }) => {
      if (!list.length) return;
      html += `
        <section class="era-section">
          <div class="era-banner">
            <h2>${esc(era.name)}</h2>
            <span>${esc(era.label)} · 共 ${list.length} 项考点</span>
          </div>
          <div class="event-feed">
            ${list.map((ev) => {
              const reg = DB.getRegion(ev.region);
              const tier = meta.tiers[ev.tier] || meta.tiers.important;
              const hasNote = Boolean(notes[ev.id]);
              const showKp = app.isKnowledgeVisible(ev.id);
              return `
                <article class="event-row ${ev.tier === 'darkhorse' ? 'is-darkhorse' : ''}" data-event-id="${esc(ev.id)}">
                  <div class="ev-date-col">
                    <div class="ev-date">${esc(ev.dateLabel)}</div>
                    <span class="tag" style="background:${reg.soft};color:${reg.color};width:fit-content;">${reg.icon} ${esc(reg.short)}</span>
                    <span class="tag" style="background:${tier.bg};color:${tier.color};width:fit-content;">${esc(tier.badge)}</span>
                  </div>
                  <div class="ev-spine" style="background:${reg.color};"></div>
                  <div class="ev-main">
                    <div class="ev-head">
                      <div class="ev-title">${esc(ev.title)}${ev.isCustom ? ' <span class="tag" style="background:var(--emerald-soft);color:var(--emerald);">自定义</span>' : ''}</div>
                      <div class="ev-tags">
                        ${(ev.dimensions || []).map((d) => {
                          const dm = meta.dimensions[d];
                          return dm ? `<span class="tag" style="background:var(--bg-subtle);color:var(--text-2);border:1px solid var(--border);">${dm.icon} ${esc(dm.label)}</span>` : '';
                        }).join('')}
                      </div>
                    </div>
                    ${showKp ? `
                      <p class="ev-summary">${esc(ev.summary)}</p>
                      <div class="ev-focus"><strong>🎯 高考切入与时空联动：</strong>${esc(ev.gaokaoFocus)}</div>
                    ` : `
                      <button class="ax-kp-mask" style="margin-top:7px;" data-tl-toggle-kp="${esc(ev.id)}">
                        <span>🔒 课本知识点已隐藏</span>
                        <strong>👁️ 点击展开</strong>
                      </button>
                    `}
                    <div class="ev-foot">
                      <span>📖 出处：${esc(ev.textbook)}</span>
                      <span>${hasNote ? '📝 已记个人笔记 · ' : ''}点击展开同期跨区共振 ↗</span>
                    </div>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        </section>
      `;
    });
    return html;
  }

  function renderSwimlane(events, DB) {
    const meta = DB.meta;
    const cols = state.regions.length ? meta.regions.filter((r) => state.regions.includes(r.id)) : meta.regions;
    const activeEras = meta.eras.filter((era) => events.some((ev) => ev.era === era.id));

    return `
      <div class="swimlane-wrap">
        <table class="swimlane-table">
          <thead>
            <tr>
              <th class="swimlane-era-cell">历史分期 \\ 空间文明</th>
              ${cols.map((r) => `<th style="border-top:3px solid ${r.color};">${r.icon} ${esc(r.short)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${activeEras.map((era) => `
              <tr>
                <td class="swimlane-era-cell">
                  <div>${esc(era.name)}</div>
                  <div style="font-size:11px;color:var(--text-muted);font-family:var(--font-sans);margin-top:4px;">${esc(era.label)}</div>
                </td>
                ${cols.map((r) => {
                  const cellEvs = events.filter((ev) => ev.era === era.id && ev.region === r.id);
                  return `<td>${cellEvs.length ? cellEvs.map((ev) => `
                    <div class="mini-ev-card" data-event-id="${esc(ev.id)}" style="border-left-color:${ev.tier === 'darkhorse' ? 'var(--violet)' : r.color};">
                      <div class="mini-ev-date">${esc(ev.dateLabel)} ${ev.tier === 'darkhorse' ? '🟣' : ev.tier === 'core' ? '🔴' : '🟡'}</div>
                      <div class="mini-ev-title">${esc(ev.title)}</div>
                    </div>
                  `).join('') : '<span style="color:var(--border-strong);font-size:11px;">—</span>'}</td>`;
                }).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function bindEvents(container, app, filtered) {
    container.querySelectorAll('[data-action]').forEach((btn) => {
      btn.onclick = () => {
        const act = btn.dataset.action;
        const val = btn.dataset.val;
        if (act === 'tier-all') { state.onlyDarkhorse = false; state.tiers = []; }
        else if (act === 'darkhorse-radar') { state.onlyDarkhorse = !state.onlyDarkhorse; if (state.onlyDarkhorse) state.tiers = []; }
        else if (act === 'tier') {
          state.onlyDarkhorse = false;
          state.tiers = state.tiers.includes(val) ? state.tiers.filter((x) => x !== val) : [...state.tiers, val];
        } else if (act === 'region-all') { state.regions = []; }
        else if (act === 'region') {
          state.regions = state.regions.includes(val) ? state.regions.filter((x) => x !== val) : [...state.regions, val];
        } else if (act === 'era-all') { state.eras = []; }
        else if (act === 'era') {
          state.eras = state.eras.includes(val) ? state.eras.filter((x) => x !== val) : [...state.eras, val];
        } else if (act === 'dim') { state.dim = val; }
        else if (act === 'tb') { state.textbook = val; }
        else if (act === 'mode') { state.mode = val; }
        app.rerender();
      };
    });

    container.querySelectorAll('[data-tl-toggle-kp]').forEach((btn) => {
      btn.onclick = (e) => { e.stopPropagation(); app.toggleCardKnowledge(btn.dataset.tlToggleKp); };
    });

    container.querySelectorAll('[data-event-id]').forEach((el) => {
      el.onclick = () => app.openEventDrawer(el.dataset.eventId);
    });

    const resetBtn = container.querySelector('#tl-reset-filters');
    if (resetBtn) {
      resetBtn.onclick = () => {
        state.tiers = []; state.regions = []; state.eras = [];
        state.dim = 'all'; state.textbook = 'all'; state.onlyDarkhorse = false;
        app.clearGlobalQuery();
        app.rerender();
      };
    }

    const sendCmp = container.querySelector('#tl-send-compare');
    if (sendCmp) {
      sendCmp.onclick = () => {
        const regs = state.regions.length >= 2 ? state.regions.slice(0, 4) : ['china', 'west_europe'];
        if (window.HistoryCompareView && window.HistoryCompareView.loadRegions) {
          window.HistoryCompareView.loadRegions(regs);
        }
        app.switchView('compare');
      };
    }

    const copyNlm = container.querySelector('#tl-copy-nlm');
    if (copyNlm) {
      copyNlm.onclick = () => {
        const sample = filtered.slice(0, 18).map((e) => `- ${e.dateLabel} [${window.HistoryDB.getRegion(e.region).short}] ${e.title}`).join('\n');
        const prompt = `请严格结合已上传的《高考历史时空知识源》，针对我当前筛选出的以下 ${filtered.length} 个历史时空节点（重点节选前18条）：\n${sample}\n\n请帮我：\n1. 提炼这一组节点的阶段特征（政治/经济/思想/对外关系）；\n2. 指出其中最容易在高考选择题混淆的「冷门黑马时间点」和避坑口诀；\n3. 命制 2 道新高考风格时空对比选择题 + 1 道 12 分历史论述小论文题（附评分要点）。`;
        app.copyText(prompt, '已复制当前筛选视图的 NotebookLM 深度追问提示词！');
      };
    }
  }

  window.HistoryTimelineView = { render };
})();
