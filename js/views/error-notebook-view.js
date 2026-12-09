/* 视图：多维大错题笔记本（双向同步全套卷错题笔记 + 7 维标签自由叠加专题复习 + 专题重刷 + NotebookLM 专题导出） */
(function () {
  const state = {
    filters: {
      paperId: [],
      era: [],
      region: [],
      dimension: [],
      textbook: [],
      errorType: [],
      mastery: [],
      topic: []
    },
    query: '',
    editingId: null,
    redrillActive: false,
    redrillIdx: 0,
    redrillChoice: null
  };

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function hasAnyFilter() {
    return Boolean(state.query.trim()) || Object.values(state.filters).some((arr) => arr.length > 0);
  }

  function applyFilters(allNotes) {
    const q = state.query.trim().toLowerCase();
    return allNotes.filter((n) => {
      const t = n.tags || {};
      if (state.filters.paperId.length && !state.filters.paperId.includes(n.paperId)) return false;
      if (state.filters.era.length && !state.filters.era.includes(t.era)) return false;
      if (state.filters.region.length && !state.filters.region.includes(t.region)) return false;
      if (state.filters.dimension.length && !state.filters.dimension.includes(t.dimension)) return false;
      if (state.filters.textbook.length && !state.filters.textbook.includes(t.textbook)) return false;
      if (state.filters.mastery.length && !state.filters.mastery.includes(n.mastery || 'todo')) return false;
      if (state.filters.errorType.length && !(t.errorTypes || []).some((e) => state.filters.errorType.includes(e))) return false;
      if (state.filters.topic.length && !(t.topics || []).some((tp) => state.filters.topic.includes(tp))) return false;
      if (q) {
        const hay = `${n.paperTitle} ${n.stem} ${n.noteBody} ${n.analysis} ${(t.topics || []).join(' ')} ${(t.errorTypes || []).join(' ')} ${t.era} ${t.region} ${t.dimension} ${t.textbook}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function countBy(list, getter) {
    const counts = {};
    list.forEach((item) => {
      const vals = getter(item);
      (Array.isArray(vals) ? vals : [vals]).filter(Boolean).forEach((v) => { counts[v] = (counts[v] || 0) + 1; });
    });
    return counts;
  }

  function buildThematicMarkdown(filteredNotes, formulaText) {
    const lines = [
      `# 📓 史纬 ChronoAtlas · 多维专题错题笔记复习册`,
      `> 导出时间：${new Date().toLocaleString('zh-CN')} · 当前叠加条件：${formulaText || '全部错题'} · 共 ${filteredNotes.length} 题`,
      `> 用途：可直接上传至 NotebookLM 历史笔记本，让 AI 针对此薄弱专题生成针对性讲解、对比表与变式押题卷！`,
      ''
    ];
    filteredNotes.forEach((n, idx) => {
      const t = n.tags || {};
      lines.push(`## ${idx + 1}. [${n.paperTitle}${n.questionNo ? ` 第${n.questionNo}题` : ''}]`);
      lines.push(`- **多维标签**：${t.era || ''} / ${t.region || ''} / ${t.dimension || ''} / ${t.textbook || ''} | 错因：${(t.errorTypes || []).join('、')} | 专题：${(t.topics || []).join(' ')}`);
      lines.push(`- **原题材料**：${n.stem}`);
      if (n.options && Object.keys(n.options).length) {
        lines.push(`- **选项**：${['A', 'B', 'C', 'D'].filter((k) => n.options[k]).map((k) => `${k}.${n.options[k]}`).join(' | ')}`);
      }
      lines.push(`- **正解 / 我的错选**：正解 **${n.answer}** ｜ 曾选 **${n.userChoice || '—'}**`);
      lines.push(`- **课本解析**：${n.analysis}`);
      lines.push(`- **我的沉淀笔记**：\n${n.noteBody || '（待补充个人笔记）'}`);
      lines.push('');
    });
    return lines.join('\n');
  }

  function render(container, app) {
    const DB = window.HistoryDB;
    const schema = window.HISTORY_EXAM_TAG_SCHEMA;
    const allNotes = DB.getAllErrorNotes();
    const filtered = applyFilters(allNotes);

    const todoCnt = allNotes.filter((n) => (n.mastery || 'todo') === 'todo').length;
    const revCnt = allNotes.filter((n) => n.mastery === 'reviewing').length;
    const masCnt = allNotes.filter((n) => n.mastery === 'mastered').length;

    app.setTopbar('多维大错题笔记本', `共 ${allNotes.length} 条错题笔记 · 当前专题命中 ${filtered.length} 条`);

    // Build dynamic counts & paper/topic lists
    const paperMap = {};
    allNotes.forEach((n) => { paperMap[n.paperId] = { id: n.paperId, label: n.paperRegionTag || n.paperTitle.slice(0, 12), count: (paperMap[n.paperId]?.count || 0) + 1 }; });
    const eraCounts = countBy(allNotes, (n) => n.tags?.era);
    const regCounts = countBy(allNotes, (n) => n.tags?.region);
    const dimCounts = countBy(allNotes, (n) => n.tags?.dimension);
    const tbCounts = countBy(allNotes, (n) => n.tags?.textbook);
    const errCounts = countBy(allNotes, (n) => n.tags?.errorTypes || []);
    const mastCounts = countBy(allNotes, (n) => n.mastery || 'todo');
    const topicCounts = countBy(allNotes, (n) => n.tags?.topics || []);
    const allTopics = Object.keys(topicCounts).sort((a, b) => topicCounts[b] - topicCounts[a]);

    // Build active stacking formula chips
    const activePills = [];
    Object.entries(state.filters).forEach(([dimKey, arr]) => {
      arr.forEach((val) => {
        let label = val;
        if (dimKey === 'paperId') label = paperMap[val]?.label || val;
        if (dimKey === 'mastery') label = schema.mastery.find((m) => m.id === val)?.label || val;
        activePills.push({ dimKey, val, label });
      });
    });
    const formulaText = activePills.length ? activePills.map((p) => `[${p.label}]`).join(' ∩ ') : '全部错题笔记';

    const headerHtml = `
      <div class="card" style="margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <div>
            <h2 style="font-family:var(--font-serif);font-size:17px;">📓 多维标签叠加 · 专题错题复习中枢</h2>
            <p style="font-size:12.5px;color:var(--text-2);margin-top:2px;">
              每道真题与自测题下沉淀的 AI 笔记都会自动汇集于此，支持跨维度叠加筛选（如 <strong>明清 × 经济与社会 × 时空错位</strong>）进行精准二轮专题突破！
            </p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <span class="tag" style="background:var(--accent-soft);color:var(--accent);">🔴 待攻克 ${todoCnt}</span>
            <span class="tag" style="background:var(--amber-soft);color:var(--amber);">🟡 复盘中 ${revCnt}</span>
            <span class="tag" style="background:var(--emerald-soft);color:var(--emerald);">🟢 已掌握 ${masCnt}</span>
          </div>
        </div>

        <!-- 7-Dimension Tag Stacking Matrix -->
        <div class="nb-filter-matrix">
          ${Object.keys(paperMap).length ? `
            <div class="filter-row">
              <span class="filter-label">🗂️ 套卷来源</span>
              <div class="chip-bar">
                ${Object.values(paperMap).map((p) => `
                  <button class="chip ${state.filters.paperId.includes(p.id) ? 'active' : ''}" data-nbf="paperId" data-val="${esc(p.id)}">${esc(p.label)} (${p.count})</button>
                `).join('')}
              </div>
            </div>
          ` : ''}

          <div class="filter-row">
            <span class="filter-label">⏳ 历史分期</span>
            <div class="chip-bar">
              ${schema.eras.map((v) => `
                <button class="chip ${state.filters.era.includes(v) ? 'active' : ''}" data-nbf="era" data-val="${esc(v)}" style="${!eraCounts[v] && !state.filters.era.includes(v) ? 'opacity:0.48;' : ''}">${esc(v)}${eraCounts[v] ? ` (${eraCounts[v]})` : ''}</button>
              `).join('')}
            </div>
          </div>

          <div class="filter-row">
            <span class="filter-label">🌍 空间区域</span>
            <div class="chip-bar">
              ${schema.regions.map((v) => `
                <button class="chip ${state.filters.region.includes(v) ? 'active' : ''}" data-nbf="region" data-val="${esc(v)}" style="${!regCounts[v] && !state.filters.region.includes(v) ? 'opacity:0.48;' : ''}">${esc(v)}${regCounts[v] ? ` (${regCounts[v]})` : ''}</button>
              `).join('')}
            </div>
          </div>

          <div class="filter-row">
            <span class="filter-label">⚖️ 维度与册次</span>
            <div class="chip-bar">
              ${schema.dimensions.map((v) => `
                <button class="chip ${state.filters.dimension.includes(v) ? 'active' : ''}" data-nbf="dimension" data-val="${esc(v)}">${esc(v)}${dimCounts[v] ? ` (${dimCounts[v]})` : ''}</button>
              `).join('')}
              <span style="width:1px;height:16px;background:var(--border-strong);margin:0 3px;"></span>
              ${schema.textbooks.map((v) => `
                <button class="chip ${state.filters.textbook.includes(v) ? 'active' : ''}" data-nbf="textbook" data-val="${esc(v)}">${esc(v)}${tbCounts[v] ? ` (${tbCounts[v]})` : ''}</button>
              `).join('')}
            </div>
          </div>

          <div class="filter-row">
            <span class="filter-label">🩺 错因诊断</span>
            <div class="chip-bar">
              ${schema.errorTypes.map((v) => `
                <button class="chip tier-core ${state.filters.errorType.includes(v) ? 'active' : ''}" data-nbf="errorType" data-val="${esc(v)}">${esc(v)}${errCounts[v] ? ` (${errCounts[v]})` : ''}</button>
              `).join('')}
            </div>
          </div>

          <div class="filter-row">
            <span class="filter-label">🚦 状态与专题</span>
            <div class="chip-bar">
              ${schema.mastery.map((m) => `
                <button class="chip ${state.filters.mastery.includes(m.id) ? 'active' : ''}" data-nbf="mastery" data-val="${m.id}">${m.label}${mastCounts[m.id] ? ` (${mastCounts[m.id]})` : ''}</button>
              `).join('')}
              ${allTopics.length ? '<span style="width:1px;height:16px;background:var(--border-strong);margin:0 3px;"></span>' : ''}
              ${allTopics.slice(0, 14).map((tp) => `
                <button class="chip tier-darkhorse ${state.filters.topic.includes(tp) ? 'active' : ''}" data-nbf="topic" data-val="${esc(tp)}">${esc(tp)} (${topicCounts[tp]})</button>
              `).join('')}
            </div>
          </div>
        </div>

        <!-- Active Stacking Formula & Action Toolbar -->
        <div class="nb-formula-bar">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex:1;">
            <strong style="font-size:12px;color:var(--violet);">🎯 叠加公式：</strong>
            ${activePills.length ? activePills.map((p) => `
              <button class="tag" style="background:var(--violet);color:#fff;border:none;cursor:pointer;" data-rm-pill="${p.dimKey}" data-rm-val="${esc(p.val)}">${esc(p.label)} ✕</button>
            `).join('<span style="color:var(--text-muted);font-weight:700;">∩</span>') : '<span style="font-size:12px;color:var(--text-muted);">未叠加过滤（展示全部错题，点击上方任意多个维度标签即可交叉叠加！）</span>'}
            <strong style="font-size:12px;color:var(--accent);margin-left:4px;">→ 命中 ${filtered.length} 题</strong>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <input id="nb-search-in" type="search" value="${esc(state.query)}" placeholder="搜索笔记关键词…" style="padding:5px 10px;border:1px solid var(--border-strong);border-radius:999px;background:var(--bg-subtle);color:var(--text);font-size:12px;width:160px;" />
            ${hasAnyFilter() ? `<button class="btn btn-sm" id="nb-clear-filters">🔄 清空叠加</button>` : ''}
            ${filtered.length ? `<button class="btn btn-sm btn-primary" id="nb-start-redrill">${state.redrillActive ? '📋 返回笔记列表' : `⚡ 重刷当前 ${filtered.length} 道专题题`}</button>` : ''}
            ${filtered.length ? `<button class="btn btn-sm btn-nlm-quick" id="nb-export-md">📤 导出本专题给 NotebookLM</button>` : ''}
          </div>
        </div>
      </div>
    `;

    let contentHtml = '';
    if (!allNotes.length) {
      contentHtml = `
        <div class="card" style="text-align:center;padding:44px 20px;color:var(--text-muted);">
          <div style="font-size:32px;margin-bottom:8px;">📓</div>
          <strong style="font-size:15px;color:var(--text);">你的多维大错题笔记本还是空的</strong>
          <p style="margin-top:6px;font-size:13px;">去「📝 真题套卷与时空自测」刷几道真题选择题或时空自测题，答错或点击「📌 沉淀笔记」后，就会自动带着丰富标签同步到这里！</p>
          <button class="btn btn-primary" id="nb-go-quiz" style="margin-top:14px;">📝 立即前往真题套卷库</button>
        </div>
      `;
    } else if (!filtered.length) {
      contentHtml = `
        <div class="card" style="text-align:center;padding:38px 20px;color:var(--text-muted);">
          <strong>当前多维叠加条件（${esc(formulaText)}）下暂无命中错题</strong>
          <p style="margin-top:6px;">可点击某个叠加标签上的 ✕ 放宽维度条件。</p>
        </div>
      `;
    } else if (state.redrillActive) {
      contentHtml = renderThematicRedrill(filtered, schema, DB);
    } else {
      contentHtml = renderNoteCards(filtered, schema, DB);
    }

    container.innerHTML = headerHtml + contentHtml;
    bindEvents(container, app, DB, filtered, formulaText);
  }

  function renderThematicRedrill(filtered, schema, DB) {
    if (state.redrillIdx >= filtered.length) state.redrillIdx = 0;
    const item = filtered[state.redrillIdx];
    const answered = state.redrillChoice !== null;
    const isRight = answered && state.redrillChoice === item.answer;

    return `
      <div class="quiz-box" style="max-width:880px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px;">
          <span class="tag" style="background:var(--violet-soft);color:var(--violet);">⚡ 专题定向重刷 · 第 ${state.redrillIdx + 1} / ${filtered.length} 题</span>
          <span style="font-size:12px;color:var(--text-muted);">来源：${esc(item.paperTitle)}${item.questionNo ? ` 第${item.questionNo}题` : ''}（曾误选：${esc(item.userChoice || '—')}）</span>
        </div>
        <div style="font-size:15px;font-weight:700;line-height:1.65;white-space:pre-wrap;">${esc(item.stem)}</div>
        <div class="quiz-options">
          ${['A', 'B', 'C', 'D'].filter((k) => item.options && item.options[k]).map((k) => {
            let cls = 'quiz-opt';
            if (answered) {
              if (k === item.answer) cls += ' correct';
              else if (k === state.redrillChoice && !isRight) cls += ' wrong';
            }
            return `<button class="${cls}" data-rd-pick="${k}" ${answered ? 'disabled' : ''}><strong>${k}.</strong> ${esc(item.options[k])}</button>`;
          }).join('')}
        </div>
        ${answered ? `
          <div class="card" style="background:var(--bg-subtle);margin-top:10px;">
            <div style="font-weight:700;color:${isRight ? 'var(--emerald)' : 'var(--accent)'};margin-bottom:6px;">
              ${isRight ? '✅ 重刷做对了！建议更新为「🟢 已掌握」' : `❌ 依然易错（正解 ${item.answer}），请再细读下方沉淀笔记`}
            </div>
            <div style="font-size:12.5px;color:var(--text-2);line-height:1.6;margin-bottom:8px;"><strong>📖 解析：</strong>${esc(item.analysis)}</div>
            ${item.noteBody ? `<div class="ax-note-preview" style="cursor:default;"><div class="ax-note-preview-head"><strong>📝 我之前沉淀的错题笔记</strong></div><div class="ax-note-preview-body">${esc(item.noteBody)}</div></div>` : ''}
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
              ${isRight ? `<button class="btn btn-sm" style="border-color:var(--emerald);color:var(--emerald);" data-rd-master="${esc(item.id)}">🟢 标记为已掌握并下一题</button>` : ''}
              <button class="btn btn-sm btn-primary" id="rd-next">下一题 →</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderNoteCards(filtered, schema, DB) {
    return `
      <div class="ex-q-list">
        ${filtered.map((n) => {
          const t = n.tags || {};
          const mObj = schema.mastery.find((m) => m.id === (n.mastery || 'todo')) || schema.mastery[0];
          const isEdit = state.editingId === n.id;

          return `
            <article class="card ex-q-card">
              <div class="ex-q-head">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <span class="tag" style="background:var(--accent-soft);color:var(--accent);">${esc(n.paperTitle)}${n.questionNo ? ` · 第${n.questionNo}题` : ''}</span>
                  <span class="tag" style="background:var(--navy-soft);color:var(--navy);">${esc(t.era || '未分期')}</span>
                  <span class="tag" style="background:var(--bg-subtle);color:var(--text-2);border:1px solid var(--border);">${esc(t.region || '全球')}</span>
                  <span class="tag" style="background:var(--emerald-soft);color:var(--emerald);">${esc(t.dimension || '')}</span>
                  <span class="tag" style="background:var(--amber-soft);color:var(--amber);">${esc(t.textbook || '')}</span>
                  ${(t.errorTypes || []).map((et) => `<span class="tag" style="background:var(--accent-soft);color:var(--accent);">🩺 ${esc(et)}</span>`).join('')}
                  ${(t.topics || []).map((tp) => `<span class="tag" style="background:var(--violet-soft);color:var(--violet);">${esc(tp)}</span>`).join('')}
                </div>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  ${(() => {
                    const sb = DB.getSrsBadgeInfo(n);
                    const bg = sb.kind === 'killed' ? 'var(--emerald-soft)' : sb.kind === 'due' ? 'var(--accent-soft)' : 'var(--amber-soft)';
                    const fg = sb.kind === 'killed' ? 'var(--emerald)' : sb.kind === 'due' ? 'var(--accent)' : 'var(--amber)';
                    return `<span class="tag" style="background:${bg};color:${fg};">${esc(sb.label)}</span>`;
                  })()}
                  ${n.srs?.status === 'killed'
                    ? `<button class="btn btn-sm" data-nb-revive="${esc(n.id)}" title="重新加入艾宾浩斯遗忘曲线复刷">♻️ 复活重刷</button>`
                    : `<button class="btn btn-sm" data-nb-kill="${esc(n.id)}" style="border-color:var(--emerald);color:var(--emerald);" title="完全懂了，直接从遗忘曲线永久卡掉毕业">🗡️ 彻底卡掉</button>`}
                  <select class="btn btn-sm" data-quick-mastery="${esc(n.id)}" style="padding:3px 7px;font-weight:600;">
                    ${schema.mastery.map((m) => `<option value="${m.id}" ${m.id === (n.mastery || 'todo') ? 'selected' : ''}>${m.label}</option>`).join('')}
                  </select>
                </div>
              </div>

              <div class="ex-q-stem" style="font-size:13.5px;">${esc(n.stem)}</div>

              <div style="font-size:12px;color:var(--text-2);background:var(--bg-subtle);border:1px solid var(--border);border-radius:8px;padding:7px 10px;margin:8px 0;">
                <div><strong>✅ 正解：${esc(n.answer)}</strong> ${n.options?.[n.answer] ? `(${esc(n.options[n.answer])})` : ''} ${n.userChoice && n.userChoice !== n.answer ? ` ｜ <strong style="color:var(--accent);">❌ 曾错选：${esc(n.userChoice)}</strong> ${n.options?.[n.userChoice] ? `(${esc(n.options[n.userChoice])})` : ''}` : ''}</div>
                <div style="margin-top:4px;"><strong>📖 解析：</strong>${esc(n.analysis)}</div>
              </div>

              ${!isEdit ? `
                <div class="ax-note-preview" data-nb-edit="${esc(n.id)}">
                  <div class="ax-note-preview-head">
                    <strong>📝 沉淀错题笔记（与原套卷双向同步 · 更新于 ${esc(n.updatedAt || '')}）</strong>
                    <span>✏️ 编辑笔记与标签</span>
                  </div>
                  <div class="ax-note-preview-body">${esc(n.noteBody || '（尚未填写个人笔记，点击此处或回原题向 AI 追问并一键沉淀！）')}</div>
                </div>
              ` : `
                <div class="ex-note-editor">
                  <textarea class="ax-note-textarea" rows="4" data-nbe-body="${esc(n.id)}">${esc(n.noteBody || '')}</textarea>
                  <div class="ex-tag-grid">
                    <label>分期<select data-nbe-era="${esc(n.id)}">${schema.eras.map((v) => `<option ${v === t.era ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
                    <label>区域<select data-nbe-reg="${esc(n.id)}">${schema.regions.map((v) => `<option ${v === t.region ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
                    <label>维度<select data-nbe-dim="${esc(n.id)}">${schema.dimensions.map((v) => `<option ${v === t.dimension ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
                    <label>教材<select data-nbe-tb="${esc(n.id)}">${schema.textbooks.map((v) => `<option ${v === t.textbook ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
                    <label class="full" style="grid-column:span 2;">自定义专题标签（空格分隔）<input data-nbe-topics="${esc(n.id)}" value="${esc((t.topics || []).join(' '))}" /></label>
                  </div>
                  <div class="chip-bar" style="margin-top:6px;">
                    ${schema.errorTypes.map((et) => {
                      const on = (t.errorTypes || []).includes(et);
                      return `<label class="ex-err-chk ${on ? 'on' : ''}"><input type="checkbox" data-nbe-err="${esc(n.id)}" value="${esc(et)}" ${on ? 'checked' : ''} /> ${esc(et)}</label>`;
                    }).join('')}
                  </div>
                  <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:8px;">
                    <button class="btn btn-sm" data-nb-cancel-edit="1">取消</button>
                    <button class="btn btn-sm btn-primary" data-nb-save-edit="${esc(n.id)}">💾 保存并反向同步原卷</button>
                  </div>
                </div>
              `}

              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:9px;padding-top:8px;border-top:1px dashed var(--border);">
                <div style="display:flex;gap:5px;flex-wrap:wrap;">
                  ${n.sourceType === 'exam_paper' ? `<button class="ax-mini-btn" data-jump-paper="${esc(n.paperId)}" data-jump-qid="${esc(n.id)}">↗ 回到原套卷本题（可继续向 AI 追问）</button>` : ''}
                  ${DB.getLinkedEventsForQuestion(n).slice(0, 2).map((ev) => `<button class="ax-mini-btn" data-open-ev="${esc(ev.id)}">🧭 ${esc(ev.dateLabel)} ${esc(ev.title.slice(0, 10))}</button>`).join('')}
                </div>
                <div style="display:flex;gap:5px;">
                  <button class="ax-mini-btn" data-nb-edit="${esc(n.id)}">✏️ 编辑</button>
                  <button class="ax-mini-btn" data-nb-del="${esc(n.id)}" style="color:var(--accent);">🗑️ 移除</button>
                </div>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  }

  function bindEvents(container, app, DB, filtered, formulaText) {
    container.querySelectorAll('[data-nbf]').forEach((b) => {
      b.onclick = () => {
        const dim = b.dataset.nbf;
        const val = b.dataset.val;
        const arr = state.filters[dim];
        state.filters[dim] = arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val];
        state.redrillIdx = 0;
        state.redrillChoice = null;
        app.rerender();
      };
    });

    container.querySelectorAll('[data-rm-pill]').forEach((b) => {
      b.onclick = () => {
        const dim = b.dataset.rmPill;
        const val = b.dataset.rmVal;
        state.filters[dim] = state.filters[dim].filter((x) => x !== val);
        app.rerender();
      };
    });

    const searchIn = container.querySelector('#nb-search-in');
    if (searchIn) searchIn.oninput = () => { state.query = searchIn.value; app.rerender(); };

    const clr = container.querySelector('#nb-clear-filters');
    if (clr) clr.onclick = () => {
      Object.keys(state.filters).forEach((k) => { state.filters[k] = []; });
      state.query = '';
      app.rerender();
    };

    const goQz = container.querySelector('#nb-go-quiz');
    if (goQz) goQz.onclick = () => app.switchView('quiz');

    const redrillBtn = container.querySelector('#nb-start-redrill');
    if (redrillBtn) redrillBtn.onclick = () => { state.redrillActive = !state.redrillActive; state.redrillIdx = 0; state.redrillChoice = null; app.rerender(); };

    const expBtn = container.querySelector('#nb-export-md');
    if (expBtn) expBtn.onclick = async () => {
      const md = buildThematicMarkdown(filtered, formulaText);
      app.copyText(md, '📤 已复制当前专题错题笔记 Markdown（可直接粘进 NotebookLM 深度复盘）！');
      app.downloadTextFile('史纬ChronoAtlas_多维专题错题复盘册.md', md);
      await DB.syncToLocalServer('/api/export-nlm-source', { filename: '专题错题本_多维叠加导出.md', content: md });
    };

    // Quick mastery change
    container.querySelectorAll('[data-quick-mastery]').forEach((sel) => {
      sel.onchange = () => {
        DB.updateErrorNoteDirect(sel.dataset.quickMastery, { mastery: sel.value });
        app.toast('✅ 掌握度已更新并反向同步至原套卷！');
        app.rerender();
      };
    });

    // Inline editing inside Global Error Notebook (syncs back to source paper!)
    container.querySelectorAll('[data-nb-edit]').forEach((b) => {
      b.onclick = () => { state.editingId = b.dataset.nbEdit; app.rerender(); };
    });
    container.querySelectorAll('[data-nb-cancel-edit]').forEach((b) => {
      b.onclick = () => { state.editingId = null; app.rerender(); };
    });
    container.querySelectorAll('[data-nb-save-edit]').forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.nbSaveEdit;
        const body = container.querySelector(`[data-nbe-body="${id}"]`)?.value.trim() || '';
        const era = container.querySelector(`[data-nbe-era="${id}"]`)?.value;
        const region = container.querySelector(`[data-nbe-reg="${id}"]`)?.value;
        const dimension = container.querySelector(`[data-nbe-dim="${id}"]`)?.value;
        const textbook = container.querySelector(`[data-nbe-tb="${id}"]`)?.value;
        const topicsRaw = container.querySelector(`[data-nbe-topics="${id}"]`)?.value || '';
        const topics = topicsRaw.split(/[\s,，;；]+/).filter(Boolean).map((t) => (t.startsWith('#') ? t : `#${t}`));
        const errorTypes = [...container.querySelectorAll(`[data-nbe-err="${id}"]:checked`)].map((c) => c.value);
        DB.updateErrorNoteDirect(id, {
          noteBody: body,
          tags: { era, region, dimension, textbook, errorTypes, topics }
        });
        state.editingId = null;
        app.toast('💾 修改已保存并同步回原套卷本题下方！');
        app.rerender();
      };
    });

    container.querySelectorAll('[data-nb-del]').forEach((b) => {
      b.onclick = () => {
        DB.deleteErrorNote(b.dataset.nbDel);
        app.toast('🗑️ 已从大错题本移除该记录');
        app.rerender();
      };
    });

    container.querySelectorAll('[data-nb-kill]').forEach((b) => {
      b.onclick = () => {
        const res = DB.killErrorNote(b.dataset.nbKill);
        if (res?.message) app.toast(res.message);
        app.rerender();
      };
    });
    container.querySelectorAll('[data-nb-revive]').forEach((b) => {
      b.onclick = () => {
        const res = DB.reviveErrorNote(b.dataset.nbRevive);
        if (res?.message) app.toast(res.message);
        app.rerender();
      };
    });

    container.querySelectorAll('[data-jump-paper]').forEach((b) => {
      b.onclick = () => {
        if (window.HistoryQuizView && window.HistoryQuizView.jumpToPaperQuestion) {
          window.HistoryQuizView.jumpToPaperQuestion(b.dataset.jumpPaper, b.dataset.jumpQid);
        }
        app.switchView('quiz');
      };
    });

    container.querySelectorAll('[data-open-ev]').forEach((b) => {
      b.onclick = () => app.openEventDrawer(b.dataset.openEv);
    });

    // Redrill handlers
    container.querySelectorAll('[data-rd-pick]').forEach((b) => {
      b.onclick = () => { state.redrillChoice = b.dataset.rdPick; app.rerender(); };
    });
    container.querySelectorAll('[data-rd-master]').forEach((b) => {
      b.onclick = () => {
        DB.updateErrorNoteDirect(b.dataset.rdMaster, { mastery: 'mastered' });
        state.redrillChoice = null;
        state.redrillIdx = (state.redrillIdx + 1) % Math.max(1, filtered.length);
        app.toast('🟢 已标记为已掌握！');
        app.rerender();
      };
    });
    const rdNext = container.querySelector('#rd-next');
    if (rdNext) rdNext.onclick = () => { state.redrillChoice = null; state.redrillIdx = (state.redrillIdx + 1) % filtered.length; app.rerender(); };
  }

  window.HistoryErrorNotebookView = { render };
})();
