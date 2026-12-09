/* 视图 2：任意组合自由对比台（模式A：同时期跨空间共时切片 / 模式B：跨地区跨时期任意槽位自由组合 + 四维归纳表） */
(function () {
  const state = {
    mode: 'sync', // 'sync' | 'custom'
    activePresetId: 'preset_great_divergence',
    syncYearStart: 1500,
    syncYearEnd: 1800,
    tierFilter: 'all', // 'all' | 'core' | 'darkhorse'
    thesis: '',
    slots: [
      { id: 'slot_1', label: '中国（明中后期至乾隆盛世）', regions: ['china'], yearStart: 1500, yearEnd: 1800, dim: 'all' },
      { id: 'slot_2', label: '西欧（宗教改革·科学·启蒙·工业）', regions: ['west_europe'], yearStart: 1500, yearEnd: 1800, dim: 'all' },
      { id: 'slot_3', label: '全球与俄美（大帆船·彼得改革·美国建国）', regions: ['global', 'east_europe_russia', 'americas'], yearStart: 1500, yearEnd: 1800, dim: 'all' }
    ]
  };

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function applyPreset(preset) {
    state.activePresetId = preset.id;
    state.mode = preset.mode;
    if (preset.mode === 'sync') {
      state.syncYearStart = preset.yearStart;
      state.syncYearEnd = preset.yearEnd;
    }
    state.thesis = preset.thesis || '';
    state.slots = preset.slots.map((s, idx) => ({
      id: `slot_${Date.now()}_${idx}`,
      label: s.label,
      regions: [...s.regions],
      yearStart: s.yearStart,
      yearEnd: s.yearEnd,
      dim: s.dim || 'all'
    }));
  }

  function loadRegions(regionIds) {
    const DB = window.HistoryDB;
    state.activePresetId = '';
    state.mode = 'sync';
    state.syncYearStart = 1500;
    state.syncYearEnd = 1991;
    state.thesis = '自定义多区域对比：可随时调整年份范围、切换「跨时期任意槽位」或增减对比列。';
    state.slots = regionIds.map((rid, i) => {
      const r = DB.getRegion(rid);
      return {
        id: `slot_custom_${i}`,
        label: `${r.icon} ${r.name}`,
        regions: [rid],
        yearStart: state.syncYearStart,
        yearEnd: state.syncYearEnd,
        dim: 'all'
      };
    });
  }

  function computeSlots() {
    const DB = window.HistoryDB;
    const tiers = state.tierFilter === 'all' ? [] : [state.tierFilter];
    return state.slots.map((slot) => {
      const ys = state.mode === 'sync' ? Number(state.syncYearStart) : Number(slot.yearStart);
      const ye = state.mode === 'sync' ? Number(state.syncYearEnd) : Number(slot.yearEnd);
      const events = DB.filterEvents({
        regions: slot.regions,
        yearStart: Math.min(ys, ye),
        yearEnd: Math.max(ys, ye),
        dim: slot.dim,
        tiers
      });
      return {
        ...slot,
        effStart: Math.min(ys, ye),
        effEnd: Math.max(ys, ye),
        events,
        dimSummary: DB.summarizeSlotByDimensions(events)
      };
    });
  }

  function buildComparisonMarkdown(slotResults, resonances) {
    const DB = window.HistoryDB;
    const lines = [
      `# 史纬 ChronoAtlas · 多维历史任意组合对比报告`,
      `> 对比模式：${state.mode === 'sync' ? `同时期跨空间共时对比 (${DB.formatYear(state.syncYearStart)}—${DB.formatYear(state.syncYearEnd)})` : '跨地区/跨时期自由槽位对比'}`,
      state.thesis ? `> 核心归纳：${state.thesis}` : '',
      '',
      '## 一、四维阶段特征自动归纳总表',
      `| 维度 | ${slotResults.map((s) => s.label).join(' | ')} |`,
      `| --- | ${slotResults.map(() => '---').join(' | ')} |`
    ];
    Object.entries(DB.meta.dimensions).forEach(([dk, dm]) => {
      lines.push(`| ${dm.label} | ${slotResults.map((s) => s.dimSummary[dk].highlights.join('；') || '（该范围无显著主干节点）').join(' | ')} |`);
    });
    if (resonances.length) {
      lines.push('', '## 二、同年 / 近距时空共振亮点');
      resonances.forEach((p) => {
        lines.push(`- **${p.diff === 0 ? '⚡ 同年巧合' : `相差 ${p.diff} 年`}**：[${p.slotA}] ${p.a.dateLabel}《${p.a.title}》 ↔ [${p.slotB}] ${p.b.dateLabel}《${p.b.title}》`);
      });
    }
    lines.push('', '## 三、各对比槽详细事件清单');
    slotResults.forEach((s) => {
      lines.push(`\n### ${s.label}（${DB.formatYear(s.effStart)}—${DB.formatYear(s.effEnd)}，共 ${s.events.length} 项）`);
      s.events.forEach((e) => lines.push(`- **${e.dateLabel}** ${e.title}（${e.textbook}）：${e.summary}`));
    });
    return lines.filter((x) => x !== undefined).join('\n');
  }

  function render(container, app) {
    const DB = window.HistoryDB;
    const meta = DB.meta;
    if (!state.thesis && state.activePresetId) {
      const found = meta.comparePresets.find((p) => p.id === state.activePresetId);
      if (found) state.thesis = found.thesis;
    }

    const slotResults = computeSlots();
    const resonances = state.mode === 'sync' ? DB.detectResonances(slotResults) : [];
    const totalEvents = slotResults.reduce((acc, s) => acc + s.events.length, 0);

    app.setTopbar('任意组合对比台', `${slotResults.length} 组同屏对比 · 共命中 ${totalEvents} 个考点`);

    const presetsHtml = `
      <div style="margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;">
        <strong style="font-size:12.5px;color:var(--text-muted);">📚 12 套高考经典高频组合预设（支持中外对比 / 外国多地区对比 / 跨时期纵比 / 思想错位比）：</strong>
      </div>
      <div class="preset-strip">
        ${meta.comparePresets.map((p) => `
          <button class="preset-card ${state.activePresetId === p.id ? 'active' : ''}" data-preset="${p.id}">
            <div class="preset-cat">${esc(p.category)}</div>
            <div class="preset-title">${esc(p.name)}</div>
          </button>
        `).join('')}
      </div>
    `;

    const controlsHtml = `
      <div class="compare-controls">
        <div class="compare-mode-bar">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <div class="seg-control">
              <button class="seg-btn ${state.mode === 'sync' ? 'active' : ''}" data-cmp-mode="sync">🔗 模式A：同时期跨空间共时对比</button>
              <button class="seg-btn ${state.mode === 'custom' ? 'active' : ''}" data-cmp-mode="custom">🔀 模式B：跨时期/跨地区完全自由槽位</button>
            </div>
            ${state.mode === 'sync' ? `
              <div class="slot-year-row">
                <span>统一时间窗：</span>
                <input type="number" id="sync-start" value="${state.syncYearStart}" title="公元前用负数如 -500" />
                <span>至</span>
                <input type="number" id="sync-end" value="${state.syncYearEnd}" />
                <button class="btn btn-sm" id="sync-apply-btn">应用年份</button>
              </div>
            ` : '<span class="hint" style="margin:0;">每个对比槽可独立设置任意地区 + 任意起止年份 + 任意维度（实现如“第一次vs第二次工业革命”“拉美vs非洲不同时期独立”！）</span>'}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <select id="cmp-tier-filter" class="btn btn-sm" style="padding:5px 8px;">
              <option value="all" ${state.tierFilter === 'all' ? 'selected' : ''}>全部考点级别</option>
              <option value="core" ${state.tierFilter === 'core' ? 'selected' : ''}>仅看 🔴 核心主干</option>
              <option value="darkhorse" ${state.tierFilter === 'darkhorse' ? 'selected' : ''}>仅看 🟣 冷门黑马</option>
            </select>
            ${state.slots.length < 4 ? `<button class="btn btn-sm btn-primary" id="cmp-add-slot">➕ 添加对比槽（最多4列）</button>` : ''}
            <button class="btn btn-sm" id="cmp-copy-md">📋 复制 Markdown 对比表</button>
            <button class="btn btn-sm btn-nlm-quick" id="cmp-ask-nlm">🤖 生成此组合的 NotebookLM 深度追问</button>
          </div>
        </div>

        <div class="slots-builder">
          ${state.slots.map((slot, idx) => `
            <div class="slot-config-card" data-slot-idx="${idx}">
              <div class="slot-config-head">
                <span style="font-size:11px;font-weight:800;color:var(--accent);">槽位 ${idx + 1}</span>
                <input type="text" class="slot-label-in" value="${esc(slot.label)}" />
                ${state.slots.length > 2 ? `<button class="btn-icon slot-del-btn" title="删除此对比槽" style="width:24px;height:24px;font-size:11px;">✕</button>` : ''}
              </div>
              <div class="slot-region-pills">
                ${meta.regions.map((r) => {
                  const on = slot.regions.includes(r.id);
                  return `<button class="rp-btn ${on ? 'on' : ''}" style="${on ? `background:${r.color};border-color:${r.color};` : ''}" data-slot-region="${r.id}">${r.icon}${esc(r.short)}</button>`;
                }).join('')}
              </div>
              <div class="slot-year-row">
                ${state.mode === 'custom' ? `
                  <input type="number" class="slot-ys" value="${slot.yearStart}" title="起始年(公元前填负)" />
                  <span>~</span>
                  <input type="number" class="slot-ye" value="${slot.yearEnd}" title="终止年" />
                ` : `<span style="color:var(--text-muted);font-size:11.5px;">同步窗口：${DB.formatYear(state.syncYearStart)}—${DB.formatYear(state.syncYearEnd)}</span>`}
                <select class="slot-dim-sel">
                  <option value="all" ${slot.dim === 'all' ? 'selected' : ''}>全维度</option>
                  ${Object.entries(meta.dimensions).map(([dk, dm]) => `<option value="${dk}" ${slot.dim === dk ? 'selected' : ''}>${dm.icon} ${esc(dm.label)}</option>`).join('')}
                </select>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    const thesisHtml = state.thesis ? `
      <div class="thesis-banner">
        <strong>🧠 对比洞察与高考史观归纳：</strong>${esc(state.thesis)}
      </div>
    ` : '';

    const resonanceHtml = resonances.length ? `
      <div class="resonance-box">
        <strong style="color:var(--violet);">⚡ 自动侦测到 ${resonances.length} 组「同年 / 近距时空共振」高频考眼：</strong>
        <div class="resonance-grid">
          ${resonances.map((p) => `
            <div class="res-pill">
              <div style="font-weight:700;color:var(--violet);">${p.diff === 0 ? '🔥 同年巧合！' : `⏱️ 仅相隔 ${p.diff} 年`}</div>
              <div><strong>${esc(p.a.dateLabel)}</strong> ${esc(p.a.title)} <span style="color:var(--text-muted);">(${esc(DB.getRegion(p.a.region).short)})</span></div>
              <div>↔ <strong>${esc(p.b.dateLabel)}</strong> ${esc(p.b.title)} <span style="color:var(--text-muted);">(${esc(DB.getRegion(p.b.region).short)})</span></div>
            </div>
          `).join('')}
        </div>
      </div>
    ` : '';

    const colColors = ['#a62b21', '#1d4ed8', '#6d28d9', '#0f766e'];
    const colsHtml = `
      <div class="compare-columns" style="grid-template-columns: repeat(${slotResults.length}, minmax(0, 1fr));">
        ${slotResults.map((sr, i) => `
          <div class="compare-col">
            <div class="compare-col-head" style="border-bottom-color:${colColors[i % colColors.length]};">
              <h3>${esc(sr.label)}</h3>
              <small class="num">${DB.formatYear(sr.effStart)} — ${DB.formatYear(sr.effEnd)} · 共 ${sr.events.length} 项</small>
            </div>
            <div class="compare-col-body">
              ${sr.events.length ? sr.events.map((ev) => {
                const reg = DB.getRegion(ev.region);
                const tier = meta.tiers[ev.tier] || meta.tiers.important;
                const showKp = app.isKnowledgeVisible(ev.id);
                return `
                  <div class="comp-ev" data-event-id="${esc(ev.id)}">
                    <div class="comp-ev-top">
                      <span class="comp-ev-date">${esc(ev.dateLabel)}</span>
                      <span class="tag" style="background:${tier.bg};color:${tier.color};">${ev.tier === 'darkhorse' ? '🟣黑马' : ev.tier === 'core' ? '🔴核心' : '🟡延伸'}</span>
                    </div>
                    <div class="comp-ev-title">${esc(ev.title)}</div>
                    ${showKp
                      ? `<div class="comp-ev-desc">${esc(ev.summary)}</div>`
                      : `<button class="ax-kp-mask" style="margin-top:5px;padding:5px 8px;font-size:11.5px;" data-cmp-toggle-kp="${esc(ev.id)}"><span>🔒 知识点已隐藏</span><strong>👁️ 展开</strong></button>`}
                    <div style="margin-top:5px;font-size:11px;color:var(--text-muted);display:flex;justify-content:space-between;">
                      <span>${reg.icon} ${esc(reg.short)} · ${esc(ev.textbook)}</span>
                      <span style="color:var(--accent);">详情 ↗</span>
                    </div>
                  </div>
                `;
              }).join('') : '<div style="padding:24px;text-align:center;color:var(--text-muted);font-size:12.5px;">该时间段与区域筛选下暂无条目，可放宽年份或增选区域。</div>'}
            </div>
          </div>
        `).join('')}
      </div>
    `;

    const summaryHtml = `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px;">
          <h3 style="font-family:var(--font-serif);font-size:16px;">📋 四维结构自动对比归纳总表（适配高考材料论证题框架）</h3>
          <span class="hint" style="margin:0;">按 政治制度 / 经济形态 / 思想科技 / 外交格局 自动抽取各列核心锚点</span>
        </div>
        <div style="overflow-x:auto;">
          <table class="summary-matrix-table">
            <thead>
              <tr>
                <th style="width:130px;">对比维度</th>
                ${slotResults.map((s) => `<th>${esc(s.label)}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${Object.entries(meta.dimensions).map(([dk, dm]) => `
                <tr>
                  <td><strong>${dm.icon} ${esc(dm.label)}</strong></td>
                  ${slotResults.map((s) => {
                    const info = s.dimSummary[dk];
                    return `<td>${info.highlights.length
                      ? `<ul style="padding-left:16px;margin:0;">${info.highlights.map((h) => `<li style="margin-bottom:3px;">${esc(h)}</li>`).join('')}</ul>`
                      : '<span style="color:var(--text-muted);">—</span>'}</td>`;
                  }).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    container.innerHTML = presetsHtml + controlsHtml + thesisHtml + resonanceHtml + colsHtml + summaryHtml;
    bindEvents(container, app, slotResults, resonances);
  }

  function bindEvents(container, app, slotResults, resonances) {
    const meta = window.HistoryDB.meta;

    container.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.onclick = () => {
        const p = meta.comparePresets.find((x) => x.id === btn.dataset.preset);
        if (p) { applyPreset(p); app.rerender(); }
      };
    });

    container.querySelectorAll('[data-cmp-mode]').forEach((btn) => {
      btn.onclick = () => {
        state.mode = btn.dataset.cmpMode;
        state.activePresetId = '';
        app.rerender();
      };
    });

    const syncApply = container.querySelector('#sync-apply-btn');
    if (syncApply) {
      syncApply.onclick = () => {
        state.syncYearStart = Number(container.querySelector('#sync-start').value);
        state.syncYearEnd = Number(container.querySelector('#sync-end').value);
        state.activePresetId = '';
        state.thesis = `自定义共时横向切片（${window.HistoryDB.formatYear(state.syncYearStart)} 至 ${window.HistoryDB.formatYear(state.syncYearEnd)}）：横向观察多文明同步演化与结构分叉。`;
        app.rerender();
      };
    }

    const tierSel = container.querySelector('#cmp-tier-filter');
    if (tierSel) {
      tierSel.onchange = () => { state.tierFilter = tierSel.value; app.rerender(); };
    }

    const addBtn = container.querySelector('#cmp-add-slot');
    if (addBtn) {
      addBtn.onclick = () => {
        if (state.slots.length >= 4) return;
        const used = new Set(state.slots.flatMap((s) => s.regions));
        const nextReg = meta.regions.find((r) => !used.has(r.id)) || meta.regions[4];
        state.slots.push({
          id: `slot_${Date.now()}`,
          label: `${nextReg.short}对比列`,
          regions: [nextReg.id],
          yearStart: state.syncYearStart,
          yearEnd: state.syncYearEnd,
          dim: 'all'
        });
        state.activePresetId = '';
        app.rerender();
      };
    }

    container.querySelectorAll('.slot-config-card').forEach((card) => {
      const idx = Number(card.dataset.slotIdx);
      const slot = state.slots[idx];

      card.querySelector('.slot-label-in').onchange = (e) => { slot.label = e.target.value.trim() || `槽位 ${idx + 1}`; app.rerender(); };
      const del = card.querySelector('.slot-del-btn');
      if (del) del.onclick = () => { state.slots.splice(idx, 1); state.activePresetId = ''; app.rerender(); };

      card.querySelectorAll('[data-slot-region]').forEach((rb) => {
        rb.onclick = () => {
          const rid = rb.dataset.slotRegion;
          if (slot.regions.includes(rid)) {
            if (slot.regions.length > 1) slot.regions = slot.regions.filter((x) => x !== rid);
          } else {
            slot.regions.push(rid);
          }
          state.activePresetId = '';
          app.rerender();
        };
      });

      const ysIn = card.querySelector('.slot-ys');
      const yeIn = card.querySelector('.slot-ye');
      if (ysIn) ysIn.onchange = () => { slot.yearStart = Number(ysIn.value); state.activePresetId = ''; app.rerender(); };
      if (yeIn) yeIn.onchange = () => { slot.yearEnd = Number(yeIn.value); state.activePresetId = ''; app.rerender(); };

      const dimSel = card.querySelector('.slot-dim-sel');
      if (dimSel) dimSel.onchange = () => { slot.dim = dimSel.value; state.activePresetId = ''; app.rerender(); };
    });

    container.querySelectorAll('[data-cmp-toggle-kp]').forEach((btn) => {
      btn.onclick = (e) => { e.stopPropagation(); app.toggleCardKnowledge(btn.dataset.cmpToggleKp); };
    });

    container.querySelectorAll('[data-event-id]').forEach((el) => {
      el.onclick = () => app.openEventDrawer(el.dataset.eventId);
    });

    const copyMd = container.querySelector('#cmp-copy-md');
    if (copyMd) {
      copyMd.onclick = () => {
        const md = buildComparisonMarkdown(slotResults, resonances);
        app.copyText(md, '已复制当前对比台的完整 Markdown 归纳表！');
      };
    }

    const askNlm = container.querySelector('#cmp-ask-nlm');
    if (askNlm) {
      askNlm.onclick = () => {
        const DB = window.HistoryDB;
        const spec = slotResults.map((s, i) => `【对比列${i + 1}：${s.label}（${DB.formatYear(s.effStart)}—${DB.formatYear(s.effEnd)}）】核心事件包括：${s.events.slice(0, 8).map((e) => `${e.dateLabel}${e.title}`).join('、')}`).join('\n');
        const prompt = `请严格基于已上传的高考历史时空知识源，对我当前在对比台组合的以下历史切片进行深度高考级比较归纳：\n\n${spec}\n\n请按以下结构作答：\n1. **共性与差异总表**（分政治制度、经济结构、思想文化、对外联系与国际影响四维）；\n2. **深层成因剖析**（从地理环境、生产力/阶级基础、历史传统、外部冲击四方面解释为何出现趋同或“大分流”）；\n3. **高考材料解析 / 12分开放小论文示范**（拟定 1 个高分论题并给出史论结合的标准论述提纲）；\n4. **补充 2 个可能漏掉的冷门黑马时间点**。`;
        app.copyText(prompt, '已复制专属 NotebookLM 对比追问提示词！快去 NotebookLM 粘贴追问吧！');
      };
    }
  }

  window.HistoryCompareView = { render, loadRegions };
})();
