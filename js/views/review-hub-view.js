/* 视图：🧠 智能复刷与 AI 生态（艾宾浩斯遗忘曲线定时重刷 × 一键斩题毕业 × AI 认知诊断 × 靶向变式出题 × 专属复习讲义） */
(function () {
  const state = {
    tab: 'srs', // 'srs' | 'diagnosis' | 'targeted' | 'guides'
    srsScope: 'due', // 'due' | 'all_active' | 'killed'
    shuffleOpts: true,
    activeSrsId: null,
    srsOptOrder: {}, // qid -> [{ displayKey, origKey, text }]
    srsPickedKey: null, // origKey selected in current review card
    // Async generation flags
    runningDiag: false,
    diagError: '',
    runningTargeted: false,
    targetedError: '',
    targetedForm: { focusEra: 'auto', focusErrorType: 'auto', count: '3', difficulty: '新高考标准', extraNote: '' },
    runningGuide: false,
    guideError: '',
    guideForm: { style: 'logic_playbook', focusEra: 'auto', focusErrorType: 'auto' },
    activeGuideId: null
  };

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  /* 安全 Markdown 渲染器（支持标题、粗体、列表、引用、复选框与 Markdown 表格） */
  function renderMarkdownRich(md) {
    const lines = String(md || '').split('\n');
    const out = [];
    let inUl = false;
    let tableRows = [];

    const fmt = (raw) => esc(raw)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');

    const flushUl = () => { if (inUl) { out.push('</ul>'); inUl = false; } };
    const flushTable = () => {
      if (!tableRows.length) return;
      const cleanCells = (row) => row.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
      const head = cleanCells(tableRows[0]);
      const bodyStart = tableRows.length > 1 && /^[\s|:-]+$/.test(tableRows[1]) ? 2 : 1;
      out.push('<div style="overflow-x:auto;margin:8px 0;"><table class="eco-md-table"><thead><tr>' +
        head.map((h) => `<th>${fmt(h)}</th>`).join('') + '</tr></thead><tbody>');
      for (let i = bodyStart; i < tableRows.length; i++) {
        const cols = cleanCells(tableRows[i]);
        out.push('<tr>' + cols.map((c) => `<td>${fmt(c)}</td>`).join('') + '</tr>');
      }
      out.push('</tbody></table></div>');
      tableRows = [];
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (line.startsWith('|') && line.endsWith('|')) {
        flushUl();
        tableRows.push(line);
        continue;
      }
      flushTable();
      if (!line) { flushUl(); continue; }
      if (/^#{1,4}\s+/.test(line)) {
        flushUl();
        const lvl = line.match(/^(#+)/)[1].length;
        const txt = line.replace(/^#{1,4}\s+/, '');
        const tag = lvl <= 2 ? 'h3' : 'h4';
        out.push(`<${tag} class="eco-md-h">${fmt(txt)}</${tag}>`);
      } else if (/^[-*]\s+\[\s?\]\s+/.test(line)) {
        if (!inUl) { out.push('<ul class="eco-md-ul">'); inUl = true; }
        out.push(`<li>☐ ${fmt(line.replace(/^[-*]\s+\[\s?\]\s+/, ''))}</li>`);
      } else if (/^[-*•]\s+/.test(line)) {
        if (!inUl) { out.push('<ul class="eco-md-ul">'); inUl = true; }
        out.push(`<li>${fmt(line.replace(/^[-*•]\s+/, ''))}</li>`);
      } else if (/^\d+\.\s+/.test(line)) {
        flushUl();
        out.push(`<p class="eco-md-p">${fmt(line)}</p>`);
      } else if (line.startsWith('>')) {
        flushUl();
        out.push(`<blockquote class="eco-md-quote">${fmt(line.replace(/^>\s*/, ''))}</blockquote>`);
      } else {
        flushUl();
        out.push(`<p class="eco-md-p">${fmt(line)}</p>`);
      }
    }
    flushUl();
    flushTable();
    return out.join('');
  }

  function getShuffledOptions(note) {
    const opts = note.options || {};
    const origKeys = ['A', 'B', 'C', 'D'].filter((k) => opts[k]);
    if (!state.shuffleOpts) {
      return origKeys.map((k) => ({ displayKey: k, origKey: k, text: opts[k] }));
    }
    if (!state.srsOptOrder[note.id] || state.srsOptOrder[note.id].length !== origKeys.length) {
      const shuffled = [...origKeys];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      const disp = ['A', 'B', 'C', 'D'];
      state.srsOptOrder[note.id] = shuffled.map((ok, idx) => ({
        displayKey: disp[idx],
        origKey: ok,
        text: opts[ok]
      }));
    }
    return state.srsOptOrder[note.id];
  }

  /* ==================== TAB 1: 艾宾浩斯遗忘曲线定时复刷 ==================== */
  function renderSrsTab(DB, profile) {
    const srs = profile.srs;
    const allActive = [...srs.dueList, ...srs.upcomingList];

    // 统计艾宾浩斯 6 阶 + 毕业分布
    const stageCounts = [0, 0, 0, 0, 0, 0, 0];
    DB.getAllErrorNotes().forEach((n) => {
      const s = DB.ensureSrs(n);
      const idx = s.status === 'killed' ? 6 : Math.min(5, Math.max(0, s.stage || 0));
      stageCounts[idx] += 1;
    });

    const curveBarHtml = `
      <div class="card" style="margin-bottom:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <div>
            <strong style="font-size:14px;color:var(--navy);">📈 艾宾浩斯遗忘曲线 6 阶通关轨道</strong>
            <span style="font-size:12px;color:var(--text-muted);margin-left:8px;">滚轮答对自动拉长间隔；任意一轮完全吃透均可一键「🗡️ 彻底卡掉毕业」</span>
          </div>
          <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;color:var(--text-2);cursor:pointer;">
            <input type="checkbox" id="srs-shuffle-chk" ${state.shuffleOpts ? 'checked' : ''} />
            🔀 复刷时打乱 A/B/C/D 选项顺序（防死背字母）
          </label>
        </div>
        <div class="eco-stage-track">
          ${DB.SRS_STAGE_LABELS.map((lbl, idx) => `
            <div class="eco-stage-node ${idx === 6 ? 'is-grad' : ''} ${stageCounts[idx] > 0 ? 'has-items' : ''}">
              <div class="eco-stage-num">${stageCounts[idx]}</div>
              <div class="eco-stage-lbl">${esc(lbl)}</div>
            </div>
          `).join('')}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px;padding-top:10px;border-top:1px solid var(--border);">
          <div class="seg-control">
            <button class="seg-btn ${state.srsScope === 'due' ? 'active' : ''}" data-srs-scope="due">🔥 今日到期复刷 (${srs.due})</button>
            <button class="seg-btn ${state.srsScope === 'all_active' ? 'active' : ''}" data-srs-scope="all_active">⚡ 全部在轨错题 / 提前抢刷 (${srs.active})</button>
            <button class="seg-btn ${state.srsScope === 'killed' ? 'active' : ''}" data-srs-scope="killed">🏆 已彻底卡掉毕业库 (${srs.killed})</button>
          </div>
          <span class="tag" style="background:var(--emerald-soft);color:var(--emerald);">错题斩杀毕业率：${srs.graduationRate}%</span>
        </div>
      </div>
    `;

    // 视图 C：已斩杀毕业库
    if (state.srsScope === 'killed') {
      if (!srs.killedList.length) {
        return curveBarHtml + `
          <div class="card" style="text-align:center;padding:36px 20px;color:var(--text-muted);">
            <div style="font-size:28px;margin-bottom:6px;">🗡️</div>
            <strong>毕业库暂时为空</strong>
            <p style="font-size:12.5px;margin-top:6px;">在艾宾浩斯复刷或大错题本中，对完全吃透的错题点击「🗡️ 完全懂了，永久卡掉」，就会收录到这里彻底清零！</p>
          </div>
        `;
      }
      return curveBarHtml + `
        <div class="ex-q-list">
          ${srs.killedList.map((n) => `
            <article class="card" style="border-left:4px solid var(--emerald);">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
                  <span class="tag" style="background:var(--emerald-soft);color:var(--emerald);">🏆 已彻底卡掉毕业</span>
                  <span class="tag" style="background:var(--bg-subtle);color:var(--text-2);">${esc(n.paperTitle)}</span>
                  <span class="tag" style="background:var(--navy-soft);color:var(--navy);">${esc(n.tags?.era || '')}</span>
                  ${(n.tags?.errorTypes || []).map((et) => `<span class="tag" style="background:var(--accent-soft);color:var(--accent);">${esc(et)}</span>`).join('')}
                </div>
                <div style="display:flex;gap:6px;">
                  <button class="btn btn-sm" data-srs-revive="${esc(n.id)}">♻️ 复活重刷</button>
                  <button class="btn btn-sm" data-srs-jump-paper="${esc(n.paperId)}" data-srs-jump-qid="${esc(n.id)}">↗ 回原卷</button>
                </div>
              </div>
              <div style="font-size:13.5px;font-weight:600;line-height:1.6;">${esc(n.stem)}</div>
              <div style="font-size:12px;color:var(--text-muted);margin-top:6px;">正解：<strong>${esc(n.answer)}</strong> · 累计复刷过关 ${n.srs?.passCount || 0} 次 · 历史复发 ${n.srs?.lapseCount || 0} 次</div>
            </article>
          `).join('')}
        </div>
      `;
    }

    const queue = state.srsScope === 'due' ? srs.dueList : allActive;

    // 队列清空态 → 自然引导进入「AI 认知诊断 & 靶向出题」闭环！
    if (!queue.length) {
      const hasUpcoming = state.srsScope === 'due' && srs.upcoming > 0;
      const allCleared = srs.total > 0 && srs.active === 0;
      return curveBarHtml + `
        <div class="card eco-clear-banner">
          <div style="font-size:34px;margin-bottom:6px;">${allCleared ? '🏆' : (srs.total === 0 ? '🌱' : '🎉')}</div>
          <h2 style="font-family:var(--font-serif);font-size:19px;margin-bottom:6px;">
            ${allCleared
              ? `恭喜！你的 ${srs.killed} 道历史错题已全部滚轮清零、彻底斩杀毕业！`
              : (hasUpcoming
                ? `今日艾宾浩斯到期任务已全部清空！（还有 ${srs.upcoming} 题已排期在未来几天复刷）`
                : '当前还没有待复刷错题')}
          </h2>
          <p style="font-size:13px;color:var(--text-2);max-width:660px;margin:0 auto 14px;line-height:1.65;">
            ${allCleared
              ? '错题刷完了并不是终点——现在正是启动「AI 生态进化闭环」的最佳时机！让 DeepSeek / Gemini 复盘你的历史错题与全部提问记录，挖掘隐藏逻辑盲区并直接为你命制全新高阶靶向变式真题！'
              : (hasUpcoming
                ? '你可以休息等待遗忘曲线下次提醒，也可以点击下方提前抢刷，或直接让 AI 诊断你的薄弱点生成全新变式卷与复习讲义。'
                : '先去「📝 真题套卷与自测」刷一套真题（做错自动入曲线），或直接去「🎯 AI 靶向出题」让 AI 按你的薄弱分期出题开练！')}
          </p>
          <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
            ${hasUpcoming ? `<button class="btn btn-sm" data-srs-scope="all_active">⚡ 提前抢刷未到期错题 (${srs.upcoming})</button>` : ''}
            <button class="btn btn-violet" data-go-eco-tab="diagnosis">🧬 启动 AI 认知诊断（查薄弱与逻辑错误）</button>
            <button class="btn btn-primary" data-go-eco-tab="targeted">🎯 让 AI 基于薄弱点出全新靶向题</button>
            <button class="btn" data-go-eco-tab="guides">📚 生成专属复习讲义</button>
            ${srs.total === 0 ? `<button class="btn" id="srs-go-papers">📝 先去做真题套卷</button>` : ''}
          </div>
        </div>
      `;
    }

    // 选定当前复刷卡片
    let cur = queue.find((n) => n.id === state.activeSrsId);
    if (!cur) {
      cur = queue[0];
      state.activeSrsId = cur.id;
      state.srsPickedKey = null;
    }
    const curIdx = queue.findIndex((n) => n.id === cur.id);
    const srsObj = DB.ensureSrs(cur);
    const badge = DB.getSrsBadgeInfo(cur);
    const dispOpts = getShuffledOptions(cur);
    const answered = state.srsPickedKey !== null;
    const isCorrect = answered && state.srsPickedKey === cur.answer;
    const nextStage = (srsObj.stage || 0) + 1;
    const nextIntervalLabel = nextStage >= DB.SRS_INTERVALS_DAYS.length
      ? '🏆 自动彻底毕业卡掉！'
      : `推进至第 ${nextStage} 阶（+${DB.SRS_INTERVALS_DAYS[nextStage]} 天后复刷）`;

    return curveBarHtml + `
      <div class="eco-srs-layout">
        <!-- 主复刷区 -->
        <div class="card eco-srs-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;padding-bottom:9px;border-bottom:1px solid var(--border);">
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
              <span class="ex-q-no">队列 ${curIdx + 1} / ${queue.length}</span>
              <span class="tag" style="background:${badge.kind === 'due' ? 'var(--accent-soft)' : 'var(--amber-soft)'};color:${badge.kind === 'due' ? 'var(--accent)' : 'var(--amber)'};">${esc(badge.label)}</span>
              ${srsObj.lapseCount ? `<span class="tag" style="background:var(--accent-soft);color:var(--accent);">⚠️ 曾遗忘复发 ${srsObj.lapseCount} 次</span>` : ''}
              <span class="tag" style="background:var(--navy-soft);color:var(--navy);">${esc(cur.tags?.era || '')}</span>
              <span class="tag" style="background:var(--amber-soft);color:var(--amber);">${esc(cur.tags?.textbook || '')}</span>
              ${(cur.tags?.errorTypes || []).map((et) => `<span class="tag" style="background:var(--violet-soft);color:var(--violet);">🩺 ${esc(et)}</span>`).join('')}
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-sm" data-srs-kill-direct="${esc(cur.id)}" title="确认这道题已彻底掌握，立刻永久移出复刷队列">🗡️ 完全懂了，直接卡掉</button>
              <button class="btn btn-sm" data-srs-jump-paper="${esc(cur.paperId)}" data-srs-jump-qid="${esc(cur.id)}">🤖 去原卷问 AI</button>
            </div>
          </div>

          <div style="font-size:12px;color:var(--text-muted);margin-bottom:6px;">
            来源：${esc(cur.paperTitle)}${cur.questionNo ? ` · 第 ${cur.questionNo} 题` : ''}${state.shuffleOpts ? ' · 🔀 选项已洗牌防背字母' : ''}
          </div>
          <div class="ex-q-stem" style="font-size:15px;">${esc(cur.stem)}</div>

          <div class="ex-q-opts" style="margin-top:10px;">
            ${dispOpts.map((opt) => {
              let cls = 'quiz-opt ex-opt';
              if (answered) {
                if (opt.origKey === cur.answer) cls += ' correct';
                else if (opt.origKey === state.srsPickedKey) cls += ' wrong';
              }
              return `<button class="${cls}" data-srs-pick="${esc(opt.origKey)}" ${answered ? 'disabled' : ''}><strong>${opt.displayKey}.</strong> ${esc(opt.text)}</button>`;
            }).join('')}
          </div>

          ${answered ? `
            <div class="ex-q-explain" style="margin-top:12px;">
              <div style="font-weight:700;font-size:14px;color:${isCorrect ? 'var(--emerald)' : 'var(--accent)'};margin-bottom:5px;">
                ${isCorrect ? '✅ 复刷做对了！请根据你刚才的真实把握度，决定它在遗忘曲线的下一步：' : '❌ 复刷再次踩坑（触发遗忘复发预警）！请复盘下方解析与曾沉淀的错题笔记：'}
              </div>
              <p style="font-size:12.8px;color:var(--text-2);line-height:1.65;"><strong>课本标准总析：</strong>${esc(cur.analysis)}</p>
              ${cur.distractors && Object.keys(cur.distractors).length ? `
                <div class="ex-distractor-list">
                  ${dispOpts.map((opt) => cur.distractors[opt.origKey] ? `
                    <div class="${opt.origKey === cur.answer ? 'is-ans' : (opt.origKey === state.srsPickedKey ? 'is-user-wrong' : '')}">
                      <strong>${opt.displayKey} 项：</strong>${esc(cur.distractors[opt.origKey])}
                    </div>
                  ` : '').join('')}
                </div>
              ` : ''}
              ${cur.noteBody ? `
                <div class="ax-note-preview" style="margin-top:8px;cursor:default;">
                  <div class="ax-note-preview-head"><strong>📝 你之前沉淀的本题错题笔记</strong></div>
                  <div class="ax-note-preview-body">${esc(cur.noteBody)}</div>
                </div>
              ` : ''}

              <!-- 艾宾浩斯反馈打分按钮组 -->
              <div class="eco-srs-actions">
                ${isCorrect ? `
                  <button class="btn btn-sm" data-srs-rate="fuzzy" data-srs-qid="${esc(cur.id)}">😅 蒙对 / 模糊（+1 天再刷）</button>
                  <button class="btn btn-sm btn-primary" data-srs-rate="pass" data-srs-qid="${esc(cur.id)}">✅ 顺利掌握（${esc(nextIntervalLabel)}）</button>
                  <button class="btn btn-sm btn-violet" data-srs-rate="kill" data-srs-qid="${esc(cur.id)}">🗡️ 彻底吃透，永久卡掉本题！</button>
                ` : `
                  <button class="btn btn-sm btn-primary" data-srs-rate="fail" data-srs-qid="${esc(cur.id)}">🔁 记入遗忘复发（退回第0阶·明天再战）并下一题 →</button>
                  <button class="btn btn-sm btn-violet" data-srs-jump-paper="${esc(cur.paperId)}" data-srs-jump-qid="${esc(cur.id)}">🤖 回原题窗直接向 DeepSeek/Gemini 追问</button>
                `}
              </div>
            </div>
          ` : ''}
        </div>

        <!-- 右侧待刷队列清单 -->
        <aside class="card eco-srs-sidebar">
          <div style="font-size:13px;font-weight:700;margin-bottom:8px;">📋 当前复刷排期队列（${queue.length} 题）</div>
          <div style="display:flex;flex-direction:column;gap:6px;max-height:460px;overflow-y:auto;">
            ${queue.map((item, i) => {
              const b = DB.getSrsBadgeInfo(item);
              return `
                <button class="eco-queue-item ${item.id === cur.id ? 'active' : ''}" data-srs-select="${esc(item.id)}">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
                    <strong style="font-size:11.5px;">#${i + 1} ${esc(item.tags?.era || '')}</strong>
                    <span style="font-size:10.5px;color:${b.kind === 'due' ? 'var(--accent)' : 'var(--amber)'};">${esc(b.short)}</span>
                  </div>
                  <div style="font-size:11.5px;color:var(--text-2);margin-top:2px;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(item.stem)}</div>
                </button>
              `;
            }).join('')}
          </div>
        </aside>
      </div>
    `;
  }

  /* ==================== TAB 2: AI 认知诊断与逻辑漏洞画像 ==================== */
  function renderDiagnosisTab(DB, profile) {
    const activeAi = DB.getActiveAiInfo();
    const saved = DB.getSavedDiagnoses();
    const maxEraW = Math.max(1, ...(profile.topEras.map((x) => x.weight)));
    const maxErrW = Math.max(1, ...(profile.topErrorTypes.map((x) => x.weight)));

    return `
      <div class="eco-diag-grid">
        <div class="card">
          <h3 style="font-size:14.5px;margin-bottom:8px;">🗺️ 薄弱时空分期 & 教材分册热力分布</h3>
          ${profile.topEras.length ? profile.topEras.slice(0, 6).map((x) => `
            <div class="eco-bar-row">
              <div class="eco-bar-lbl"><span>${esc(x.name)}</span><span>权重 ${x.weight} · ${x.count}次</span></div>
              <div class="eco-bar-track"><div class="eco-bar-fill" style="width:${Math.min(100, Math.round((x.weight / maxEraW) * 100))}%;"></div></div>
            </div>
          `).join('') : '<p class="hint">暂无错题分布数据，先去做几道真题或在题下向 AI 提问即可实时绘制画像。</p>'}
          ${profile.topTextbooks.length ? `
            <div style="margin-top:10px;padding-top:8px;border-top:1px dashed var(--border);display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
              <span style="font-size:11.5px;color:var(--text-muted);font-weight:700;">高危教材分册：</span>
              ${profile.topTextbooks.slice(0, 4).map((t) => `<span class="tag" style="background:var(--amber-soft);color:var(--amber);">${esc(t.name)} (${t.count})</span>`).join('')}
            </div>
          ` : ''}
        </div>

        <div class="card">
          <h3 style="font-size:14.5px;margin-bottom:8px;">🩺 高频逻辑错误病根 & 你的 AI 提问方式画像</h3>
          ${profile.topErrorTypes.length ? profile.topErrorTypes.slice(0, 5).map((x) => `
            <div class="eco-bar-row">
              <div class="eco-bar-lbl"><span>${esc(x.name)}</span><span>权重 ${x.weight}</span></div>
              <div class="eco-bar-track"><div class="eco-bar-fill is-err" style="width:${Math.min(100, Math.round((x.weight / maxErrW) * 100))}%;"></div></div>
            </div>
          `).join('') : '<p class="hint">暂无错因记录。</p>'}

          <div style="margin-top:10px;padding-top:8px;border-top:1px dashed var(--border);">
            <div style="font-size:12px;font-weight:700;color:var(--violet);margin-bottom:5px;">💬 从你向 AI 提过的 ${profile.totalAsks} 次问题中识别的思维特征：</div>
            ${profile.askIntents.length ? profile.askIntents.slice(0, 3).map((it) => `
              <div style="font-size:12px;padding:6px 8px;background:var(--violet-soft);border-radius:7px;margin-bottom:5px;line-height:1.5;">
                <strong style="color:var(--violet);">「${esc(it.name)}」(${it.count}次)</strong>：${esc(it.diagnosis)}
              </div>
            `).join('') : '<p class="hint">还没有 AI 提问记录。下次做题时直接在题下窗口问 DeepSeek / Gemini，系统会自动提炼你的提问习惯与思维弱点！</p>'}
          </div>
        </div>
      </div>

      ${profile.recentAsks.length ? `
        <div class="card" style="margin-top:12px;">
          <div style="font-size:13px;font-weight:700;margin-bottom:6px;">🗂️ 最近被系统纳入诊断的 AI 提问原文样本（共 ${profile.totalAsks} 条）</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${profile.recentAsks.slice(0, 8).map((a) => `
              <span class="tag" style="background:var(--bg-subtle);color:var(--text-2);border:1px solid var(--border);padding:4px 8px;">
                <strong style="color:var(--violet);">[${esc(a.intent)}]</strong> ${esc(a.questionText.slice(0, 42))}${a.questionText.length > 42 ? '…' : ''}
              </span>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <!-- 触发 AI 深度诊断操作卡 -->
      <div class="card" style="margin-top:12px;border-color:rgba(109,40,217,0.32);background:linear-gradient(135deg,var(--violet-soft),var(--bg-surface) 45%);">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div>
            <strong style="font-size:15px;color:var(--violet);">🧠 AI 深度认知与逻辑漏洞诊断</strong>
            <p style="font-size:12.5px;color:var(--text-2);margin-top:3px;">
              当前引擎：<strong>${esc(activeAi.badgeText)}</strong>。综合你的错题 7 维分布、遗忘曲线复发题与历史 AI 提问记录，一键出具提分诊断处方。
            </p>
          </div>
          <div style="display:flex;gap:7px;flex-wrap:wrap;">
            <button class="btn btn-sm" id="eco-copy-diag-prompt">📋 复制诊断提示词</button>
            <button class="btn btn-violet" id="eco-run-diag" ${state.runningDiag ? 'disabled' : ''}>${state.runningDiag ? '⏳ 正在深度诊断中…' : '🧠 生成个人认知诊断报告'}</button>
          </div>
        </div>
        ${state.diagError ? `<div class="ex-chat-err" style="margin-top:8px;">⚠️ 诊断调用失败：${esc(state.diagError)}</div>` : ''}
      </div>

      ${saved.length ? `
        <div style="margin-top:12px;display:flex;flex-direction:column;gap:10px;">
          ${saved.map((d, idx) => `
            <article class="card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid var(--border);">
                <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                  <span class="tag" style="background:var(--violet-soft);color:var(--violet);">${idx === 0 ? '✨ 最新诊断报告' : '历史诊断'} · ${esc(d.model)}</span>
                  <span style="font-size:12px;color:var(--text-muted);">${esc(d.time)} · 错题 ${d.totalNotes} / 提问 ${d.totalAsks} / 毕业率 ${d.graduationRate}%</span>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="btn btn-sm btn-primary" data-diag-to-target="${esc(d.topEra)}" data-diag-err="${esc(d.topError)}">🎯 按此诊断立即出题</button>
                  <button class="btn btn-sm" data-diag-to-guide="${esc(d.topEra)}" data-diag-err="${esc(d.topError)}">📚 按此生成讲义</button>
                  <button class="btn btn-sm" data-del-diag="${esc(d.id)}" style="color:var(--accent);">🗑️</button>
                </div>
              </div>
              <div class="eco-md-body">${renderMarkdownRich(d.content)}</div>
            </article>
          `).join('')}
        </div>
      ` : ''}
    `;
  }

  /* ==================== TAB 3: AI 靶向变式出题工坊 ==================== */
  function renderTargetedTab(DB, profile) {
    const schema = window.HISTORY_EXAM_TAG_SCHEMA;
    const activeAi = DB.getActiveAiInfo();
    const autoEra = profile.topEras[0]?.name || '明清';
    const autoErr = profile.topErrorTypes[0]?.name || '时空错位';
    const aiPapers = DB.getCustomPapers().filter((p) => p.regionTag === 'AI靶向卷' || String(p.id).startsWith('paper_ai_'));
    const attempts = DB.getExamAttempts();

    return `
      <div class="card" style="border-color:rgba(185,28,28,0.28);">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <div>
            <h2 style="font-family:var(--font-serif);font-size:17px;">🎯 AI 靶向变式出题工坊（错题刷完后继续定向拔高！）</h2>
            <p style="font-size:12.5px;color:var(--text-2);margin-top:3px;">
              根据你的遗忘曲线薄弱点与平时向 AI 追问的逻辑盲区，一键命制全新统编课本标准新高考选择题并<strong>直接入库开刷</strong>——新做错的题会自动回流艾宾浩斯遗忘曲线！
            </p>
          </div>
          <span class="tag" style="background:var(--violet-soft);color:var(--violet);">当前出题引擎：${esc(activeAi.badgeText)}</span>
        </div>

        <div class="form-grid" style="grid-template-columns:repeat(auto-fit, minmax(175px, 1fr));">
          <label>重点攻克时空分期
            <select id="tg-era">
              <option value="auto" ${state.targetedForm.focusEra === 'auto' ? 'selected' : ''}>🎯 自动锁定最弱（${esc(autoEra)}）</option>
              ${schema.eras.map((v) => `<option value="${esc(v)}" ${state.targetedForm.focusEra === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}
            </select>
          </label>
          <label>重点打击逻辑错误类型
            <select id="tg-err">
              <option value="auto" ${state.targetedForm.focusErrorType === 'auto' ? 'selected' : ''}>🩺 自动锁定最高频（${esc(autoErr)}）</option>
              ${schema.errorTypes.map((v) => `<option value="${esc(v)}" ${state.targetedForm.focusErrorType === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}
            </select>
          </label>
          <label>生成题量
            <select id="tg-count">
              <option value="3" ${state.targetedForm.count === '3' ? 'selected' : ''}>3 题精练攻坚（快）</option>
              <option value="5" ${state.targetedForm.count === '5' ? 'selected' : ''}>5 题深度连测</option>
            </select>
          </label>
          <label>难度设定
            <select id="tg-diff">
              <option value="新高考标准" ${state.targetedForm.difficulty === '新高考标准' ? 'selected' : ''}>新高考标准真题风</option>
              <option value="省考压轴排雷" ${state.targetedForm.difficulty === '省考压轴排雷' ? 'selected' : ''}>省考压轴·冷门黑马排雷</option>
            </select>
          </label>
          <label class="full">补充命题要求（选填，接入 DeepSeek/Gemini 时生效）
            <input id="tg-note" value="${esc(state.targetedForm.extraNote)}" placeholder="例如：重点结合选必1赋税变革与同时期欧洲对比出材料题" />
          </label>
        </div>

        ${state.targetedError ? `<div class="ex-chat-err" style="margin-top:9px;">⚠️ AI 出题失败：${esc(state.targetedError)}</div>` : ''}

        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:12px;">
          <button class="btn btn-sm" id="tg-copy-prompt">📋 复制靶向出题优化提示词（手动喂给外部 AI）</button>
          <button class="btn btn-primary" id="tg-generate-btn" ${state.runningTargeted ? 'disabled' : ''}>
            ${state.runningTargeted ? '⏳ 正在命制全新靶向变式卷…' : '⚡ 一键生成专属靶向卷并入库开刷'}
          </button>
        </div>
      </div>

      <div style="margin-top:14px;">
        <h3 style="font-size:14.5px;margin-bottom:8px;">📦 我的 AI 靶向攻坚卷库（共 ${aiPapers.length} 套）</h3>
        ${aiPapers.length ? `
          <div class="ex-q-list">
            ${aiPapers.map((p) => {
              let done = 0, wrong = 0;
              p.questions.forEach((q) => {
                if (attempts[q.id]) { done++; if (!attempts[q.id].isCorrect) wrong++; }
              });
              return `
                <article class="card" style="border-left:4px solid var(--violet);">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                    <div>
                      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                        <span class="tag" style="background:var(--violet-soft);color:var(--violet);">🎯 AI 靶向卷</span>
                        <strong style="font-size:14.5px;">${esc(p.title)}</strong>
                      </div>
                      <p style="font-size:12px;color:var(--text-2);margin-top:3px;">${esc(p.description)}</p>
                      <div style="font-size:11.5px;color:var(--text-muted);margin-top:4px;">题量 ${p.questions.length} 题 · 已刷 ${done}/${p.questions.length} · 错题 ${wrong}（做错自动回流艾宾浩斯曲线）</div>
                    </div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      <button class="btn btn-sm btn-primary" data-open-ai-paper="${esc(p.id)}">🚀 立即开刷本卷</button>
                      <button class="btn btn-sm" data-del-ai-paper="${esc(p.id)}" style="color:var(--accent);">🗑️ 删除</button>
                    </div>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        ` : `
          <div class="card" style="text-align:center;padding:30px 16px;color:var(--text-muted);">
            <div style="font-size:26px;margin-bottom:5px;">🎯</div>
            <strong>暂未生成 AI 靶向卷</strong>
            <p style="font-size:12.5px;margin-top:4px;">点击上方「⚡ 一键生成专属靶向卷」，系统将依据你的薄弱画像立刻为你命制一套新高考风选择题！</p>
          </div>
        `}
      </div>
    `;
  }

  /* ==================== TAB 4: AI 专属复习讲义 ==================== */
  function renderGuidesTab(DB, profile) {
    const schema = window.HISTORY_EXAM_TAG_SCHEMA;
    const activeAi = DB.getActiveAiInfo();
    const autoEra = profile.topEras[0]?.name || '明清';
    const autoErr = profile.topErrorTypes[0]?.name || '时空错位';
    const guides = DB.getSavedStudyGuides();
    const activeGuide = guides.find((g) => g.id === state.activeGuideId) || guides[0] || null;

    return `
      <div class="card" style="margin-bottom:12px;border-color:rgba(4,120,87,0.3);">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <div>
            <h2 style="font-family:var(--font-serif);font-size:17px;">📚 AI 专属复习讲义生成器（把提问与错题沉淀为可背诵讲义）</h2>
            <p style="font-size:12.5px;color:var(--text-2);margin-top:3px;">
              自动读取你的薄弱时空、高频逻辑错误与平时向 AI 提过的困惑，直接产出带「中外时空对照表 + 易混拆雷 + 审题清单 + 12分论述模板」的复习讲义，并可一键同步回 NotebookLM 听播客！
            </p>
          </div>
          <span class="tag" style="background:var(--emerald-soft);color:var(--emerald);">引擎：${esc(activeAi.badgeText)}</span>
        </div>

        <div class="form-grid" style="grid-template-columns:repeat(auto-fit, minmax(190px, 1fr));">
          <label>讲义体裁风格
            <select id="gd-style">
              <option value="logic_playbook" ${state.guideForm.style === 'logic_playbook' ? 'selected' : ''}>🔥 高频逻辑陷阱排雷手册</option>
              <option value="spatiotemporal_table" ${state.guideForm.style === 'spatiotemporal_table' ? 'selected' : ''}>⏳ 薄弱时段中外时空对照讲义</option>
              <option value="concept_essay" ${state.guideForm.style === 'concept_essay' ? 'selected' : ''}>✍️ 易混概念辨析与12分论述模板</option>
            </select>
          </label>
          <label>聚焦时空分期
            <select id="gd-era">
              <option value="auto" ${state.guideForm.focusEra === 'auto' ? 'selected' : ''}>🎯 自动锁定最弱（${esc(autoEra)}）</option>
              ${schema.eras.map((v) => `<option value="${esc(v)}" ${state.guideForm.focusEra === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}
            </select>
          </label>
          <label>重点攻克错因
            <select id="gd-err">
              <option value="auto" ${state.guideForm.focusErrorType === 'auto' ? 'selected' : ''}>🩺 自动锁定最高频（${esc(autoErr)}）</option>
              ${schema.errorTypes.map((v) => `<option value="${esc(v)}" ${state.guideForm.focusErrorType === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}
            </select>
          </label>
        </div>

        ${state.guideError ? `<div class="ex-chat-err" style="margin-top:8px;">⚠️ 讲义生成失败：${esc(state.guideError)}</div>` : ''}

        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:11px;">
          <button class="btn btn-sm" id="gd-copy-prompt">📋 复制复习讲义提示词</button>
          <button class="btn btn-primary" id="gd-generate-btn" ${state.runningGuide ? 'disabled' : ''}>
            ${state.runningGuide ? '⏳ 正在编写你的专属复习讲义…' : '✨ 一键生成专属复习讲义'}
          </button>
        </div>
      </div>

      ${guides.length ? `
        <div class="eco-guide-layout">
          <aside class="card" style="padding:10px;">
            <div style="font-size:12.5px;font-weight:700;margin-bottom:8px;">🗂️ 已归档讲义（${guides.length} 份）</div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${guides.map((g) => `
                <button class="eco-queue-item ${activeGuide && g.id === activeGuide.id ? 'active' : ''}" data-select-guide="${esc(g.id)}">
                  <div style="font-weight:700;font-size:12px;text-align:left;">${esc(g.title)}</div>
                  <div style="font-size:10.5px;color:var(--text-muted);text-align:left;margin-top:2px;">${esc(g.time)} · ${esc(g.model)}</div>
                </button>
              `).join('')}
            </div>
          </aside>

          ${activeGuide ? `
            <article class="card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;padding-bottom:9px;border-bottom:1px solid var(--border);">
                <div>
                  <strong style="font-size:15px;">${esc(activeGuide.title)}</strong>
                  <div style="font-size:11.5px;color:var(--text-muted);">${esc(activeGuide.time)} · 引擎：${esc(activeGuide.model)}</div>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="btn btn-sm" id="gd-copy-md">📋 复制 Markdown</button>
                  <button class="btn btn-sm" id="gd-download-md">📥 下载 .md</button>
                  <button class="btn btn-sm btn-violet" id="gd-sync-nlm">🤖 同步写入 NotebookLM 源</button>
                  <button class="btn btn-sm" id="gd-del-cur" style="color:var(--accent);">🗑️</button>
                </div>
              </div>
              <div class="eco-md-body">${renderMarkdownRich(activeGuide.content)}</div>
            </article>
          ` : ''}
        </div>
      ` : `
        <div class="card" style="text-align:center;padding:30px 16px;color:var(--text-muted);">
          <div style="font-size:26px;margin-bottom:5px;">📚</div>
          <strong>暂无专属复习讲义</strong>
          <p style="font-size:12.5px;margin-top:4px;">点击上方「✨ 一键生成专属复习讲义」，系统将把你的薄弱时空、高频逻辑错误与提问记录汇总为高密度复习手册！</p>
        </div>
      `}
    `;
  }

  function render(container, app) {
    const DB = window.HistoryDB;
    const profile = DB.buildCognitiveProfile();
    const srs = profile.srs;

    app.setTopbar(
      '智能复刷与 AI 生态',
      `今日到期 ${srs.due} 题 · 在轨 ${srs.active} · 已斩杀 ${srs.killed} (${srs.graduationRate}%) · 提问 ${profile.totalAsks} 次`
    );

    const kpiHtml = `
      <div class="eco-kpi-strip">
        <div class="eco-kpi-card ${srs.due > 0 ? 'is-due' : ''}" data-go-eco-tab="srs">
          <div class="eco-kpi-num">${srs.due}</div>
          <div class="eco-kpi-lbl">🔥 今日艾宾浩斯到期</div>
        </div>
        <div class="eco-kpi-card" data-go-eco-tab="srs">
          <div class="eco-kpi-num" style="color:var(--emerald);">${srs.killed} <small style="font-size:12px;">(${srs.graduationRate}%)</small></div>
          <div class="eco-kpi-lbl">🗡️ 已彻底卡掉毕业</div>
        </div>
        <div class="eco-kpi-card" data-go-eco-tab="diagnosis">
          <div class="eco-kpi-num" style="color:var(--violet);">${profile.totalAsks}</div>
          <div class="eco-kpi-lbl">💬 已沉淀 AI 提问画像</div>
        </div>
        <div class="eco-kpi-card" data-go-eco-tab="targeted">
          <div class="eco-kpi-num" style="color:var(--navy);">${esc(profile.topEras[0]?.name || '均衡')}</div>
          <div class="eco-kpi-lbl">🎯 当前最需攻克薄弱区</div>
        </div>
      </div>
    `;

    const tabsHtml = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:13px;">
        <div class="seg-control">
          <button class="seg-btn ${state.tab === 'srs' ? 'active' : ''}" data-eco-tab="srs">📅 艾宾浩斯定时复刷 (${srs.due})</button>
          <button class="seg-btn ${state.tab === 'diagnosis' ? 'active' : ''}" data-eco-tab="diagnosis">🧬 AI 认知诊断与提问画像</button>
          <button class="seg-btn ${state.tab === 'targeted' ? 'active' : ''}" data-eco-tab="targeted">🎯 AI 靶向变式出题</button>
          <button class="seg-btn ${state.tab === 'guides' ? 'active' : ''}" data-eco-tab="guides">📚 AI 专属复习讲义 (${DB.getSavedStudyGuides().length})</button>
        </div>
        <button class="btn btn-sm" id="eco-go-quiz-cfg">🔌 切换 DeepSeek / Gemini</button>
      </div>
    `;

    let bodyHtml = '';
    if (state.tab === 'srs') bodyHtml = renderSrsTab(DB, profile);
    else if (state.tab === 'diagnosis') bodyHtml = renderDiagnosisTab(DB, profile);
    else if (state.tab === 'targeted') bodyHtml = renderTargetedTab(DB, profile);
    else bodyHtml = renderGuidesTab(DB, profile);

    container.innerHTML = kpiHtml + tabsHtml + bodyHtml;
    bindEvents(container, app, DB, profile);
  }

  function bindEvents(container, app, DB, profile) {
    container.querySelectorAll('[data-eco-tab], [data-go-eco-tab]').forEach((b) => {
      b.onclick = () => {
        state.tab = b.dataset.ecoTab || b.dataset.goEcoTab;
        app.rerender();
      };
    });

    const goCfg = container.querySelector('#eco-go-quiz-cfg');
    if (goCfg) goCfg.onclick = () => { app.switchView('quiz'); app.toast('可在套卷顶栏或任意题下对话窗一键接入 DeepSeek / Gemini！'); };
    const goPapers = container.querySelector('#srs-go-papers');
    if (goPapers) goPapers.onclick = () => app.switchView('quiz');

    // Tab 1: SRS bindings
    const shufChk = container.querySelector('#srs-shuffle-chk');
    if (shufChk) shufChk.onchange = () => { state.shuffleOpts = shufChk.checked; state.srsOptOrder = {}; app.rerender(); };

    container.querySelectorAll('[data-srs-scope]').forEach((b) => {
      b.onclick = () => { state.srsScope = b.dataset.srsScope; state.activeSrsId = null; state.srsPickedKey = null; app.rerender(); };
    });
    container.querySelectorAll('[data-srs-select]').forEach((b) => {
      b.onclick = () => { state.activeSrsId = b.dataset.srsSelect; state.srsPickedKey = null; app.rerender(); };
    });
    container.querySelectorAll('[data-srs-pick]').forEach((b) => {
      b.onclick = () => { state.srsPickedKey = b.dataset.srsPick; app.rerender(); };
    });
    container.querySelectorAll('[data-srs-rate]').forEach((b) => {
      b.onclick = () => {
        const qid = b.dataset.srsQid;
        const outcome = b.dataset.srsRate;
        const res = DB.submitSrsReview(qid, outcome, { choice: state.srsPickedKey || '' });
        delete state.srsOptOrder[qid];
        state.activeSrsId = null;
        state.srsPickedKey = null;
        if (res?.message) app.toast(res.message);
        app.rerender();
      };
    });
    container.querySelectorAll('[data-srs-kill-direct]').forEach((b) => {
      b.onclick = () => {
        const qid = b.dataset.srsKillDirect;
        const res = DB.killErrorNote(qid);
        delete state.srsOptOrder[qid];
        state.activeSrsId = null;
        state.srsPickedKey = null;
        if (res?.message) app.toast(res.message);
        app.rerender();
      };
    });
    container.querySelectorAll('[data-srs-revive]').forEach((b) => {
      b.onclick = () => {
        const res = DB.reviveErrorNote(b.dataset.srsRevive);
        if (res?.message) app.toast(res.message);
        app.rerender();
      };
    });
    container.querySelectorAll('[data-srs-jump-paper]').forEach((b) => {
      b.onclick = () => {
        if (window.HistoryQuizView?.jumpToPaperQuestion) {
          window.HistoryQuizView.jumpToPaperQuestion(b.dataset.srsJumpPaper, b.dataset.srsJumpQid);
        }
        app.switchView('quiz');
      };
    });

    // Tab 2: Diagnosis bindings
    const copyDiagP = container.querySelector('#eco-copy-diag-prompt');
    if (copyDiagP) copyDiagP.onclick = () => app.copyText(DB.buildDiagnosisPrompt(profile), '已复制携带你真实错题与 AI 提问画像的认知诊断提示词！');
    const runDiag = container.querySelector('#eco-run-diag');
    if (runDiag) runDiag.onclick = async () => {
      if (state.runningDiag) return;
      state.runningDiag = true;
      state.diagError = '';
      app.rerender();
      try {
        await DB.runCognitiveDiagnosis();
        app.toast('✅ 个人历史认知与逻辑漏洞诊断报告已生成！');
      } catch (err) {
        state.diagError = err.message;
      } finally {
        state.runningDiag = false;
        app.rerender();
      }
    };
    container.querySelectorAll('[data-del-diag]').forEach((b) => {
      b.onclick = () => { DB.deleteDiagnosis(b.dataset.delDiag); app.toast('已删除该条诊断记录'); app.rerender(); };
    });
    container.querySelectorAll('[data-diag-to-target]').forEach((b) => {
      b.onclick = () => {
        state.targetedForm.focusEra = b.dataset.diagToTarget || 'auto';
        state.targetedForm.focusErrorType = b.dataset.diagErr || 'auto';
        state.tab = 'targeted';
        app.rerender();
      };
    });
    container.querySelectorAll('[data-diag-to-guide]').forEach((b) => {
      b.onclick = () => {
        state.guideForm.focusEra = b.dataset.diagToGuide || 'auto';
        state.guideForm.focusErrorType = b.dataset.diagErr || 'auto';
        state.tab = 'guides';
        app.rerender();
      };
    });

    // Tab 3: Targeted quiz bindings
    const syncTgForm = () => {
      const e = container.querySelector('#tg-era');
      const er = container.querySelector('#tg-err');
      const c = container.querySelector('#tg-count');
      const d = container.querySelector('#tg-diff');
      const n = container.querySelector('#tg-note');
      if (e) state.targetedForm.focusEra = e.value;
      if (er) state.targetedForm.focusErrorType = er.value;
      if (c) state.targetedForm.count = c.value;
      if (d) state.targetedForm.difficulty = d.value;
      if (n) state.targetedForm.extraNote = n.value;
    };
    ['#tg-era', '#tg-err', '#tg-count', '#tg-diff', '#tg-note'].forEach((sel) => {
      const el = container.querySelector(sel);
      if (el) el.onchange = syncTgForm;
    });
    const copyTgP = container.querySelector('#tg-copy-prompt');
    if (copyTgP) copyTgP.onclick = () => {
      syncTgForm();
      app.copyText(DB.buildTargetedQuizPrompt(state.targetedForm), '已复制 AI 靶向变式出题提示词！把外部 AI 返回的 JSON 粘贴进「导入新真题套卷」即可开刷');
    };
    const genTgBtn = container.querySelector('#tg-generate-btn');
    if (genTgBtn) genTgBtn.onclick = async () => {
      if (state.runningTargeted) return;
      syncTgForm();
      state.runningTargeted = true;
      state.targetedError = '';
      app.rerender();
      try {
        const res = await DB.generateTargetedExamPaper(state.targetedForm);
        app.toast(`🎯 已生成《${res.paper.title}》（${res.paper.questions.length}题），点击「立即开刷本卷」即可做题！`);
      } catch (err) {
        state.targetedError = err.message;
      } finally {
        state.runningTargeted = false;
        app.rerender();
      }
    };
    container.querySelectorAll('[data-open-ai-paper]').forEach((b) => {
      b.onclick = () => {
        if (window.HistoryQuizView?.jumpToPaperQuestion) {
          window.HistoryQuizView.jumpToPaperQuestion(b.dataset.openAiPaper, '');
        }
        app.switchView('quiz');
      };
    });
    container.querySelectorAll('[data-del-ai-paper]').forEach((b) => {
      b.onclick = () => { DB.deleteCustomPaper(b.dataset.delAiPaper); app.toast('已删除该 AI 靶向卷'); app.rerender(); };
    });

    // Tab 4: Study guides bindings
    const syncGdForm = () => {
      const s = container.querySelector('#gd-style');
      const e = container.querySelector('#gd-era');
      const er = container.querySelector('#gd-err');
      if (s) state.guideForm.style = s.value;
      if (e) state.guideForm.focusEra = e.value;
      if (er) state.guideForm.focusErrorType = er.value;
    };
    ['#gd-style', '#gd-era', '#gd-err'].forEach((sel) => {
      const el = container.querySelector(sel);
      if (el) el.onchange = syncGdForm;
    });
    const copyGdP = container.querySelector('#gd-copy-prompt');
    if (copyGdP) copyGdP.onclick = () => {
      syncGdForm();
      app.copyText(DB.buildStudyGuidePrompt(state.guideForm), '已复制个人专属复习讲义提示词！');
    };
    const genGdBtn = container.querySelector('#gd-generate-btn');
    if (genGdBtn) genGdBtn.onclick = async () => {
      if (state.runningGuide) return;
      syncGdForm();
      state.runningGuide = true;
      state.guideError = '';
      app.rerender();
      try {
        const g = await DB.generateStudyGuide(state.guideForm);
        state.activeGuideId = g.id;
        app.toast(`📚 专属复习讲义《${g.title}》已生成并归档！`);
      } catch (err) {
        state.guideError = err.message;
      } finally {
        state.runningGuide = false;
        app.rerender();
      }
    };
    container.querySelectorAll('[data-select-guide]').forEach((b) => {
      b.onclick = () => { state.activeGuideId = b.dataset.selectGuide; app.rerender(); };
    });

    const curGuides = DB.getSavedStudyGuides();
    const activeGuide = curGuides.find((g) => g.id === state.activeGuideId) || curGuides[0] || null;
    const copyMd = container.querySelector('#gd-copy-md');
    if (copyMd && activeGuide) copyMd.onclick = () => app.copyText(activeGuide.content, '已复制讲义 Markdown 全文！');
    const dlMd = container.querySelector('#gd-download-md');
    if (dlMd && activeGuide) dlMd.onclick = () => app.downloadTextFile(`${activeGuide.title}.md`, activeGuide.content);
    const syncNlm = container.querySelector('#gd-sync-nlm');
    if (syncNlm && activeGuide) syncNlm.onclick = async () => {
      const fname = `个人复习讲义_${activeGuide.focusEra}_${activeGuide.focusErrorType}.md`;
      const res = await DB.syncToLocalServer('/api/export-nlm-source', { filename: fname, content: activeGuide.content });
      app.toast(res?.ok ? `✅ 已同步写入 NotebookLM 源目录：${res.filename}` : '已复制到剪贴板，可直接导入 NotebookLM！');
      if (!res?.ok) app.copyText(activeGuide.content);
    };
    const delGd = container.querySelector('#gd-del-cur');
    if (delGd && activeGuide) delGd.onclick = () => {
      DB.deleteStudyGuide(activeGuide.id);
      state.activeGuideId = null;
      app.toast('已删除该讲义');
      app.rerender();
    };
  }

  window.HistoryReviewHubView = { render };
})();
