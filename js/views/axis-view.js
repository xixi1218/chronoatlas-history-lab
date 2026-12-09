/* 核心旗舰视图：交互式自由组合对比时间轴（竖向左右/多轨对齐 + 横向上下分轨 + 可隐藏知识点默写模式 + 卡片内直接记笔记 + 学生随手添点） */
(function () {
  const QUICK_COMBOS = [
    {
      id: 'combo_cn_eu',
      label: '🏮 中国 vs 🏛️ 西欧（经典中外双轨）',
      yearStart: 1500,
      yearEnd: 1995,
      tracks: [
        { id: 'tr_1', name: '中国历史', regions: ['china'], dim: 'all' },
        { id: 'tr_2', name: '西欧 / 欧洲核心', regions: ['west_europe'], dim: 'all' }
      ]
    },
    {
      id: 'combo_cn_world_all',
      label: '🏮 中国 vs 🌐 世界全区（通史全景对照）',
      yearStart: -2200,
      yearEnd: 2025,
      tracks: [
        { id: 'tr_1', name: '中国通史', regions: ['china'], dim: 'all' },
        { id: 'tr_2', name: '外国历史（全球七区）', regions: ['west_europe', 'east_europe_russia', 'americas', 'east_south_asia', 'west_asia_nafrica', 'africa', 'global'], dim: 'all' }
      ]
    },
    {
      id: 'combo_1860s_4',
      label: '🔥 近代转型四强：中 vs 欧 vs 日 vs 俄美',
      yearStart: 1840,
      yearEnd: 1925,
      tracks: [
        { id: 'tr_1', name: '中国近代', regions: ['china'], dim: 'all' },
        { id: 'tr_2', name: '西欧列强', regions: ['west_europe'], dim: 'all' },
        { id: 'tr_3', name: '日本与亚洲', regions: ['east_south_asia'], dim: 'all' },
        { id: 'tr_4', name: '俄苏与美洲', regions: ['east_europe_russia', 'americas'], dim: 'all' }
      ]
    },
    {
      id: 'combo_ancient_3',
      label: '🏛️ 古代文明对照：中国 vs 希腊罗马 vs 西亚印度',
      yearStart: -2100,
      yearEnd: 500,
      tracks: [
        { id: 'tr_1', name: '先秦秦汉魏晋', regions: ['china'], dim: 'all' },
        { id: 'tr_2', name: '古希腊与罗马', regions: ['west_europe'], dim: 'all' },
        { id: 'tr_3', name: '两河埃及波斯与古印度', regions: ['west_asia_nafrica', 'east_south_asia'], dim: 'all' }
      ]
    },
    {
      id: 'combo_foreign_3',
      label: '🌍 纯外国多区对比：西欧 vs 美洲 vs 亚非',
      yearStart: 1750,
      yearEnd: 2000,
      tracks: [
        { id: 'tr_1', name: '西欧', regions: ['west_europe'], dim: 'all' },
        { id: 'tr_2', name: '美洲（美/拉美）', regions: ['americas'], dim: 'all' },
        { id: 'tr_3', name: '亚非民族解放', regions: ['east_south_asia', 'africa', 'west_asia_nafrica'], dim: 'all' }
      ]
    },
    {
      id: 'combo_coldwar',
      label: '❄️ 二战后冷战与转轨：中国 vs 美欧 vs 苏联东欧',
      yearStart: 1945,
      yearEnd: 2005,
      tracks: [
        { id: 'tr_1', name: '新中国与改革开放', regions: ['china'], dim: 'all' },
        { id: 'tr_2', name: '美欧资本主义阵营', regions: ['americas', 'west_europe'], dim: 'all' },
        { id: 'tr_3', name: '苏联与东欧', regions: ['east_europe_russia'], dim: 'all' }
      ]
    }
  ];

  const ERA_RANGES = [
    { label: '全通史', ys: -3500, ye: 2026 },
    { label: '先秦与轴心(-3500~-221)', ys: -3500, ye: -221 },
    { label: '汉与罗马(-221~500)', ys: -221, ye: 500 },
    { label: '中古多元(500~1500)', ys: 500, ye: 1500 },
    { label: '明清与大分流(1500~1800)', ys: 1500, ye: 1800 },
    { label: '工业与近代化(1800~1914)', ys: 1800, ye: 1914 },
    { label: '两战与冷战(1914~1991)', ys: 1914, ye: 1991 },
    { label: '当代世界(1991~至今)', ys: 1991, ye: 2026 }
  ];

  const defaultState = {
    layout: 'vertical', // 'vertical' (竖向左右/多轨对齐) | 'horizontal' (横向上下分轨/多轨平行)
    zoom: 'normal', // 'compact' | 'normal' | 'wide'
    yearStart: 1500,
    yearEnd: 1995,
    tiers: ['core', 'important', 'darkhorse'],
    onlyMyNotesOrCustom: false,
    hiddenTrackIndices: {}, // trackIdx -> boolean (支持单轨一键隐藏知识点！)
    openNoteIds: {}, // 当前展开行内笔记编辑框的卡片 id
    showTrackEditor: false, // 是否展开轨道配置面板
    quickAddOpen: false,
    quickAddTrackIdx: 0,
    quickAddPrefillYear: '',
    editingCustomId: null,
    activeComboId: 'combo_cn_eu',
    tracks: [
      { id: 'tr_1', name: '中国历史', regions: ['china'], dim: 'all' },
      { id: 'tr_2', name: '西欧 / 欧洲核心', regions: ['west_europe'], dim: 'all' }
    ]
  };

  let state = { ...defaultState };
  let initialized = false;

  function loadPersisted() {
    if (initialized) return;
    initialized = true;
    const saved = window.HistoryDB && window.HistoryDB.getSavedAxisConfig && window.HistoryDB.getSavedAxisConfig();
    if (saved && Array.isArray(saved.tracks) && saved.tracks.length >= 1) {
      state.layout = saved.layout || state.layout;
      state.zoom = saved.zoom || state.zoom;
      state.yearStart = typeof saved.yearStart === 'number' ? saved.yearStart : state.yearStart;
      state.yearEnd = typeof saved.yearEnd === 'number' ? saved.yearEnd : state.yearEnd;
      state.tracks = saved.tracks;
      state.activeComboId = saved.activeComboId || '';
    }
  }

  function persist() {
    if (window.HistoryDB && window.HistoryDB.saveAxisConfig) {
      window.HistoryDB.saveAxisConfig({
        layout: state.layout,
        zoom: state.zoom,
        yearStart: state.yearStart,
        yearEnd: state.yearEnd,
        tracks: state.tracks,
        activeComboId: state.activeComboId
      });
    }
  }

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function getTrackColor(track) {
    const DB = window.HistoryDB;
    if (track.regions && track.regions.length === 1) {
      return DB.getRegion(track.regions[0]).color;
    }
    const palette = ['#a62b21', '#1d4ed8', '#6d28d9', '#0f766e'];
    const idx = Math.max(0, state.tracks.indexOf(track));
    return palette[idx % palette.length];
  }

  /* 将所选轨道中的所有事件按精确年份（或极近年代聚类槽）对齐到同一时间轴刻度上 */
  function buildAlignedSlots(trackEventsList) {
    const tagged = [];
    trackEventsList.forEach((evs, tIdx) => {
      evs.forEach((ev) => tagged.push({ year: ev.year, tIdx, ev }));
    });
    tagged.sort((a, b) => a.year - b.year || a.tIdx - b.tIdx);

    const slots = [];
    for (const item of tagged) {
      const last = slots[slots.length - 1];
      // 智能年代槽聚合阈值：远古合并30年内，中古合并10年内，近代(1500后)仅同年或差≤1年并列对齐，保证精准对应！
      const tol = item.year < -500 ? 40 : item.year < 500 ? 25 : item.year < 1500 ? 8 : 1;
      if (last && Math.abs(item.year - last.anchorYear) <= tol) {
        last.buckets[item.tIdx].push(item.ev);
        last.maxYear = Math.max(last.maxYear, item.year);
        last.allEvents.push(item.ev);
      } else {
        const buckets = state.tracks.map(() => []);
        buckets[item.tIdx].push(item.ev);
        slots.push({
          anchorYear: item.year,
          minYear: item.year,
          maxYear: item.year,
          buckets,
          allEvents: [item.ev]
        });
      }
    }

    // Detect if a slot has events across >=2 different tracks (cross-track resonance!)
    slots.forEach((sl) => {
      const activeTracks = sl.buckets.filter((b) => b.length > 0).length;
      sl.isResonance = activeTracks >= 2;
      sl.tickLabel = sl.minYear === sl.maxYear
        ? window.HistoryDB.formatYear(sl.minYear)
        : `${window.HistoryDB.formatYear(sl.minYear)}–${window.HistoryDB.formatYear(sl.maxYear)}`;
    });
    return slots;
  }

  function renderNodeCard(ev, trackColor, trackIdx, DB, notesMap, app) {
    const meta = DB.meta;
    const reg = DB.getRegion(ev.region);
    const tier = meta.tiers[ev.tier] || meta.tiers.important;
    const trackHidden = Boolean(state.hiddenTrackIndices[trackIdx]);
    const showKp = app.isKnowledgeVisible(ev.id, trackHidden);
    const noteObj = notesMap[ev.id];
    const isNoteOpen = Boolean(state.openNoteIds[ev.id]);

    return `
      <div class="ax-card ${ev.isCustom ? 'is-custom' : ''} ${ev.tier === 'darkhorse' ? 'is-dark' : ''}" data-card-id="${esc(ev.id)}" style="--track-color:${trackColor};">
        <div class="ax-card-head">
          <span class="ax-date num">${esc(ev.dateLabel)}</span>
          <div class="ax-head-badges">
            ${ev.isCustom ? `<span class="tag" style="background:var(--emerald-soft);color:var(--emerald);">✍️ 自建</span>` : ''}
            <span class="tag" style="background:${tier.bg};color:${tier.color};">${ev.tier === 'darkhorse' ? '🟣黑马' : ev.tier === 'core' ? '🔴核心' : '🟡选必'}</span>
            ${state.tracks.length === 1 || (ev.region && trackColor !== reg.color) ? `<span class="tag" style="background:${reg.soft};color:${reg.color};">${reg.icon}${esc(reg.short)}</span>` : ''}
          </div>
        </div>

        <div class="ax-title">${esc(ev.title)}</div>

        <!-- 知识点区块：支持顶部一键全隐、本轨一键隐藏与单卡自由展开/折叠 -->
        <div class="ax-kp-wrap">
          ${showKp ? `
            <div class="ax-kp-box">
              <div class="ax-kp-head">
                <span>📌 课本知识点 <small style="color:var(--text-muted);font-weight:400;">(${esc(ev.textbook)})</small></span>
                <button class="ax-mini-btn" data-toggle-kp="${esc(ev.id)}" data-kp-track="${trackIdx}" title="单独隐藏此条知识点">🙈 隐藏</button>
              </div>
              <p class="ax-kp-summary">${esc(ev.summary)}</p>
              ${ev.gaokaoFocus ? `<div class="ax-kp-focus"><strong>🎯 考眼：</strong>${esc(ev.gaokaoFocus)}</div>` : ''}
            </div>
          ` : `
            <button class="ax-kp-mask" data-toggle-kp="${esc(ev.id)}" data-kp-track="${trackIdx}">
              <span>🔒 知识点已隐藏</span>
              <strong>👁️ 点击展开</strong>
            </button>
          `}
        </div>

        <!-- 学生行内笔记显示区 / 快捷工具栏 -->
        ${noteObj && !isNoteOpen ? `
          <div class="ax-note-preview" data-toggle-note="${esc(ev.id)}" title="点击编辑我的笔记">
            <div class="ax-note-preview-head"><strong>📝 我的笔记</strong><span>✏️ 编辑</span></div>
            <div class="ax-note-preview-body">${esc(noteObj.text)}</div>
          </div>
        ` : ''}

        ${isNoteOpen ? `
          <div class="ax-note-editor">
            <div style="font-size:11.5px;font-weight:700;color:var(--amber);margin-bottom:4px;">📝 学生笔记（自动保存至本机档案）</div>
            <textarea class="ax-note-textarea" data-note-input="${esc(ev.id)}" rows="2" placeholder="记下课堂补充、口诀、易错点或模考出处…">${esc(noteObj ? noteObj.text : '')}</textarea>
            <div class="ax-note-editor-actions">
              <button class="btn btn-sm btn-primary" data-save-note="${esc(ev.id)}">💾 保存笔记</button>
              <button class="btn btn-sm" data-toggle-note="${esc(ev.id)}">收起</button>
            </div>
          </div>
        ` : ''}

        <div class="ax-card-foot">
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <button class="ax-mini-btn ${noteObj ? 'has-note' : ''}" data-toggle-note="${esc(ev.id)}">${noteObj ? '📝 改笔记' : '📝 记笔记'}</button>
            <button class="ax-mini-btn" data-open-drawer="${esc(ev.id)}">🔍 同期共振</button>
          </div>
          <div style="display:flex;gap:4px;">
            <button class="ax-mini-btn" data-edit-custom="${esc(ev.id)}" title="直接修改此节点的年份、事件名或知识点">✏️ 改</button>
            <button class="ax-mini-btn" data-del-custom="${esc(ev.id)}" title="从时间轴移除此节点（可随时一键恢复）" style="color:var(--accent);">🗑️</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderQuickAddPanel(DB) {
    const meta = DB.meta;
    const editingEv = state.editingCustomId ? DB.getAllEvents().find((e) => e.id === state.editingCustomId) : null;
    const targetTrack = state.tracks[state.quickAddTrackIdx] || state.tracks[0];
    const defaultRegion = editingEv ? editingEv.region : (targetTrack && targetTrack.regions[0]) || 'china';
    const existingNote = editingEv && DB.getNotes()[editingEv.id] ? DB.getNotes()[editingEv.id].text : '';

    return `
      <div class="ax-quick-add card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;">
          <strong style="font-size:14px;color:var(--emerald);">
            ${editingEv ? `✏️ 直接可视化编辑节点：${esc(editingEv.title)}` : `➕ 直接在时间轴添加新时间点（当前目标轨道：${esc(targetTrack ? targetTrack.name : '全部')}）`}
          </strong>
          <button class="btn-icon" id="ax-qa-close" style="width:26px;height:26px;">✕</button>
        </div>
        <div class="ax-qa-grid">
          <label>年份（公元前填负数，如 -221）
            <input type="number" id="ax-qa-year" value="${editingEv ? editingEv.year : esc(state.quickAddPrefillYear)}" placeholder="如 1689 或 -594" />
          </label>
          <label>时间显示（选填，默认自动生成）
            <input type="text" id="ax-qa-datelabel" value="${editingEv ? esc(editingEv.dateLabel) : ''}" placeholder="如 1689年 / 19世纪中期" />
          </label>
          <label>归属空间区域
            <select id="ax-qa-region">
              ${meta.regions.map((r) => `<option value="${r.id}" ${r.id === defaultRegion ? 'selected' : ''}>${r.icon} ${esc(r.name)}</option>`).join('')}
            </select>
          </label>
          <label>考点分级
            <select id="ax-qa-tier">
              <option value="core" ${editingEv?.tier === 'core' ? 'selected' : ''}>🔴 高考必考核心</option>
              <option value="important" ${(!editingEv || editingEv.tier === 'important') ? 'selected' : ''}>🟡 常见延伸/课堂补充</option>
              <option value="darkhorse" ${editingEv?.tier === 'darkhorse' ? 'selected' : ''}>🟣 冷门黑马时间点</option>
            </select>
          </label>
          <label class="span-2">具体历史事件名称 *
            <input type="text" id="ax-qa-title" value="${editingEv ? esc(editingEv.title) : ''}" placeholder="例如：中俄签订《尼布楚条约》 / 某省模考补充史实" />
          </label>
          <label class="span-2">核心知识点（在时间轴上可一键隐藏/展开背诵）
            <textarea id="ax-qa-summary" rows="2" placeholder="用 1~2 句话写清最关键的背景、内容或影响…">${editingEv ? esc(editingEv.summary) : ''}</textarea>
          </label>
          <label class="span-2">我的初始笔记 / 考眼提醒（选填，直接显示在卡片下方笔记区）
            <input type="text" id="ax-qa-note" value="${esc(existingNote)}" placeholder="例如：老师上课重点画线，注意与同时期英国对比！" />
          </label>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
          <button class="btn btn-sm" id="ax-qa-cancel">取消</button>
          <button class="btn btn-sm btn-primary" id="ax-qa-submit">${editingEv ? '💾 保存修改' : '✅ 立即填入时间轴'}</button>
        </div>
      </div>
    `;
  }

  function renderVerticalAxis(slots, DB, notesMap, app) {
    const twoTrackSplit = state.tracks.length === 2;

    if (twoTrackSplit) {
      const c0 = getTrackColor(state.tracks[0]);
      const c1 = getTrackColor(state.tracks[1]);
      const h0 = Boolean(state.hiddenTrackIndices[0]);
      const h1 = Boolean(state.hiddenTrackIndices[1]);
      return `
        <div class="ax-vsplit-shell">
          <div class="ax-vsplit-header">
            <div class="ax-track-banner" style="border-top:3px solid ${c0};">
              <div>
                <strong>${esc(state.tracks[0].name)}</strong>
                <small>${state.tracks[0].regions.map((rid) => DB.getRegion(rid).short).join(' + ')}</small>
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                <button class="btn btn-sm ${h0 ? 'btn-violet' : ''}" data-hide-track="0" title="一键隐藏或展开本轨全部知识点">${h0 ? '👁️ 显本轨' : '🙈 隐本轨'}</button>
                <button class="btn btn-sm" data-quick-add-track="0">➕ 加点</button>
              </div>
            </div>
            <div class="ax-center-head">时间主轴</div>
            <div class="ax-track-banner" style="border-top:3px solid ${c1};">
              <div>
                <strong>${esc(state.tracks[1].name)}</strong>
                <small>${state.tracks[1].regions.map((rid) => DB.getRegion(rid).short).join(' + ')}</small>
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                <button class="btn btn-sm ${h1 ? 'btn-violet' : ''}" data-hide-track="1" title="一键隐藏或展开本轨全部知识点">${h1 ? '👁️ 显本轨' : '🙈 隐本轨'}</button>
                <button class="btn btn-sm" data-quick-add-track="1">➕ 加点</button>
              </div>
            </div>
          </div>

          <div class="ax-vsplit-body">
            <div class="ax-center-line"></div>
            ${slots.map((sl) => `
              <div class="ax-vsplit-row ${sl.isResonance ? 'is-resonance' : ''}">
                <div class="ax-side ax-side-left">
                  ${sl.buckets[0].length ? sl.buckets[0].map((ev) => renderNodeCard(ev, c0, 0, DB, notesMap, app)).join('') : '<div class="ax-empty-slot"></div>'}
                </div>

                <div class="ax-spine-node">
                  <button class="ax-tick-pill ${sl.isResonance ? 'res' : ''}" data-insert-year="${sl.anchorYear}" title="点击可在 ${esc(sl.tickLabel)} 附近直接添加自定义时间点">
                    ${sl.isResonance ? '⚡ ' : ''}${esc(sl.tickLabel)}
                  </button>
                </div>

                <div class="ax-side ax-side-right">
                  ${sl.buckets[1].length ? sl.buckets[1].map((ev) => renderNodeCard(ev, c1, 1, DB, notesMap, app)).join('') : '<div class="ax-empty-slot"></div>'}
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    // 1, 3, or 4 tracks vertical synchronized axis
    const colsCss = `112px repeat(${state.tracks.length}, minmax(230px, 1fr))`;
    return `
      <div class="ax-vmulti-wrap">
        <div class="ax-vmulti-header" style="grid-template-columns:${colsCss};">
          <div class="ax-center-head" style="justify-content:center;">时间主轴</div>
          ${state.tracks.map((tr, i) => {
            const hi = Boolean(state.hiddenTrackIndices[i]);
            return `
            <div class="ax-track-banner" style="border-top:3px solid ${getTrackColor(tr)};">
              <div>
                <strong>${esc(tr.name)}</strong>
                <small>${tr.regions.map((rid) => DB.getRegion(rid).short).join(' + ')}</small>
              </div>
              <div style="display:flex;gap:4px;">
                <button class="btn btn-sm ${hi ? 'btn-violet' : ''}" data-hide-track="${i}" title="一键隐藏或展开本轨知识点">${hi ? '👁️' : '🙈'}</button>
                <button class="btn btn-sm" data-quick-add-track="${i}">➕</button>
              </div>
            </div>`;
          }).join('')}
        </div>

        <div class="ax-vmulti-body">
          ${slots.map((sl) => `
            <div class="ax-vmulti-row ${sl.isResonance ? 'is-resonance' : ''}" style="grid-template-columns:${colsCss};">
              <div class="ax-vmulti-tick">
                <button class="ax-tick-pill ${sl.isResonance ? 'res' : ''}" data-insert-year="${sl.anchorYear}" title="点击可在此时刻附近添加时间点">
                  ${sl.isResonance ? '⚡ ' : ''}${esc(sl.tickLabel)}
                </button>
              </div>
              ${state.tracks.map((tr, tIdx) => `
                <div class="ax-vmulti-cell">
                  ${sl.buckets[tIdx].map((ev) => renderNodeCard(ev, getTrackColor(tr), tIdx, DB, notesMap, app)).join('')}
                </div>
              `).join('')}
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderHorizontalAxis(slots, DB, notesMap, app) {
    const colW = state.zoom === 'compact' ? 236 : state.zoom === 'wide' ? 336 : 280;
    const isTopBottomSplit = state.tracks.length === 2;

    if (isTopBottomSplit) {
      const c0 = getTrackColor(state.tracks[0]);
      const c1 = getTrackColor(state.tracks[1]);
      const h0 = Boolean(state.hiddenTrackIndices[0]);
      const h1 = Boolean(state.hiddenTrackIndices[1]);
      return `
        <div class="ax-h-tip">
          <span>↔️ <strong>上下分轨横向时间轴</strong>：上方为 <strong>${esc(state.tracks[0].name)}</strong>，中间为共享年份主轴，下方为 <strong>${esc(state.tracks[1].name)}</strong>（滚轮或拖动底部条横向浏览）</span>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-sm ${h0 ? 'btn-violet' : ''}" data-hide-track="0">${h0 ? '👁️ 显上轨' : '🙈 隐上轨'}</button>
            <button class="btn btn-sm ${h1 ? 'btn-violet' : ''}" data-hide-track="1">${h1 ? '👁️ 显下轨' : '🙈 隐下轨'}</button>
            <button class="btn btn-sm" data-quick-add-track="0">➕ 上轨加点</button>
            <button class="btn btn-sm" data-quick-add-track="1">➕ 下轨加点</button>
          </div>
        </div>
        <div class="ax-hsplit-scroll" id="ax-h-scroll">
          <div class="ax-hsplit-canvas" style="grid-template-columns: 112px repeat(${slots.length}, ${colW}px);">
            <!-- Upper Track Row -->
            <div class="ax-h-lane-label" style="border-left:4px solid ${c0};">
              <strong>▲ ${esc(state.tracks[0].name)}</strong>
              <small>${state.tracks[0].regions.map((r) => DB.getRegion(r).short).join('+')}</small>
            </div>
            ${slots.map((sl) => `
              <div class="ax-h-cell ax-h-top">
                ${sl.buckets[0].map((ev) => renderNodeCard(ev, c0, 0, DB, notesMap, app)).join('')}
              </div>
            `).join('')}

            <!-- Central Horizontal Spine Row -->
            <div class="ax-h-spine-label">⏳ 年份主轴</div>
            ${slots.map((sl) => `
              <div class="ax-h-spine-cell ${sl.isResonance ? 'is-resonance' : ''}">
                <div class="ax-h-spine-bar"></div>
                <button class="ax-tick-pill ${sl.isResonance ? 'res' : ''}" data-insert-year="${sl.anchorYear}" title="点击在此年份附近插入时间点">
                  ${sl.isResonance ? '⚡ ' : ''}${esc(sl.tickLabel)}
                </button>
              </div>
            `).join('')}

            <!-- Lower Track Row -->
            <div class="ax-h-lane-label" style="border-left:4px solid ${c1};">
              <strong>▼ ${esc(state.tracks[1].name)}</strong>
              <small>${state.tracks[1].regions.map((r) => DB.getRegion(r).short).join('+')}</small>
            </div>
            ${slots.map((sl) => `
              <div class="ax-h-cell ax-h-bottom">
                ${sl.buckets[1].map((ev) => renderNodeCard(ev, c1, 1, DB, notesMap, app)).join('')}
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    // 1, 3, or 4 parallel horizontal lanes with shared top ruler axis
    return `
      <div class="ax-h-tip">
        <span>↔️ <strong>多轨平行横向时间轴</strong>：共 ${state.tracks.length} 条同步轨道对齐于同一顶部年份标尺</span>
        <button class="btn btn-sm" data-quick-add-track="0">➕ 添加自定义时间点</button>
      </div>
      <div class="ax-hsplit-scroll" id="ax-h-scroll">
        <div class="ax-hsplit-canvas" style="grid-template-columns: 120px repeat(${slots.length}, ${colW}px);">
          <div class="ax-h-spine-label">⏳ 年份标尺</div>
          ${slots.map((sl) => `
            <div class="ax-h-spine-cell ${sl.isResonance ? 'is-resonance' : ''}">
              <div class="ax-h-spine-bar"></div>
              <button class="ax-tick-pill ${sl.isResonance ? 'res' : ''}" data-insert-year="${sl.anchorYear}">${sl.isResonance ? '⚡ ' : ''}${esc(sl.tickLabel)}</button>
            </div>
          `).join('')}
          ${state.tracks.map((tr, tIdx) => {
            const col = getTrackColor(tr);
            const hi = Boolean(state.hiddenTrackIndices[tIdx]);
            return `
              <div class="ax-h-lane-label" style="border-left:4px solid ${col};">
                <strong>${esc(tr.name)}</strong>
                <small>${tr.regions.map((r) => DB.getRegion(r).short).join('+')}</small>
                <div style="display:flex;gap:4px;margin-top:6px;">
                  <button class="ax-mini-btn" data-hide-track="${tIdx}">${hi ? '👁️' : '🙈'}</button>
                  <button class="ax-mini-btn" data-quick-add-track="${tIdx}">➕</button>
                </div>
              </div>
              ${slots.map((sl) => `
                <div class="ax-h-cell">
                  ${sl.buckets[tIdx].map((ev) => renderNodeCard(ev, col, tIdx, DB, notesMap, app)).join('')}
                </div>
              `).join('')}
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function render(container, app) {
    loadPersisted();
    const DB = window.HistoryDB;
    const meta = DB.meta;
    const notesMap = DB.getNotes();
    const q = app.getGlobalQuery();

    const ys = Math.min(Number(state.yearStart), Number(state.yearEnd));
    const ye = Math.max(Number(state.yearStart), Number(state.yearEnd));

    const trackEventsList = state.tracks.map((tr) => {
      let list = DB.filterEvents({
        query: q,
        regions: tr.regions,
        yearStart: ys,
        yearEnd: ye,
        dim: tr.dim || 'all',
        tiers: state.tiers
      });
      if (state.onlyMyNotesOrCustom) {
        list = list.filter((e) => e.isCustom || Boolean(notesMap[e.id]));
      }
      return list;
    });

    const totalCount = trackEventsList.reduce((acc, a) => acc + a.length, 0);
    const slots = buildAlignedSlots(trackEventsList);
    const resonanceCount = slots.filter((s) => s.isResonance).length;

    app.setTopbar(
      '交互对比时间轴',
      `${state.tracks.length} 轨对齐 · ${totalCount} 个时间点 · ${resonanceCount} 处同期共振`
    );

    const toolbarHtml = `
      <div class="ax-control-deck">
        <!-- Row 1: Quick Combo Presets -->
        <div class="ax-deck-row">
          <span class="ax-deck-label">常用组合</span>
          <div class="chip-bar">
            ${QUICK_COMBOS.map((c) => `
              <button class="chip ${state.activeComboId === c.id ? 'active' : ''}" data-combo="${c.id}">${esc(c.label)}</button>
            `).join('')}
          </div>
        </div>

        <!-- Row 2: Layout + Knowledge Mask Mode + Quick Add + Track Editor -->
        <div class="ax-deck-row ax-deck-main-actions">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <div class="seg-control">
              <button class="seg-btn ${state.layout === 'vertical' ? 'active' : ''}" data-ax-layout="vertical">↕️ 竖向对照轴${state.tracks.length === 2 ? '（左右分轨）' : ''}</button>
              <button class="seg-btn ${state.layout === 'horizontal' ? 'active' : ''}" data-ax-layout="horizontal">↔️ 横向对照轴${state.tracks.length === 2 ? '（上下分轨）' : ''}</button>
            </div>

            ${state.layout === 'horizontal' ? `
              <div class="seg-control">
                <button class="seg-btn ${state.zoom === 'compact' ? 'active' : ''}" data-ax-zoom="compact">紧凑</button>
                <button class="seg-btn ${state.zoom === 'normal' ? 'active' : ''}" data-ax-zoom="normal">标准</button>
                <button class="seg-btn ${state.zoom === 'wide' ? 'active' : ''}" data-ax-zoom="wide">宽屏</button>
              </div>
            ` : ''}

            <button class="btn btn-sm ${app.getAppHideState() ? 'btn-violet' : 'btn-hide-kp'}" id="ax-toggle-all-kp" title="一键隐藏或展开全部知识点（也可随时点击右上角常驻按钮或按 H 键）">
              ${app.getAppHideState() ? '👁️ 一键展开全部知识点' : '🙈 一键隐藏全部知识点（默写模式）'}
            </button>
          </div>

          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-sm ${state.showTrackEditor ? 'btn-primary' : ''}" id="ax-toggle-tracks">🧩 自由编排轨道板块 (${state.tracks.length}轨)</button>
            <button class="btn btn-sm btn-primary" id="ax-open-quick-add">➕ 添加时间点</button>
            ${(Object.keys(DB.getEventOverrides()).length + DB.getDeletedIds().length) > 0 ? `<button class="btn btn-sm" id="ax-restore-defaults" title="恢复所有被直接修改或移除的内置节点">↺ 恢复默认 (${Object.keys(DB.getEventOverrides()).length + DB.getDeletedIds().length})</button>` : ''}
            <button class="btn btn-sm btn-nlm-quick" id="ax-copy-nlm">🤖 复制当前时间轴给 NotebookLM</button>
          </div>
        </div>

        <!-- Row 3: Era Range & Tier Toggles -->
        <div class="ax-deck-row">
          <span class="ax-deck-label">时间跨度</span>
          <div class="chip-bar" style="flex:1;">
            ${ERA_RANGES.map((er) => `
              <button class="chip ${ys === er.ys && ye === er.ye ? 'active' : ''}" data-era-ys="${er.ys}" data-era-ye="${er.ye}">${esc(er.label)}</button>
            `).join('')}
            <div class="ax-year-inputs">
              <input type="number" id="ax-ys" value="${ys}" title="起始年（公元前填负数）" />
              <span>~</span>
              <input type="number" id="ax-ye" value="${ye}" title="终止年" />
              <button class="btn btn-sm" id="ax-year-apply">应用</button>
            </div>
          </div>
        </div>

        <div class="ax-deck-row">
          <span class="ax-deck-label">频度筛选</span>
          <div class="chip-bar">
            <button class="chip tier-core ${state.tiers.includes('core') ? 'active' : ''}" data-ax-tier="core">🔴 核心主干</button>
            <button class="chip tier-important ${state.tiers.includes('important') ? 'active' : ''}" data-ax-tier="important">🟡 选必延伸</button>
            <button class="chip tier-darkhorse ${state.tiers.includes('darkhorse') ? 'active' : ''}" data-ax-tier="darkhorse">🟣 冷门黑马</button>
            <button class="chip ${state.onlyMyNotesOrCustom ? 'active' : ''}" id="ax-only-mine">📝 仅看我的笔记与自建点</button>
          </div>
        </div>

        <!-- Expandable Track / Plate Composer -->
        ${state.showTrackEditor ? `
          <div class="ax-track-editor">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
              <strong style="font-size:12.5px;">🧩 往时间轴上自由填板块（每条轨道可多选任意地区、自定义名称与维度，最多 4 轨同屏对齐）：</strong>
              ${state.tracks.length < 4 ? `<button class="btn btn-sm btn-primary" id="ax-add-track">➕ 新增对比轨道</button>` : '<span class="hint" style="margin:0;">已达 4 轨上限</span>'}
            </div>
            <div class="slots-builder">
              ${state.tracks.map((tr, idx) => `
                <div class="slot-config-card" data-ax-track="${idx}">
                  <div class="slot-config-head">
                    <span style="font-size:11px;font-weight:800;color:${getTrackColor(tr)};">轨道 ${idx + 1}</span>
                    <input type="text" class="ax-tr-name" value="${esc(tr.name)}" />
                    ${state.tracks.length > 1 ? `<button class="btn-icon ax-tr-del" title="移除此轨道" style="width:24px;height:24px;font-size:11px;">✕</button>` : ''}
                  </div>
                  <div class="slot-region-pills">
                    ${meta.regions.map((r) => {
                      const on = tr.regions.includes(r.id);
                      return `<button class="rp-btn ${on ? 'on' : ''}" style="${on ? `background:${r.color};border-color:${r.color};` : ''}" data-ax-tr-reg="${r.id}">${r.icon}${esc(r.short)}</button>`;
                    }).join('')}
                  </div>
                  <div class="slot-year-row">
                    <select class="ax-tr-dim">
                      <option value="all" ${tr.dim === 'all' ? 'selected' : ''}>全维度</option>
                      ${Object.entries(meta.dimensions).map(([dk, dm]) => `<option value="${dk}" ${tr.dim === dk ? 'selected' : ''}>${dm.icon} ${esc(dm.label)}</option>`).join('')}
                    </select>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;

    const quickAddHtml = state.quickAddOpen ? renderQuickAddPanel(DB) : '';

    let axisHtml = '';
    if (slots.length === 0) {
      axisHtml = `
        <div class="card" style="text-align:center;padding:42px 20px;color:var(--text-muted);">
          <div style="font-size:30px;margin-bottom:8px;">🧭</div>
          <strong>当前轨道与年份区间下暂无时间点</strong>
          <p style="margin-top:6px;">你可以放宽年份跨度、勾选更多考点频度，或直接点击上方「➕ 添加时间点」自己填一个进去！</p>
        </div>
      `;
    } else {
      axisHtml = state.layout === 'horizontal'
        ? renderHorizontalAxis(slots, DB, notesMap, app)
        : renderVerticalAxis(slots, DB, notesMap, app);
    }

    container.innerHTML = toolbarHtml + quickAddHtml + axisHtml;
    bindEvents(container, app, trackEventsList);
  }

  function bindEvents(container, app, trackEventsList) {
    const DB = window.HistoryDB;
    const meta = DB.meta;

    // Quick combos
    container.querySelectorAll('[data-combo]').forEach((b) => {
      b.onclick = () => {
        const c = QUICK_COMBOS.find((x) => x.id === b.dataset.combo);
        if (!c) return;
        state.activeComboId = c.id;
        state.yearStart = c.yearStart;
        state.yearEnd = c.yearEnd;
        state.tracks = c.tracks.map((t, i) => ({ id: `tr_${Date.now()}_${i}`, name: t.name, regions: [...t.regions], dim: t.dim || 'all' }));
        persist();
        app.rerender();
      };
    });

    // Layout & zoom
    container.querySelectorAll('[data-ax-layout]').forEach((b) => {
      b.onclick = () => { state.layout = b.dataset.axLayout; persist(); app.rerender(); };
    });
    container.querySelectorAll('[data-ax-zoom]').forEach((b) => {
      b.onclick = () => { state.zoom = b.dataset.axZoom; persist(); app.rerender(); };
    });

    // Global Hide / Reveal Knowledge Points (synced with sticky topbar button & H shortcut)
    const toggleAllKp = container.querySelector('#ax-toggle-all-kp');
    if (toggleAllKp) {
      toggleAllKp.onclick = () => {
        state.hiddenTrackIndices = {};
        app.toggleGlobalHideKnowledge();
      };
    }

    // Per-track One-Click Hide / Reveal Knowledge Points
    container.querySelectorAll('[data-hide-track]').forEach((b) => {
      b.onclick = () => {
        const idx = Number(b.dataset.hideTrack);
        state.hiddenTrackIndices[idx] = !state.hiddenTrackIndices[idx];
        app.clearKpOverrides();
        app.rerender();
        app.toast(state.hiddenTrackIndices[idx] ? `🙈 已一键隐藏「${state.tracks[idx]?.name}」本轨全部知识点` : `👁️ 已展开「${state.tracks[idx]?.name}」本轨知识点`);
      };
    });

    // Track editor toggle & add
    const toggleTr = container.querySelector('#ax-toggle-tracks');
    if (toggleTr) toggleTr.onclick = () => { state.showTrackEditor = !state.showTrackEditor; app.rerender(); };

    const addTr = container.querySelector('#ax-add-track');
    if (addTr) {
      addTr.onclick = () => {
        if (state.tracks.length >= 4) return;
        const used = new Set(state.tracks.flatMap((t) => t.regions));
        const nextR = meta.regions.find((r) => !used.has(r.id)) || meta.regions[3];
        state.tracks.push({ id: `tr_${Date.now()}`, name: nextR.short, regions: [nextR.id], dim: 'all' });
        state.activeComboId = '';
        persist();
        app.rerender();
      };
    }

    // Track config editing
    container.querySelectorAll('[data-ax-track]').forEach((card) => {
      const idx = Number(card.dataset.axTrack);
      const tr = state.tracks[idx];
      card.querySelector('.ax-tr-name').onchange = (e) => {
        tr.name = e.target.value.trim() || `轨道 ${idx + 1}`;
        state.activeComboId = '';
        persist();
        app.rerender();
      };
      const del = card.querySelector('.ax-tr-del');
      if (del) del.onclick = () => { state.tracks.splice(idx, 1); state.activeComboId = ''; persist(); app.rerender(); };
      card.querySelectorAll('[data-ax-tr-reg]').forEach((rb) => {
        rb.onclick = () => {
          const rid = rb.dataset.axTrReg;
          if (tr.regions.includes(rid)) {
            if (tr.regions.length > 1) tr.regions = tr.regions.filter((x) => x !== rid);
          } else {
            tr.regions.push(rid);
          }
          state.activeComboId = '';
          persist();
          app.rerender();
        };
      });
      card.querySelector('.ax-tr-dim').onchange = (e) => { tr.dim = e.target.value; persist(); app.rerender(); };
    });

    // Era ranges & custom years
    container.querySelectorAll('[data-era-ys]').forEach((b) => {
      b.onclick = () => {
        state.yearStart = Number(b.dataset.eraYs);
        state.yearEnd = Number(b.dataset.eraYe);
        state.activeComboId = '';
        persist();
        app.rerender();
      };
    });
    const yrBtn = container.querySelector('#ax-year-apply');
    if (yrBtn) {
      yrBtn.onclick = () => {
        state.yearStart = Number(container.querySelector('#ax-ys').value);
        state.yearEnd = Number(container.querySelector('#ax-ye').value);
        state.activeComboId = '';
        persist();
        app.rerender();
      };
    }

    // Tier filter chips
    container.querySelectorAll('[data-ax-tier]').forEach((b) => {
      b.onclick = () => {
        const t = b.dataset.axTier;
        if (state.tiers.includes(t)) {
          if (state.tiers.length > 1) state.tiers = state.tiers.filter((x) => x !== t);
        } else {
          state.tiers.push(t);
        }
        app.rerender();
      };
    });
    const onlyMine = container.querySelector('#ax-only-mine');
    if (onlyMine) onlyMine.onclick = () => { state.onlyMyNotesOrCustom = !state.onlyMyNotesOrCustom; app.rerender(); };

    // Per-card knowledge point hide/reveal
    container.querySelectorAll('[data-toggle-kp]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const id = b.dataset.toggleKp;
        const trIdx = Number(b.dataset.kpTrack);
        app.toggleCardKnowledge(id, Boolean(state.hiddenTrackIndices[trIdx]));
      };
    });

    // Per-card inline note open/close & save
    container.querySelectorAll('[data-toggle-note]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const id = b.dataset.toggleNote;
        state.openNoteIds[id] = !state.openNoteIds[id];
        app.rerender();
        if (state.openNoteIds[id]) {
          const ta = container.querySelector(`[data-note-input="${id}"]`);
          if (ta) ta.focus();
        }
      };
    });
    container.querySelectorAll('[data-save-note]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const id = b.dataset.saveNote;
        const ta = container.querySelector(`[data-note-input="${id}"]`);
        if (ta) {
          DB.saveNote(id, ta.value);
          state.openNoteIds[id] = false;
          app.toast('📝 笔记已直接保存到该时间节点！');
          app.rerender();
        }
      };
    });

    // Open full detail drawer
    container.querySelectorAll('[data-open-drawer]').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); app.openEventDrawer(b.dataset.openDrawer); };
    });

    // Student Quick Add triggers (toolbar, per-track header, or clicking any axis year tick!)
    const openQaBtn = container.querySelector('#ax-open-quick-add');
    if (openQaBtn) {
      openQaBtn.onclick = () => {
        state.editingCustomId = null;
        state.quickAddTrackIdx = 0;
        state.quickAddPrefillYear = '';
        state.quickAddOpen = !state.quickAddOpen;
        app.rerender();
      };
    }
    container.querySelectorAll('[data-quick-add-track]').forEach((b) => {
      b.onclick = () => {
        state.editingCustomId = null;
        state.quickAddTrackIdx = Number(b.dataset.quickAddTrack);
        state.quickAddPrefillYear = '';
        state.quickAddOpen = true;
        app.rerender();
        const yIn = container.querySelector('#ax-qa-year');
        if (yIn) yIn.focus();
      };
    });
    container.querySelectorAll('[data-insert-year]').forEach((b) => {
      b.onclick = () => {
        state.editingCustomId = null;
        state.quickAddPrefillYear = b.dataset.insertYear;
        state.quickAddOpen = true;
        app.rerender();
        const tIn = container.querySelector('#ax-qa-title');
        if (tIn) tIn.focus();
      };
    });

    // Quick add form submit/cancel
    const qaClose = container.querySelector('#ax-qa-close');
    const qaCancel = container.querySelector('#ax-qa-cancel');
    if (qaClose) qaClose.onclick = () => { state.quickAddOpen = false; state.editingCustomId = null; app.rerender(); };
    if (qaCancel) qaCancel.onclick = () => { state.quickAddOpen = false; state.editingCustomId = null; app.rerender(); };

    const qaSubmit = container.querySelector('#ax-qa-submit');
    if (qaSubmit) {
      qaSubmit.onclick = () => {
        const yearVal = Number(container.querySelector('#ax-qa-year').value);
        const title = container.querySelector('#ax-qa-title').value.trim();
        if (Number.isNaN(yearVal) || container.querySelector('#ax-qa-year').value.trim() === '' || !title) {
          app.toast('请填写有效的年份与具体事件名称');
          return;
        }
        const dateLabel = container.querySelector('#ax-qa-datelabel').value.trim() || DB.formatYear(yearVal);
        const region = container.querySelector('#ax-qa-region').value;
        const tier = container.querySelector('#ax-qa-tier').value;
        const summary = container.querySelector('#ax-qa-summary').value.trim() || '自定义补充历史知识点。';
        const noteText = container.querySelector('#ax-qa-note').value.trim();

        // Ensure timeline range encompasses newly added year so student immediately sees their node!
        if (yearVal < state.yearStart) state.yearStart = yearVal;
        if (yearVal > state.yearEnd) state.yearEnd = yearVal;
        if (!state.tiers.includes(tier)) state.tiers.push(tier);

        // Ensure at least one track displays the chosen region (auto-add to target track if missing)
        if (!state.tracks.some((t) => t.regions.includes(region))) {
          const target = state.tracks[state.quickAddTrackIdx] || state.tracks[0];
          if (target) target.regions.push(region);
        }

        if (state.editingCustomId) {
          DB.updateCustomEvent(state.editingCustomId, { year: yearVal, dateLabel, title, region, tier, summary });
          if (noteText) DB.saveNote(state.editingCustomId, noteText);
          app.toast('✅ 已更新你的自定义时间点！');
        } else {
          const newId = `custom_${Date.now()}`;
          DB.addCustomEvents([{
            id: newId,
            year: yearVal,
            dateLabel,
            title,
            region,
            tier,
            dimensions: ['politics'],
            textbook: '学生自建时间点',
            summary,
            gaokaoFocus: '来自时间轴手工添加，可随时点击隐藏知识点默写或记笔记。'
          }]);
          if (noteText) DB.saveNote(newId, noteText);
          app.toast(`✅ 已将「${dateLabel} ${title}」精准填入时间轴！`);
        }
        state.quickAddOpen = false;
        state.editingCustomId = null;
        persist();
        app.rerender();
      };
    }

    // Edit & Delete ANY event (both built-in and custom) directly on axis
    container.querySelectorAll('[data-edit-custom]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        state.editingCustomId = b.dataset.editCustom;
        state.quickAddOpen = true;
        app.rerender();
        const panel = container.querySelector('.ax-quick-add');
        if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      };
    });
    container.querySelectorAll('[data-del-custom]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        DB.removeCustomEvent(b.dataset.delCustom);
        app.toast('🗑️ 已从时间轴移除该节点（可随时点上方「↺ 恢复默认」还原）');
        app.rerender();
      };
    });
    const restoreBtn = container.querySelector('#ax-restore-defaults');
    if (restoreBtn) {
      restoreBtn.onclick = () => {
        DB.restoreAllBuiltInEdits();
        app.toast('↺ 已还原所有内置节点的默认内容与已移除条目！');
        app.rerender();
      };
    }

    // Copy current axis combination as NotebookLM prompt
    const copyNlm = container.querySelector('#ax-copy-nlm');
    if (copyNlm) {
      copyNlm.onclick = () => {
        const notesMap = DB.getNotes();
        const desc = state.tracks.map((tr, i) => {
          const evs = trackEventsList[i] || [];
          return `【轨道${i + 1}：${tr.name}（${evs.length}项）】${evs.slice(0, 10).map((e) => `${e.dateLabel}${e.title}`).join('；')}`;
        }).join('\n');
        const notedList = Object.entries(notesMap).slice(0, 8).map(([id, n]) => {
          const ev = DB.getAllEvents().find((x) => x.id === id);
          return `- ${ev ? `${ev.dateLabel} ${ev.title}` : id}：${n.text}`;
        }).join('\n');
        const prompt = `请严格结合已上传的历史时空知识源，针对我当前在「交互对比时间轴」编排的以下板块（${DB.formatYear(state.yearStart)}—${DB.formatYear(state.yearEnd)}）：\n${desc}\n${notedList ? `\n我在这条时间轴上记下的学生笔记：\n${notedList}\n` : ''}\n请帮我：\n1. 按时间顺序梳理这几条轨道的同期对照关系与阶段特征；\n2. 针对每条轨道提炼“极简一句话背诵知识点”；\n3. 补充 3 个我当前区间里容易忽略的冷门时间点（用纯 JSON 输出方便我直接导入时间轴）。`;
        app.copyText(prompt, '已复制当前时间轴编排的 NotebookLM 联动追问词！');
      };
    }

    // Horizontal wheel convenience
    const hScroll = container.querySelector('#ax-h-scroll');
    if (hScroll) {
      hScroll.addEventListener('wheel', (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && !e.target.closest('textarea')) {
          hScroll.scrollLeft += e.deltaY;
          e.preventDefault();
        }
      }, { passive: false });
    }
  }

  window.HistoryAxisView = {
    render,
    clearTrackHidden: () => { state.hiddenTrackIndices = {}; }
  };
})();
