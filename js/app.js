/* 史纬 · ChronoAtlas — 主应用控制器（视图路由、详情抽屉、同期共振联动、自定义导入与 Markdown 导出） */
(function () {
  let currentView = 'axis';
  let globalQuery = '';
  let activeDrawerEventId = null;
  let globalHideKnowledge = localStorage.getItem('chronoatlas_hide_kp_v1') === '1';
  let kpOverrides = {}; // eventId -> boolean (explicit show/hide override relative to global state)

  function isKnowledgeVisible(eventId, trackHidden = false) {
    if (Object.prototype.hasOwnProperty.call(kpOverrides, eventId)) {
      return Boolean(kpOverrides[eventId]);
    }
    return !(globalHideKnowledge || trackHidden);
  }

  function toggleCardKnowledge(eventId, trackHidden = false) {
    const cur = isKnowledgeVisible(eventId, trackHidden);
    kpOverrides[eventId] = !cur;
    rerender();
  }

  function updateGlobalHideButton() {
    const btn = document.getElementById('btn-global-hide-kp');
    if (!btn) return;
    btn.classList.toggle('is-hidden-mode', globalHideKnowledge);
    btn.textContent = globalHideKnowledge ? '👁️ 一键展开知识点' : '🙈 一键隐藏知识点';
  }

  function toggleGlobalHideKnowledge(forceState) {
    globalHideKnowledge = typeof forceState === 'boolean' ? forceState : !globalHideKnowledge;
    kpOverrides = {};
    if (window.HistoryAxisView && window.HistoryAxisView.clearTrackHidden) {
      window.HistoryAxisView.clearTrackHidden();
    }
    localStorage.setItem('chronoatlas_hide_kp_v1', globalHideKnowledge ? '1' : '0');
    updateGlobalHideButton();
    rerender();
    toast(globalHideKnowledge
      ? '🙈 已一键隐藏全部知识点（默写背诵模式）！点击单卡可单独揭晓，按 H 键可随时切换'
      : '👁️ 已一键展开全部时间节点的课本知识点！');
  }

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2800);
  }

  function copyText(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast(successMsg || '已复制到剪贴板！')).catch(() => fallbackCopy(text, successMsg));
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast(successMsg || '已复制到剪贴板！'); } catch { toast('复制失败，请手动选中复制'); }
    ta.remove();
  }

  function downloadTextFile(filename, text) {
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function setTopbar(title, badge) {
    const t = document.getElementById('topbar-title');
    const b = document.getElementById('topbar-badge');
    if (t) t.textContent = title;
    if (b) b.textContent = badge;
  }

  function updateRailStats() {
    const DB = window.HistoryDB;
    const all = DB.getAllEvents();
    const core = all.filter((e) => e.tier === 'core').length;
    const dark = all.filter((e) => e.tier === 'darkhorse').length;
    const china = all.filter((e) => e.region === 'china').length;
    const world = all.length - china;
    const papersCount = DB.getAllPapers().length;
    const errNotesCount = DB.getAllErrorNotes().length;
    const srsSum = DB.getSrsSummary ? DB.getSrsSummary() : { due: 0, killed: 0 };
    const duePill = document.getElementById('nav-due-pill');
    if (duePill) {
      duePill.innerHTML = srsSum.due > 0 ? `<span class="nav-due-pill">${srsSum.due}</span>` : '';
    }
    const box = document.getElementById('rail-stats');
    if (!box) return;
    box.innerHTML = `
      <div style="font-weight:700;color:#fff;font-size:12px;">📊 知识库与错题统计</div>
      <div class="rail-stat-grid">
        <div class="rail-stat-cell"><b>${all.length}</b><span>全部时空节点</span></div>
        <div class="rail-stat-cell"><b style="color:#c4b5fd;">${dark}</b><span>🟣 冷门黑马</span></div>
        <div class="rail-stat-cell"><b style="color:#fca5a5;">${china}</b><span>中国史考点</span></div>
        <div class="rail-stat-cell"><b style="color:#93c5fd;">${world}</b><span>世界史七区</span></div>
      </div>
      <div style="margin-top:6px;font-size:10.5px;color:#94a3b8;">套卷 ${papersCount} · 错题 ${errNotesCount} · 到期 ${srsSum.due} · 已斩 ${srsSum.killed}</div>
    `;
  }

  function switchView(viewName) {
    if (currentView === 'map' && viewName !== 'map' && window.HistoryMapView && window.HistoryMapView.cleanup) {
      window.HistoryMapView.cleanup();
    }
    currentView = viewName;
    document.querySelectorAll('#nav-menu .nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });
    rerender();
  }

  function rerender() {
    updateRailStats();
    const container = document.getElementById('view-container');
    if (!container) return;
    const api = getAppApi();
    if (currentView === 'axis') window.HistoryAxisView.render(container, api);
    else if (currentView === 'timeline') window.HistoryTimelineView.render(container, api);
    else if (currentView === 'compare') window.HistoryCompareView.render(container, api);
    else if (currentView === 'map') window.HistoryMapView.render(container, api);
    else if (currentView === 'quiz') window.HistoryQuizView.render(container, api);
    else if (currentView === 'errorbook') window.HistoryErrorNotebookView.render(container, api);
    else if (currentView === 'reviewhub') window.HistoryReviewHubView.render(container, api);
    else if (currentView === 'nlm') window.HistoryNlmHubView.render(container, api);
  }

  function openEventDrawer(eventId) {
    const DB = window.HistoryDB;
    const ev = DB.getAllEvents().find((e) => e.id === eventId);
    if (!ev) return;
    activeDrawerEventId = eventId;

    const reg = DB.getRegion(ev.region);
    const tier = DB.meta.tiers[ev.tier] || DB.meta.tiers.important;
    const era = DB.getEra(ev.era);
    const peers = DB.getSynchronousPeers(ev, 6);
    const noteObj = DB.getNotes()[ev.id];

    document.getElementById('drawer-badges').innerHTML = `
      <span class="tag" style="background:${reg.soft};color:${reg.color};">${reg.icon} ${esc(reg.name)}</span>
      <span class="tag" style="background:${tier.bg};color:${tier.color};">${esc(tier.badge)}</span>
      <span class="tag" style="background:var(--bg-subtle);color:var(--text-2);border:1px solid var(--border);">${esc(era.name)}</span>
    `;

    document.getElementById('drawer-body').innerHTML = `
      <div>
        <div style="font-family:var(--font-serif);font-size:15px;font-weight:700;color:var(--accent);" class="num">${esc(ev.dateLabel)}</div>
        <h2 class="drawer-title">${esc(ev.title)}</h2>
        <div style="font-size:12px;color:var(--text-muted);margin-top:4px;">📖 教材出处：${esc(ev.textbook)} · 维度：${(ev.dimensions || []).map((d) => DB.meta.dimensions[d]?.label || d).join(' / ')}</div>
      </div>

      <div class="drawer-section">
        <h4>📜 核心史实梳理</h4>
        <p style="font-size:13.5px;line-height:1.65;">${esc(ev.summary)}</p>
      </div>

      <div class="drawer-section" style="background:var(--amber-soft);border-color:rgba(180,83,9,0.28);">
        <h4 style="color:var(--amber);">🎯 高考命题切入点与时空辨析</h4>
        <p style="font-size:13px;line-height:1.65;color:var(--text);">${esc(ev.gaokaoFocus)}</p>
      </div>

      <div class="drawer-section">
        <h4>⚡ 同一时空截面·世界其他地区正在发生（点击跳转）</h4>
        ${peers.length ? peers.map((p) => {
          const pr = DB.getRegion(p.region);
          const diff = Math.abs(p.year - ev.year);
          return `
            <div class="peer-item" data-peer-id="${esc(p.id)}">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong style="color:${pr.color};">${pr.icon} ${esc(pr.short)} · ${esc(p.dateLabel)}</strong>
                <span style="font-size:11px;color:var(--violet);">${diff === 0 ? '🔥 同年!' : `差 ${diff} 年`}</span>
              </div>
              <div style="font-weight:600;margin-top:2px;">${esc(p.title)}</div>
            </div>
          `;
        }).join('') : '<p class="hint">该远古时段跨区相邻事件较少，可在「任意组合对比台」放宽年份范围查看。</p>'}
      </div>

      <div class="drawer-section">
        <h4>📝 我的学习笔记 / 模考关联记录</h4>
        <textarea id="drawer-note-in" rows="3" style="width:100%;padding:8px;border:1px solid var(--border-strong);border-radius:8px;background:var(--bg-surface);color:var(--text);font-family:inherit;font-size:12.5px;" placeholder="记下你做过的真题考法、易混点或课堂补充…">${esc(noteObj ? noteObj.text : '')}</textarea>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:7px;flex-wrap:wrap;gap:6px;">
          <span style="font-size:11px;color:var(--text-muted);">${noteObj ? `上次保存：${noteObj.updatedAt}` : '支持一键同步回 NotebookLM'}</span>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-sm btn-primary" id="drawer-save-note">💾 保存笔记</button>
            <button class="btn btn-sm btn-nlm-quick" id="drawer-ask-nlm">🤖 复制 NLM 深度追问</button>
          </div>
        </div>
      </div>

      ${ev.isCustom ? `<button class="btn btn-sm" id="drawer-del-custom" style="color:var(--accent);border-color:var(--accent);">🗑️ 删除此条自定义时间点</button>` : ''}
    `;

    document.getElementById('detail-backdrop').classList.remove('hidden');
    document.getElementById('detail-drawer').classList.remove('hidden');

    document.querySelectorAll('[data-peer-id]').forEach((el) => {
      el.onclick = () => openEventDrawer(el.dataset.peerId);
    });

    document.getElementById('drawer-save-note').onclick = () => {
      const txt = document.getElementById('drawer-note-in').value;
      DB.saveNote(ev.id, txt);
      toast('📝 笔记已保存！');
      rerender();
      openEventDrawer(ev.id);
    };

    document.getElementById('drawer-ask-nlm').onclick = () => {
      const peerTxt = peers.slice(0, 4).map((p) => `${p.dateLabel} ${DB.getRegion(p.region).short}「${p.title}」`).join('；');
      const prompt = `请结合已上传的统编历史知识源，深度解析【${ev.dateLabel} · ${ev.title}（${reg.name}，${ev.textbook}）】：\n1. 它在本国/本地区历史演进中的承上启下作用；\n2. 将它与同时期其他地区事件（${peerTxt || '同期世界大势'}）进行横向对比，提炼 2 条新高考大题可直接使用的史论句；\n3. 列出 2 个选择题常见“时空错位干扰项”陷阱。`;
      copyText(prompt, '已复制单点深度追问词，可直接粘贴到 NotebookLM！');
    };

    const delBtn = document.getElementById('drawer-del-custom');
    if (delBtn) {
      delBtn.onclick = () => {
        DB.removeCustomEvent(ev.id);
        closeEventDrawer();
        rerender();
        toast('已删除自定义时间点');
      };
    }
  }

  function closeEventDrawer() {
    activeDrawerEventId = null;
    document.getElementById('detail-backdrop').classList.add('hidden');
    document.getElementById('detail-drawer').classList.add('hidden');
  }

  function openImportModal(defaultTab = 'single') {
    const DB = window.HistoryDB;
    const sel = document.getElementById('ce-region');
    if (sel && !sel.options.length) {
      sel.innerHTML = DB.meta.regions.map((r) => `<option value="${r.id}">${r.icon} ${esc(r.name)}</option>`).join('');
    }
    document.getElementById('import-modal').classList.remove('hidden');
    switchModalTab(defaultTab);
  }

  function closeImportModal() {
    document.getElementById('import-modal').classList.add('hidden');
  }

  function switchModalTab(tab) {
    document.querySelectorAll('.mtab').forEach((b) => b.classList.toggle('active', b.dataset.mtab === tab));
    document.getElementById('mtab-single').classList.toggle('hidden', tab !== 'single');
    document.getElementById('mtab-json').classList.toggle('hidden', tab !== 'json');
  }

  function buildFullKnowledgeMarkdown() {
    const DB = window.HistoryDB;
    const all = DB.getAllEvents();
    const lines = [
      '# 史纬 ChronoAtlas · 高考历史时空分布全量知识源（统编五册汇总 + 冷门黑马）',
      `> 导出时间：${new Date().toLocaleString('zh-CN')} · 共收录 ${all.length} 个时空节点（含个人自定义补充）`,
      ''
    ];
    DB.meta.eras.forEach((era) => {
      const list = all.filter((e) => e.era === era.id);
      if (!list.length) return;
      lines.push(`## ${era.name}（${era.label}）`, '');
      list.forEach((e) => {
        const reg = DB.getRegion(e.region);
        const tier = DB.meta.tiers[e.tier];
        lines.push(`- **${e.dateLabel}** | [${reg.short}] | ${tier.badge} | **${e.title}**（${e.textbook}）`);
        lines.push(`  - 史实：${e.summary}`);
        lines.push(`  - 考眼与联动：${e.gaokaoFocus}`);
      });
      lines.push('');
    });
    return lines.join('\n');
  }

  function buildPersonalDeltaMarkdown() {
    const DB = window.HistoryDB;
    const notes = DB.getNotes();
    const errNotes = DB.getAllErrorNotes();
    const customs = DB.getCustomEvents();
    const allMap = Object.fromEntries(DB.getAllEvents().map((e) => [e.id, e]));
    const lines = [
      '# 史纬 ChronoAtlas · 个人学习增量包（时间轴笔记 + 多维错题笔记 + 自定义考点）',
      `> 生成时间：${new Date().toLocaleString('zh-CN')} · 可直接上传至 NotebookLM 与教材主干源联合追问`,
      '',
      `## 一、时间轴定点笔记（${Object.keys(notes).length} 条）`
    ];
    Object.entries(notes).forEach(([id, n]) => {
      const ev = allMap[id];
      lines.push(`- **${ev ? `${ev.dateLabel} ${ev.title}` : id}**：${n.text}（${n.updatedAt}）`);
    });
    lines.push('', `## 二、多维大错题笔记本沉淀（${errNotes.length} 条）`);
    errNotes.forEach((n, i) => {
      const t = n.tags || {};
      lines.push(`${i + 1}. 【${n.paperTitle}${n.questionNo ? ` 第${n.questionNo}题` : ''}】[${t.era}/${t.region}/${t.dimension}/${t.textbook} | ${(t.errorTypes || []).join('、')} | ${(t.topics || []).join(' ')}]`);
      lines.push(`   - 题干：${n.stem.replace(/\n/g, ' ')}`);
      lines.push(`   - 正解：${n.answer} ｜ 错选：${n.userChoice || '—'}`);
      lines.push(`   - 沉淀笔记：${(n.noteBody || n.analysis).replace(/\n/g, ' ')}`);
    });
    lines.push('', `## 三、个人/NotebookLM 扩充时间点（${customs.length} 条）`);
    customs.forEach((c) => lines.push(`- **${c.dateLabel}** [${DB.getRegion(c.region).short}] ${c.title}：${c.summary}`));
    return lines.join('\n');
  }

  function getAppApi() {
    return {
      rerender,
      switchView,
      getCurrentView: () => currentView,
      getGlobalQuery: () => globalQuery,
      clearGlobalQuery: () => {
        globalQuery = '';
        const inp = document.getElementById('global-search');
        if (inp) inp.value = '';
      },
      setTopbar,
      openEventDrawer,
      openImportModal,
      toast,
      copyText,
      downloadTextFile,
      getAppHideState: () => globalHideKnowledge,
      isKnowledgeVisible,
      toggleCardKnowledge,
      toggleGlobalHideKnowledge,
      clearKpOverrides: () => { kpOverrides = {}; },
      buildFullKnowledgeMarkdown,
      buildPersonalDeltaMarkdown
    };
  }

  function init() {
    // Nav switching
    document.querySelectorAll('#nav-menu .nav-item').forEach((btn) => {
      btn.onclick = () => switchView(btn.dataset.view);
    });

    // Global search -> filter in place on axis or timeline, otherwise switch to axis
    const searchIn = document.getElementById('global-search');
    if (searchIn) {
      searchIn.oninput = () => {
        globalQuery = searchIn.value;
        if (!['axis', 'timeline'].includes(currentView) && globalQuery.trim().length >= 1) {
          switchView('axis');
        } else {
          rerender();
        }
      };
    }

    document.getElementById('btn-open-nlm-view').onclick = () => switchView('nlm');
    document.getElementById('btn-add-event').onclick = () => openImportModal('single');
    const hideKpBtn = document.getElementById('btn-global-hide-kp');
    if (hideKpBtn) {
      updateGlobalHideButton();
      hideKpBtn.onclick = () => toggleGlobalHideKnowledge();
    }
    // Keyboard shortcut 'H' to instantly hide/reveal all knowledge points (when not typing)
    document.addEventListener('keydown', (e) => {
      if (e.key && e.key.toLowerCase() === 'h' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const tag = (e.target && e.target.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
        toggleGlobalHideKnowledge();
      }
    });
    document.getElementById('btn-export-md').onclick = () => {
      const md = buildFullKnowledgeMarkdown();
      downloadTextFile('史纬ChronoAtlas_全量高考历史时空知识源.md', md);
      toast('📥 已导出完整 NotebookLM Markdown 知识源！');
    };

    // Theme toggle
    const themeBtn = document.getElementById('btn-theme');
    const savedTheme = localStorage.getItem('chronoatlas_theme') || 'light';
    document.documentElement.setAttribute('data-theme', savedTheme);
    themeBtn.textContent = savedTheme === 'dark' ? '☀️ 典籍' : '🌙 暗夜';
    themeBtn.onclick = () => {
      const cur = document.documentElement.getAttribute('data-theme');
      const next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('chronoatlas_theme', next);
      themeBtn.textContent = next === 'dark' ? '☀️ 典籍' : '🌙 暗夜';
    };

    // Drawer close
    document.getElementById('drawer-close').onclick = closeEventDrawer;
    document.getElementById('detail-backdrop').onclick = closeEventDrawer;

    // Import modal bindings
    document.getElementById('import-modal-close').onclick = closeImportModal;
    document.getElementById('import-modal').onclick = (e) => { if (e.target.id === 'import-modal') closeImportModal(); };
    document.querySelectorAll('.mtab').forEach((b) => { b.onclick = () => switchModalTab(b.dataset.mtab); });

    document.getElementById('ce-save-single').onclick = () => {
      const year = Number(document.getElementById('ce-year').value);
      const title = document.getElementById('ce-title').value.trim();
      if (Number.isNaN(year) || !title) { toast('请填写有效的起始年份与事件标题'); return; }
      const dims = document.getElementById('ce-dims').value.split(/[,，\s]+/).filter((d) => ['politics', 'economy', 'culture', 'diplomacy'].includes(d));
      window.HistoryDB.addCustomEvents([{
        year,
        dateLabel: document.getElementById('ce-datelabel').value.trim() || window.HistoryDB.formatYear(year),
        title,
        region: document.getElementById('ce-region').value,
        tier: document.getElementById('ce-tier').value,
        dimensions: dims.length ? dims : ['politics'],
        textbook: document.getElementById('ce-book').value.trim() || '个人补充',
        summary: document.getElementById('ce-summary').value.trim(),
        gaokaoFocus: document.getElementById('ce-focus').value.trim()
      }]);
      closeImportModal();
      rerender();
      toast('✅ 已成功将新时间点加入时空轴与对比台！');
    };

    document.getElementById('ce-copy-schema-prompt').onclick = () => {
      const p = `请根据本笔记本中的历史教材或模考真题，帮我整理 5~10 个我尚未收录的高考冷门/补充时间点，严格以纯 JSON 数组格式输出（不要多余解释），字段规范如下：\n[\n  {\n    "year": 1625,\n    "dateLabel": "1625年",\n    "title": "事件名称",\n    "region": "china | west_europe | east_europe_russia | americas | east_south_asia | west_asia_nafrica | africa | global",\n    "tier": "core | important | darkhorse",\n    "dimensions": ["politics", "economy", "culture", "diplomacy"],\n    "textbook": "选必1·第12课",\n    "summary": "简明史实摘要",\n    "gaokaoFocus": "高考命题切入与同期对比提示"\n  }\n]`;
      copyText(p, '已复制 NotebookLM JSON 抽取提示词！');
    };

    document.getElementById('ce-save-json').onclick = () => {
      const raw = document.getElementById('ce-json-box').value.trim();
      if (!raw) { toast('请先粘贴 JSON 内容'); return; }
      try {
        const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
        const parsed = JSON.parse(cleaned);
        const arr = Array.isArray(parsed) ? parsed : [parsed];
        const count = window.HistoryDB.addCustomEvents(arr);
        if (count > 0) {
          closeImportModal();
          rerender();
          toast(`✅ 成功导入 ${count} 条新历史时间点！`);
        } else {
          toast('未检测到有效的新时间点字段（需包含 year 与 title）');
        }
      } catch (err) {
        toast('JSON 解析失败，请检查括号与引号格式');
      }
    };

    rerender();
  }

  window.addEventListener('DOMContentLoaded', init);
})();
