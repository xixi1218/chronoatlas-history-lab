/* 视图：真题套卷库 + 按卷错题本 + 时空共振自测 + 题下向 AI 提问并双向沉淀至大错题笔记本 */
(function () {
  const IMPORT_PAPER_PROMPT = `请充当资深高中历史教研员（精通 2019/2020 统编版五册高中历史教材），将我提供的这份历史试卷中的【选择题部分】完整解析并转换为可直接导入「史纬 ChronoAtlas 工作台」的纯 JSON 对象（仅输出合法 JSON，不要附带额外解释文字）：
{
  "id": "paper_2025_province_01",
  "title": "试卷完整名称（如 2025年广东高三历史一模选择题）",
  "year": 2025,
  "regionTag": "广东卷 / 全国新课标卷 / 山东卷 / 浙江卷",
  "difficulty": "高考真题 / 省市模考",
  "description": "一句话概括本卷命题特点",
  "questions": [
    {
      "id": "q_unique_1",
      "no": 1,
      "stem": "完整原始材料题干与设问",
      "options": { "A": "选项A", "B": "选项B", "C": "选项C", "D": "选项D" },
      "answer": "B",
      "analysis": "严格按统编高中课本表述的总析",
      "distractors": { "A": "错因", "B": "正确依据", "C": "错因", "D": "错因" },
      "yearAnchor": 1581,
      "linkedEventIds": ["cn_yitiaobianfa"],
      "tags": {
        "era": "先秦|秦汉|魏晋隋唐|宋元|明清|晚清民国|现代中国|世界古代|世界近代|世界现代",
        "region": "中国|西欧|俄苏东欧|美洲|亚太南亚|西亚北非|非洲|全球体系",
        "dimension": "政治与制度|经济与社会|思想科技文化|外交与国际格局",
        "textbook": "纲要上|纲要下|选必1|选必2|选必3",
        "errorTypes": ["时空错位", "概念混淆"],
        "topics": ["#专题标签1", "#专题标签2"]
      }
    }
  ]
}`;

  const state = {
    subTab: 'papers', // 'papers' | 'drill' | 'import'
    activePaperId: '',
    paperFilter: 'all', // 'all' | 'wrong' | 'noted'
    openAiPanelIds: {}, // qid -> boolean
    openNoteEditorIds: {}, // qid -> boolean
    sendingQid: {}, // qid -> boolean
    aiError: {}, // qid -> { msg, lastQ }
    inlineConfigQid: null, // which question has inline Gemini/DeepSeek config open ('__top__' for paper header)
    configTab: 'deepseek', // 'deepseek' | 'gemini' | 'custom' | 'local'
    showKeyPlain: false,
    apiTestState: null, // { status: 'loading'|'ok'|'err', msg }
    // Chrono drill sub-state
    drillMode: 'sync_match',
    drillQuestion: null,
    drillSelectedIdx: null,
    drillScore: 0,
    drillTotal: 0,
    drillAiReply: null
  };

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function jumpToPaperQuestion(paperId, qid) {
    state.subTab = 'papers';
    state.activePaperId = paperId;
    state.paperFilter = 'all';
    if (qid) {
      state.openAiPanelIds[qid] = true;
      setTimeout(() => {
        const el = document.querySelector(`[data-exam-qid="${qid}"]`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 120);
    }
  }

  /* 生成时空共振自测题（保留原三大题型并带上完整多维标签以便直接沉淀入大错题本） */
  function generateDrillQuestion(mode) {
    const DB = window.HistoryDB;
    const all = DB.getAllEvents();
    const eraMap = {
      ancient_origin: '先秦', classical_empire: '秦汉', medieval_cross: '宋元',
      early_modern: '明清', industrial_rev: '晚清民国', imperialism_crisis: '晚清民国',
      wars_coldwar: '现代中国', contemporary: '现代中国'
    };
    const worldEraMap = {
      ancient_origin: '世界古代', classical_empire: '世界古代', medieval_cross: '世界古代',
      early_modern: '世界近代', industrial_rev: '世界近代', imperialism_crisis: '世界近代',
      wars_coldwar: '世界现代', contemporary: '世界现代'
    };
    const regNameMap = {
      china: '中国', west_europe: '西欧', east_europe_russia: '俄苏东欧',
      americas: '美洲', east_south_asia: '亚太南亚', west_asia_nafrica: '西亚北非',
      africa: '非洲', global: '全球体系'
    };
    const dimNameMap = { politics: '政治与制度', economy: '经济与社会', culture: '思想科技文化', diplomacy: '外交与国际格局' };

    function inferTags(ev, errDefault) {
      const isCn = ev.region === 'china';
      const tb = ['选必1', '选必2', '选必3', '纲要上', '纲要下'].find((t) => (ev.textbook || '').includes(t)) || (isCn ? '纲要上' : '纲要下');
      return {
        era: isCn ? (eraMap[ev.era] || '明清') : (worldEraMap[ev.era] || '世界近代'),
        region: regNameMap[ev.region] || '全球体系',
        dimension: dimNameMap[(ev.dimensions || [])[0]] || '政治与制度',
        textbook: tb,
        errorTypes: [errDefault],
        topics: [`#${ev.title.split('（')[0].slice(0, 8)}`, '#时空共振自测']
      };
    }

    if (mode === 'sync_match') {
      const candidates = shuffle(all).filter((e) => DB.getSynchronousPeers(e, 3).length > 0);
      const target = candidates[0] || all[0];
      const peer = DB.getSynchronousPeers(target, 3)[0];
      const distractors = shuffle(all.filter((e) => e.id !== target.id && e.id !== peer.id && Math.abs(e.year - target.year) > 120)).slice(0, 3);
      const opts = shuffle([peer, ...distractors]);
      const optMap = {};
      const keys = ['A', 'B', 'C', 'D'];
      let ansKey = 'A';
      opts.forEach((o, i) => {
        optMap[keys[i]] = `【${DB.getRegion(o.region).short}】${o.title}`;
        if (o.id === peer.id) ansKey = keys[i];
      });
      return {
        id: `drill_sync_${target.id}_${peer.id}`,
        no: 0,
        type: '同时期跨区域配对题',
        stem: `当【${DB.getRegion(target.region).short}】发生「${target.title}」（${target.dateLabel}）的同时期，世界其他地区正在发生下列哪一历史事件？`,
        options: optMap,
        rawOptions: opts.map((o, i) => ({ key: keys[i], label: optMap[keys[i]], ev: o, isCorrect: o.id === peer.id })),
        answer: ansKey,
        analysis: `正确答案 ${ansKey}：【${DB.getRegion(peer.region).short}】${peer.title}（${peer.dateLabel}）。与 ${target.title}（${target.dateLabel}）处于同一时空截面。考眼：${target.gaokaoFocus}`,
        distractors: Object.fromEntries(opts.map((o, i) => [keys[i], o.id === peer.id ? `正确！发生于 ${o.dateLabel}，与题干处于同时期。` : `时空错位：该事件发生于 ${o.dateLabel}，与题干时间不符。`])),
        yearAnchor: target.year,
        linkedEventIds: [target.id, peer.id],
        refEvents: [target, peer],
        tags: inferTags(target, '时空错位')
      };
    }

    if (mode === 'chrono_order') {
      const pool = shuffle(all);
      const picked = [];
      for (const ev of pool) {
        if (picked.every((x) => Math.abs(x.year - ev.year) >= 35)) picked.push(ev);
        if (picked.length === 4) break;
      }
      const labels = ['①', '②', '③', '④'];
      const sorted = [...picked].sort((a, b) => a.year - b.year);
      const correctOrder = sorted.map((e) => labels[picked.indexOf(e)]).join(' → ');
      const perms = new Set([correctOrder]);
      while (perms.size < 4) perms.add(shuffle(labels).join(' → '));
      const optStrs = shuffle([...perms]);
      const keys = ['A', 'B', 'C', 'D'];
      const optMap = {};
      let ansKey = 'A';
      optStrs.forEach((s, i) => { optMap[keys[i]] = s; if (s === correctOrder) ansKey = keys[i]; });
      return {
        id: `drill_ord_${sorted.map((x) => x.year).join('_')}`,
        no: 0,
        type: '中外时空排序题',
        stem: `请将下列四个历史事件按发生时间先后顺序正确排列：\n${picked.map((e, i) => `${labels[i]} 【${DB.getRegion(e.region).short}】${e.title}`).join('\n')}`,
        options: optMap,
        rawOptions: optStrs.map((s, i) => ({ key: keys[i], label: s, isCorrect: s === correctOrder })),
        answer: ansKey,
        analysis: `正确顺序 ${ansKey}（${correctOrder}）：${sorted.map((e) => `${e.dateLabel} ${e.title}`).join(' → ')}`,
        distractors: Object.fromEntries(keys.map((k) => [k, k === ansKey ? '正确时间顺序。' : '时序排列错位，请核对四件事准确年份。'])),
        yearAnchor: sorted[0].year,
        linkedEventIds: sorted.map((e) => e.id),
        refEvents: sorted,
        tags: inferTags(sorted[0], '时空错位')
      };
    }

    const darks = all.filter((e) => e.tier === 'darkhorse');
    const target = pick(darks.length ? darks : all);
    const distractors = shuffle(all.filter((e) => e.id !== target.id && e.era !== target.era)).slice(0, 3);
    const opts = shuffle([target, ...distractors]);
    const keys = ['A', 'B', 'C', 'D'];
    const optMap = {};
    let ansKey = 'A';
    opts.forEach((o, i) => {
      optMap[keys[i]] = `${o.dateLabel} · ${o.title}（${DB.getRegion(o.region).short}）`;
      if (o.id === target.id) ansKey = keys[i];
    });
    return {
      id: `drill_dark_${target.id}`,
      no: 0,
      type: '🟣 课本冷门黑马排雷',
      stem: `【统编课本冷门考点】史实描述：“${target.summary}”\n上述史实对应的准确时空坐标是？`,
      options: optMap,
      rawOptions: opts.map((o, i) => ({ key: keys[i], label: optMap[keys[i]], ev: o, isCorrect: o.id === target.id })),
      answer: ansKey,
      analysis: `正确答案 ${ansKey}：${target.dateLabel} · ${target.title}（出处：${target.textbook}）。考眼：${target.gaokaoFocus}`,
      distractors: Object.fromEntries(opts.map((o, i) => [keys[i], o.id === target.id ? `正确！${o.textbook} 核心冷门锚点。` : `概念与时空不符：${o.title} 发生于 ${o.dateLabel}。`])),
      yearAnchor: target.year,
      linkedEventIds: [target.id],
      refEvents: [target],
      tags: inferTags(target, '冷门黑马漏记')
    };
  }

  function renderMdLite(text) {
    const safe = esc(text || '');
    const lines = safe.split('\n');
    const out = [];
    let inList = false;
    const fmtInline = (s) => s
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        if (inList) { out.push('</ul>'); inList = false; }
        continue;
      }
      if (/^[-*•]\s+/.test(line)) {
        if (!inList) { out.push('<ul>'); inList = true; }
        out.push(`<li>${fmtInline(line.replace(/^[-*•]\s+/, ''))}</li>`);
      } else {
        if (inList) { out.push('</ul>'); inList = false; }
        if (/^#{1,4}\s+/.test(line)) {
          out.push(`<p style="font-weight:700;color:var(--navy);margin-top:4px;">${fmtInline(line.replace(/^#{1,4}\s+/, ''))}</p>`);
        } else if (line.startsWith('&gt;')) {
          out.push(`<p style="padding:4px 8px;border-left:3px solid var(--violet);background:var(--bg-subtle);border-radius:4px;font-size:12px;color:var(--text-2);">${fmtInline(line.replace(/^&gt;\s*/, ''))}</p>`);
        } else {
          out.push(`<p>${fmtInline(line)}</p>`);
        }
      }
    }
    if (inList) out.push('</ul>');
    return out.join('') || `<p>${safe}</p>`;
  }

  function renderAiConfigCard(DB, scopeId) {
    const cfg = DB.getAiApiConfig();
    const presets = DB.AI_PROVIDER_PRESETS;
    const tab = presets[state.configTab] ? state.configTab : 'deepseek';
    const preset = presets[tab];
    const pCfg = cfg.providers[tab] || {};
    const isLocal = tab === 'local';
    const modelList = preset.models || [];
    const curModel = pCfg.model || preset.defaultModel || '';
    const isPresetModel = modelList.some((m) => m.id === curModel);

    return `
      <div class="ex-ai-config-inline" data-ai-cfg-box="${esc(scopeId)}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
          <strong style="font-size:13px;color:var(--violet);">🔌 接入 Gemini / DeepSeek 实时对话引擎</strong>
          <button class="btn-icon" data-close-ai-cfg="1" style="width:24px;height:24px;font-size:12px;">✕</button>
        </div>

        <div class="ex-ai-cfg-tabs">
          ${['deepseek', 'gemini', 'custom', 'local'].map((pid) => {
            const pr = presets[pid];
            const hasK = pid !== 'local' && Boolean((cfg.providers[pid]?.apiKey || '').trim());
            return `<button class="ex-prov-pill ${tab === pid ? 'active' : ''} ${hasK ? 'ready' : ''}" data-cfg-tab="${pid}">${esc(pr.short)}${cfg.activeProvider === pid ? '（当前）' : ''}</button>`;
          }).join('')}
        </div>

        ${isLocal ? `
          <div style="font-size:12.5px;color:var(--text-2);line-height:1.6;padding:8px 10px;background:var(--bg-subtle);border-radius:8px;">
            🧭 <strong>本地统编课本精讲模式</strong>：无需任何 API Key 与外网，基于本机 217 个统编高中课本时空节点与每题逐项干扰项解析即时答疑。如需开放式多轮自由追问与变式出题，切换到上方 <strong>DeepSeek</strong> 或 <strong>Gemini</strong> 填入 Key 即可！
          </div>
          <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:9px;">
            <button class="btn btn-sm btn-violet" data-save-ai-cfg="${esc(tab)}">✅ 切换使用本地课本引擎</button>
          </div>
        ` : `
          <div style="font-size:12px;color:var(--text-2);margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
            <span>${esc(preset.keyHelpText)}</span>
            ${preset.keyHelpUrl ? `<a href="${esc(preset.keyHelpUrl)}" target="_blank" rel="noopener" style="color:var(--violet);font-weight:700;text-decoration:underline;">🔑 获取 ${esc(preset.short)} API Key ↗</a>` : ''}
          </div>

          <div class="form-grid" style="grid-template-columns:1.5fr 1.2fr;">
            <label>
              <span>${esc(preset.short)} API Key（仅存本机浏览器，经本地 8770 零跨域转发）</span>
              <div style="display:flex;gap:4px;">
                <input id="aicfg-key" type="${state.showKeyPlain ? 'text' : 'password'}" value="${esc(pCfg.apiKey || '')}" placeholder="${esc(preset.keyPlaceholder)}" />
                <button type="button" class="btn btn-sm" id="aicfg-toggle-eye" title="显示/隐藏 Key">${state.showKeyPlain ? '🙈' : '👁️'}</button>
              </div>
            </label>
            <label>
              <span>选择模型</span>
              ${modelList.length ? `
                <select id="aicfg-model-sel">
                  ${modelList.map((m) => `<option value="${esc(m.id)}" ${curModel === m.id ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}
                  <option value="__custom__" ${!isPresetModel ? 'selected' : ''}>自定义模型名称…</option>
                </select>
                <input id="aicfg-model" value="${esc(curModel)}" style="margin-top:4px;${isPresetModel ? 'display:none;' : ''}" placeholder="输入自定义模型 ID" />
              ` : `
                <input id="aicfg-model" value="${esc(curModel)}" placeholder="${esc(preset.defaultModel)}" />
              `}
            </label>
          </div>

          <details style="margin-top:7px;font-size:12px;" ${tab === 'custom' || pCfg.proxyUrl ? 'open' : ''}>
            <summary style="cursor:pointer;color:var(--text-muted);font-weight:600;">🔧 高级设置（自定义接口地址 / 本地代理端口，如直连 Gemini 遇网络不通可填代理）</summary>
            <div class="form-grid" style="grid-template-columns:1.5fr 1fr;margin-top:6px;">
              <label>接口 Base Endpoint<input id="aicfg-ep" value="${esc(pCfg.endpoint || preset.defaultEndpoint)}" placeholder="${esc(preset.defaultEndpoint)}" /></label>
              <label>可选 HTTP 代理（如 Clash 填 http://127.0.0.1:7890）<input id="aicfg-proxy" value="${esc(pCfg.proxyUrl || '')}" placeholder="留空默认跟随系统网络" /></label>
            </div>
          </details>

          ${state.apiTestState ? `
            <div class="ex-ai-cfg-test ${state.apiTestState.status}">${esc(state.apiTestState.msg)}</div>
          ` : ''}

          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:9px;">
            <button class="btn btn-sm" id="aicfg-test" data-test-provider="${esc(tab)}">🧪 一键测试连通</button>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-sm" data-close-ai-cfg="1">取消</button>
              <button class="btn btn-sm btn-violet" data-save-ai-cfg="${esc(tab)}">💾 保存并启用 ${esc(preset.short)}</button>
            </div>
          </div>
        `}
      </div>
    `;
  }

  /* 渲染题下直连「Gemini / DeepSeek 多轮对话窗口 + 沉淀错题笔记 + 多维标签编辑」模块（套卷题 & 自测题共用！） */
  function renderAiAndNoteBlock(paper, q, userChoice, DB) {
    const schema = window.HISTORY_EXAM_TAG_SCHEMA;
    const errNote = DB.getErrorNote(q.id);
    const isAiOpen = Boolean(state.openAiPanelIds[q.id]);
    const isNoteOpen = Boolean(state.openNoteEditorIds[q.id]);
    const isSending = Boolean(state.sendingQid[q.id]);
    const errInfo = state.aiError[q.id];
    const tags = errNote?.tags || q.tags || { era: '明清', region: '中国', dimension: '政治与制度', textbook: '纲要上', errorTypes: ['时空错位'], topics: [] };
    const masteryObj = (schema.mastery || []).find((m) => m.id === (errNote?.mastery || 'todo')) || schema.mastery[0];
    const activeAi = DB.getActiveAiInfo();
    const cfg = DB.getAiApiConfig();
    const chatMsgs = DB.getQuestionChat(q.id);
    const hasAiReply = chatMsgs.some((m) => m.role === 'assistant');

    return `
      <div class="ex-ai-note-dock">
        <div class="ex-dock-bar">
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <button class="btn btn-sm ${isAiOpen ? 'btn-violet' : 'btn-nlm-quick'}" data-toggle-ai="${esc(q.id)}">🤖 ${isAiOpen ? '收起 AI 对话窗' : `向 AI 提问本题${chatMsgs.length ? ` (${chatMsgs.length})` : ''}`}</button>
            <button class="btn btn-sm ${errNote?.noteBody ? 'btn-hide-kp' : ''}" data-toggle-enote="${esc(q.id)}">📝 ${errNote?.noteBody ? '查看/编辑本题笔记' : '记错题笔记（同步大本）'}</button>
            ${!errNote ? `<button class="btn btn-sm" data-bookmark-err="${esc(q.id)}">📌 收入大错题本</button>` : `<span class="tag" style="background:var(--emerald-soft);color:var(--emerald);">✅ 已同步大错题本 · ${masteryObj.label}</span>`}
          </div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            ${DB.getLinkedEventsForQuestion(q).slice(0, 2).map((ev) => `<button class="ax-mini-btn" data-open-ev="${esc(ev.id)}">🧭 ${esc(ev.dateLabel)} ${esc(ev.title.slice(0, 10))}</button>`).join('')}
          </div>
        </div>

        <!-- 展开区 1：题下直接多轮对话窗口（原生支持 DeepSeek / Gemini / 本地课本库） -->
        ${isAiOpen ? `
          <div class="ex-ai-panel">
            <div class="ex-ai-header">
              <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;">
                <strong style="font-size:12.5px;color:var(--violet);">💬 题下 AI 对话窗口</strong>
                <div class="ex-ai-provider-pills">
                  <button class="ex-prov-pill ${activeAi.provider === 'deepseek' ? 'active' : ''} ${cfg.providers.deepseek?.apiKey ? 'ready' : ''}" data-quick-prov="deepseek" data-prov-qid="${esc(q.id)}" title="切换或配置 DeepSeek">🐳 DeepSeek</button>
                  <button class="ex-prov-pill ${activeAi.provider === 'gemini' ? 'active' : ''} ${cfg.providers.gemini?.apiKey ? 'ready' : ''}" data-quick-prov="gemini" data-prov-qid="${esc(q.id)}" title="切换或配置 Google Gemini">✨ Gemini</button>
                  <button class="ex-prov-pill ${activeAi.provider === 'local' ? 'active' : ''}" data-quick-prov="local" data-prov-qid="${esc(q.id)}" title="免Key离线本地统编时空库">🧭 本地课本</button>
                </div>
                <span style="font-size:11px;color:var(--text-muted);">${esc(activeAi.badgeText)}</span>
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                <button class="ax-mini-btn" data-open-inline-cfg="${esc(q.id)}">⚙️ 配 Key / 模型</button>
                <button class="ax-mini-btn" data-copy-ai-prompt="${esc(q.id)}">📋 复制问 NotebookLM</button>
                ${chatMsgs.length ? `<button class="ax-mini-btn" data-clear-chat="${esc(q.id)}">🧹 清空对话</button>` : ''}
              </div>
            </div>

            ${state.inlineConfigQid === q.id ? renderAiConfigCard(DB, q.id) : ''}

            <!-- 多轮消息流 -->
            <div class="ex-chat-thread" data-chat-thread="${esc(q.id)}">
              ${!chatMsgs.length ? `
                <div class="ex-chat-empty">
                  <div>👋 <strong>已自动注入本题完整上下文</strong>（材料题干 + 四项选项 + 你的作答 + 关联统编时间轴考点）。</div>
                  <div style="margin-top:4px;color:var(--text-muted);">
                    当前引擎：<strong>${esc(activeAi.badgeText)}</strong>。${activeAi.provider === 'local' ? '点击上方 <strong>🐳 DeepSeek</strong> 或 <strong>✨ Gemini</strong> 填入 API Key 即可直接在此窗口自由多轮对话；现在也可直接用本地课本引擎零配置提问！' : '直接在下方输入框发问或点击快捷追问，支持连续多轮追问与变式出题！'}
                  </div>
                </div>
              ` : chatMsgs.map((m, idx) => {
                if (m.role === 'user') {
                  return `
                    <div class="ex-chat-msg user">
                      <div class="ex-chat-meta"><span>我</span><span>${esc(m.time || '')}</span></div>
                      <div class="ex-chat-bubble">${esc(m.text)}</div>
                    </div>
                  `;
                }
                const pTag = m.provider === 'gemini' ? `✨ Gemini (${m.model || ''})` : m.provider === 'deepseek' ? `🐳 DeepSeek (${m.model || ''})` : m.provider === 'custom' ? `🔌 ${m.model || 'AI'}` : '🧭 本地统编课本库';
                return `
                  <div class="ex-chat-msg assistant">
                    <div class="ex-chat-meta"><strong style="color:var(--violet);">${esc(pTag)}</strong><span>${esc(m.time || '')}</span></div>
                    <div class="ex-chat-bubble">
                      ${m.reasoning ? `<details class="ex-ai-thought"><summary>💭 查看深度推理思考过程</summary><div style="margin-top:5px;white-space:pre-wrap;">${esc(m.reasoning)}</div></details>` : ''}
                      ${renderMdLite(m.text)}
                      <div class="ex-chat-msg-actions">
                        <button class="ax-mini-btn" data-precipitate-msg="${esc(q.id)}" data-msg-idx="${idx}" style="color:var(--accent);border-color:rgba(185,28,28,0.3);">📌 沉淀此条到本题笔记</button>
                      </div>
                    </div>
                  </div>
                `;
              }).join('')}

              ${isSending ? `
                <div class="ex-chat-msg assistant">
                  <div class="ex-chat-meta"><strong style="color:var(--violet);">${esc(activeAi.badgeText)}</strong></div>
                  <div class="ex-chat-bubble" style="color:var(--text-muted);">⏳ 正在结合本题史料与统编课本时空库思考回答中…</div>
                </div>
              ` : ''}

              ${errInfo ? `
                <div class="ex-chat-err">
                  <div>⚠️ <strong>${esc(activeAi.preset.short)} 调用失败：</strong>${esc(errInfo.msg)}</div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button class="btn btn-sm" data-open-inline-cfg="${esc(q.id)}">⚙️ 检查 API Key / 代理设置</button>
                    <button class="btn btn-sm btn-primary" data-fallback-local="${esc(q.id)}">🧭 改用本地课本库回答这一句</button>
                  </div>
                </div>
              ` : ''}
            </div>

            <!-- 快捷追问按钮 -->
            <div class="chip-bar" style="margin-bottom:7px;">
              <button class="chip" data-quick-ask="${esc(q.id)}" data-qtxt="为什么我选错的选项不对？逐项帮我排雷">❓ 为什么错选干扰项？</button>
              <button class="chip" data-quick-ask="${esc(q.id)}" data-qtxt="帮我梳理这道题背后的中外同期时间轴与课本知识点">⏳ 串中外同期时间轴</button>
              <button class="chip" data-quick-ask="${esc(q.id)}" data-qtxt="总结这类选择题的秒杀口诀和避坑法则">⚡ 总结避坑口诀</button>
              <button class="chip" data-quick-ask="${esc(q.id)}" data-qtxt="基于本题考点给我出 1 道同难度的新高考变式选择题（先别给答案，等我答）">🔁 出道变式题考我</button>
            </div>

            <!-- 多轮输入栏（回车发送） -->
            <div class="ex-ai-input-row">
              <input class="ex-ai-input" data-ai-input="${esc(q.id)}" ${isSending ? 'disabled' : ''} placeholder="输入你的追问（按 Enter 发送，如：为什么不是A？同时期欧洲发生了什么？）…" />
              <button class="btn btn-sm btn-violet" data-send-ai="${esc(q.id)}" ${isSending ? 'disabled' : ''}>${isSending ? '思考中…' : '发送 ➤'}</button>
            </div>

            ${hasAiReply ? `
              <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:8px;">
                <button class="btn btn-sm btn-primary" data-precipitate-all="${esc(q.id)}">📌 一键沉淀整段对话精华到本题笔记（同步大错题本）</button>
              </div>
            ` : ''}

            <!-- 支持粘贴 NotebookLM 外部回答直接沉淀 -->
            <details style="margin-top:7px;font-size:12px;">
              <summary style="cursor:pointer;color:var(--text-muted);font-weight:600;">📥 已在 NotebookLM 网页版问出好回答？点此粘贴并沉淀为本题笔记</summary>
              <div style="margin-top:6px;display:flex;flex-direction:column;gap:6px;">
                <textarea data-ext-ai-box="${esc(q.id)}" rows="2" class="ax-note-textarea" placeholder="把 NotebookLM 的精辟解答粘贴到这里…"></textarea>
                <div style="display:flex;justify-content:flex-end;">
                  <button class="btn btn-sm btn-primary" data-save-ext-ai="${esc(q.id)}">📌 沉淀此回答至本题与大错题本</button>
                </div>
              </div>
            </details>
          </div>
        ` : ''}

        <!-- 常驻展示区：本题下方保留的错题笔记预览（与大错题本双向同步） -->
        ${errNote?.noteBody && !isNoteOpen ? `
          <div class="ax-note-preview" style="margin-top:8px;" data-toggle-enote="${esc(q.id)}">
            <div class="ax-note-preview-head">
              <strong>📝 本题错题笔记（已同步至「📓 多维大错题笔记本」）</strong>
              <span>✏️ 编辑与调标签</span>
            </div>
            <div class="ax-note-preview-body">${esc(errNote.noteBody)}</div>
            <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:6px;">
              <span class="tag" style="background:var(--bg-surface);color:var(--text-2);">${esc(tags.era)}</span>
              <span class="tag" style="background:var(--bg-surface);color:var(--text-2);">${esc(tags.region)}</span>
              <span class="tag" style="background:var(--bg-surface);color:var(--text-2);">${esc(tags.dimension)}</span>
              <span class="tag" style="background:var(--bg-surface);color:var(--text-2);">${esc(tags.textbook)}</span>
              ${(tags.errorTypes || []).map((et) => `<span class="tag" style="background:var(--accent-soft);color:var(--accent);">🩺 ${esc(et)}</span>`).join('')}
              ${(tags.topics || []).map((tp) => `<span class="tag" style="background:var(--violet-soft);color:var(--violet);">${esc(tp)}</span>`).join('')}
            </div>
          </div>
        ` : ''}

        <!-- 展开区 2：本题笔记与多维标签编辑器（保存即双向同步！） -->
        ${isNoteOpen ? `
          <div class="ex-note-editor">
            <div style="font-size:12px;font-weight:700;color:var(--amber);margin-bottom:6px;">📝 错题笔记与多维专题标签（保存后同时保留在本题下方，并实时同步到大错题笔记本！）</div>
            <textarea class="ax-note-textarea" rows="4" data-enote-body="${esc(q.id)}" placeholder="写下你的错因复盘、AI 追问精华、记忆口诀或课本原文溯源…">${esc(errNote?.noteBody || '')}</textarea>

            <div class="ex-tag-grid">
              <label>分期<select data-etag-era="${esc(q.id)}">${schema.eras.map((v) => `<option ${v === tags.era ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
              <label>空间区域<select data-etag-region="${esc(q.id)}">${schema.regions.map((v) => `<option ${v === tags.region ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
              <label>知识维度<select data-etag-dim="${esc(q.id)}">${schema.dimensions.map((v) => `<option ${v === tags.dimension ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
              <label>教材分册<select data-etag-tb="${esc(q.id)}">${schema.textbooks.map((v) => `<option ${v === tags.textbook ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
              <label>掌握状态<select data-etag-mastery="${esc(q.id)}">${schema.mastery.map((m) => `<option value="${m.id}" ${m.id === (errNote?.mastery || 'todo') ? 'selected' : ''}>${m.label}</option>`).join('')}</select></label>
              <label>自定义专题标签（空格/逗号分隔）<input data-etag-topics="${esc(q.id)}" value="${esc((tags.topics || []).join(' '))}" placeholder="#赋税变革 #中西对比" /></label>
            </div>

            <div style="margin-top:7px;">
              <div style="font-size:11.5px;color:var(--text-muted);font-weight:700;margin-bottom:4px;">🩺 错因诊断标签（可多选，用于大错题本专题叠加）：</div>
              <div class="chip-bar">
                ${schema.errorTypes.map((et) => {
                  const on = (tags.errorTypes || []).includes(et);
                  return `<label class="ex-err-chk ${on ? 'on' : ''}"><input type="checkbox" data-etag-err="${esc(q.id)}" value="${esc(et)}" ${on ? 'checked' : ''} /> ${esc(et)}</label>`;
                }).join('')}
              </div>
            </div>

            <div style="display:flex;justify-content:flex-end;gap:7px;margin-top:9px;">
              <button class="btn btn-sm" data-toggle-enote="${esc(q.id)}">收起</button>
              <button class="btn btn-sm btn-primary" data-save-enote="${esc(q.id)}">💾 保存笔记并同步大错题本</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderPapersSubTab(container, app, DB) {
    const papers = DB.getAllPapers();
    if (!state.activePaperId || !papers.some((p) => p.id === state.activePaperId)) {
      state.activePaperId = papers[0]?.id || '';
    }
    const activePaper = papers.find((p) => p.id === state.activePaperId);
    const attempts = DB.getExamAttempts();
    const errMap = DB.getErrorNotesMap();
    const apiCfg = DB.getAiApiConfig();

    const paperCardsHtml = `
      <div class="ex-paper-strip">
        ${papers.map((p) => {
          const total = p.questions.length;
          let done = 0, wrong = 0, noted = 0;
          p.questions.forEach((q) => {
            if (attempts[q.id]) { done++; if (!attempts[q.id].isCorrect) wrong++; }
            if (errMap[q.id]?.noteBody) noted++;
          });
          const acc = done ? Math.round(((done - wrong) / done) * 100) : 0;
          return `
            <button class="ex-paper-card ${p.id === state.activePaperId ? 'active' : ''}" data-select-paper="${esc(p.id)}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span class="tag" style="background:var(--accent-soft);color:var(--accent);">${esc(p.regionTag)}</span>
                <span style="font-size:11px;color:var(--text-muted);">${p.isCustom ? '📥 已导入卷' : esc(p.difficulty)}</span>
              </div>
              <div class="ex-paper-title">${esc(p.title)}</div>
              <div class="ex-paper-stats">
                <span>进度 ${done}/${total}</span>
                <span style="color:${wrong ? 'var(--accent)' : 'var(--emerald)'};">错题 ${wrong}</span>
                <span style="color:var(--amber);">笔记 ${noted}</span>
                ${done ? `<span>正确率 ${acc}%</span>` : ''}
              </div>
            </button>
          `;
        }).join('')}
      </div>
    `;

    if (!activePaper) return paperCardsHtml + '<div class="card">暂无套卷，请点击上方「📥 导入新真题套卷」。</div>';

    const wrongQuestions = activePaper.questions.filter((q) => (attempts[q.id] && !attempts[q.id].isCorrect) || Boolean(errMap[q.id]));
    const notedQuestions = activePaper.questions.filter((q) => Boolean(errMap[q.id]?.noteBody));
    const shownQuestions = state.paperFilter === 'wrong'
      ? wrongQuestions
      : state.paperFilter === 'noted'
        ? notedQuestions
        : activePaper.questions;

    const activeAi = DB.getActiveAiInfo();
    const apiConfigHtml = state.inlineConfigQid === '__top__' ? renderAiConfigCard(DB, '__top__') : '';

    const paperHeaderHtml = `
      <div class="card" style="margin-bottom:12px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
          <div>
            <h2 style="font-family:var(--font-serif);font-size:17px;">${esc(activePaper.title)}</h2>
            <p style="font-size:12.5px;color:var(--text-2);margin-top:3px;">${esc(activePaper.description)}</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-sm" id="ex-go-big-nb">📓 打开全局大错题本 (${DB.getAllErrorNotes().length})</button>
            <button class="btn btn-sm ${activeAi.isLiveReady ? 'btn-violet' : 'btn-nlm-quick'}" id="ex-toggle-api">🔌 ${activeAi.isLiveReady ? `已接入 ${esc(activeAi.badgeText)}` : '接入 Gemini / DeepSeek'}</button>
            <button class="btn btn-sm" id="ex-reset-paper">🔄 重做本卷</button>
            ${activePaper.isCustom ? `<button class="btn btn-sm" id="ex-del-paper" style="color:var(--accent);">🗑️ 删除此导入卷</button>` : ''}
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px;padding-top:10px;border-top:1px solid var(--border);">
          <div class="seg-control">
            <button class="seg-btn ${state.paperFilter === 'all' ? 'active' : ''}" data-pfilter="all">全部选择题 (${activePaper.questions.length})</button>
            <button class="seg-btn ${state.paperFilter === 'wrong' ? 'active' : ''}" data-pfilter="wrong">❌ 本卷错题本 (${wrongQuestions.length})</button>
            <button class="seg-btn ${state.paperFilter === 'noted' ? 'active' : ''}" data-pfilter="noted">📝 已沉淀笔记 (${notedQuestions.length})</button>
          </div>
          <span class="hint" style="margin:0;">💡 答错自动收录进本卷错题本 & 全局大错题笔记本，点击每题下方可向 AI 追问并打多维标签</span>
        </div>
      </div>
    `;

    const questionsHtml = shownQuestions.length ? shownQuestions.map((q) => {
      const att = attempts[q.id];
      const errNote = errMap[q.id];
      const tags = errNote?.tags || q.tags || {};
      const answered = Boolean(att);
      const userChoice = att?.choice || errNote?.userChoice || '';

      return `
        <article class="card ex-q-card ${answered ? (att.isCorrect ? 'q-right' : 'q-wrong') : ''}" data-exam-qid="${esc(q.id)}">
          <div class="ex-q-head">
            <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;">
              <span class="ex-q-no">第 ${q.no} 题</span>
              ${tags.era ? `<span class="tag" style="background:var(--navy-soft);color:var(--navy);">${esc(tags.era)}</span>` : ''}
              ${tags.region ? `<span class="tag" style="background:var(--bg-subtle);color:var(--text-2);border:1px solid var(--border);">${esc(tags.region)}</span>` : ''}
              ${tags.dimension ? `<span class="tag" style="background:var(--emerald-soft);color:var(--emerald);">${esc(tags.dimension)}</span>` : ''}
              ${tags.textbook ? `<span class="tag" style="background:var(--amber-soft);color:var(--amber);">${esc(tags.textbook)}</span>` : ''}
              ${(tags.topics || []).map((tp) => `<span class="tag" style="background:var(--violet-soft);color:var(--violet);">${esc(tp)}</span>`).join('')}
            </div>
            <div>
              ${answered
                ? (att.isCorrect
                  ? `<span class="tag" style="background:var(--emerald-soft);color:var(--emerald);">✅ 答对（选 ${att.choice}）</span>`
                  : `<span class="tag" style="background:var(--accent-soft);color:var(--accent);">❌ 错选 ${att.choice} · 正解 ${q.answer}</span>`)
                : `<span class="tag" style="background:var(--bg-subtle);color:var(--text-muted);">未作答</span>`}
            </div>
          </div>

          <div class="ex-q-stem">${esc(q.stem)}</div>

          <div class="ex-q-opts">
            ${['A', 'B', 'C', 'D'].filter((k) => q.options && q.options[k]).map((k) => {
              let cls = 'quiz-opt ex-opt';
              if (answered) {
                if (k === q.answer) cls += ' correct';
                else if (k === att.choice && !att.isCorrect) cls += ' wrong';
              }
              return `<button class="${cls}" data-pick-opt="${k}" data-pick-qid="${esc(q.id)}"><strong>${k}.</strong> ${esc(q.options[k])}</button>`;
            }).join('')}
          </div>

          ${answered || errNote ? `
            <div class="ex-q-explain">
              <div style="font-weight:700;color:var(--navy);margin-bottom:4px;">📖 参考答案：${esc(q.answer)} · 课本标准总析</div>
              <p style="font-size:12.5px;color:var(--text-2);line-height:1.6;">${esc(q.analysis)}</p>
              ${q.distractors && Object.keys(q.distractors).length ? `
                <div class="ex-distractor-list">
                  ${['A', 'B', 'C', 'D'].filter((k) => q.distractors[k]).map((k) => `
                    <div class="${k === q.answer ? 'is-ans' : (k === userChoice ? 'is-user-wrong' : '')}">
                      <strong>${k} 项：</strong>${esc(q.distractors[k])}
                    </div>
                  `).join('')}
                </div>
              ` : ''}
            </div>
          ` : ''}

          ${renderAiAndNoteBlock(activePaper, q, userChoice, DB)}
        </article>
      `;
    }).join('') : `
      <div class="card" style="text-align:center;padding:36px 20px;color:var(--text-muted);">
        <div style="font-size:26px;margin-bottom:6px;">✨</div>
        <strong>${state.paperFilter === 'wrong' ? '本套试卷目前还没有错题（太棒了！可以先切换到全部选择题作答）' : '本套试卷下暂无已记笔记的题目'}</strong>
      </div>
    `;

    return paperCardsHtml + apiConfigHtml + paperHeaderHtml + `<div class="ex-q-list">${questionsHtml}</div>`;
  }

  function renderDrillSubTab(DB) {
    if (!state.drillQuestion) state.drillQuestion = generateDrillQuestion(state.drillMode);
    const q = state.drillQuestion;
    const drillPaper = { id: 'chrono_drill', title: '时空共振随机自测库', regionTag: '时空共振自测' };
    const pickedKey = state.drillSelectedIdx !== null ? q.rawOptions[state.drillSelectedIdx]?.key : '';

    return `
      <div class="quiz-box" style="max-width:920px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
          <div class="seg-control">
            <button class="seg-btn ${state.drillMode === 'sync_match' ? 'active' : ''}" data-qmode="sync_match">🔗 同年/同时期跨区配对</button>
            <button class="seg-btn ${state.drillMode === 'chrono_order' ? 'active' : ''}" data-qmode="chrono_order">⏳ 中外混排时序题</button>
            <button class="seg-btn ${state.drillMode === 'darkhorse_drill' ? 'active' : ''}" data-qmode="darkhorse_drill">🟣 课本冷门黑马排雷</button>
          </div>
          <span class="tag" style="background:var(--navy-soft);color:var(--navy);">本轮：${state.drillScore}/${state.drillTotal} (${state.drillTotal ? Math.round((state.drillScore / state.drillTotal) * 100) : 0}%)</span>
        </div>

        <div class="tag" style="background:var(--accent-soft);color:var(--accent);margin-bottom:8px;">${esc(q.type)}</div>
        <div style="font-size:15.5px;font-weight:700;white-space:pre-wrap;line-height:1.65;">${esc(q.stem)}</div>

        <div class="quiz-options">
          ${q.rawOptions.map((opt, idx) => {
            let cls = 'quiz-opt';
            if (state.drillSelectedIdx !== null) {
              if (opt.isCorrect) cls += ' correct';
              else if (idx === state.drillSelectedIdx) cls += ' wrong';
            }
            return `<button class="${cls}" data-drill-opt="${idx}" ${state.drillSelectedIdx !== null ? 'disabled' : ''}>${opt.key}. ${esc(opt.label)}</button>`;
          }).join('')}
        </div>

        ${state.drillSelectedIdx !== null ? `
          <div class="ex-q-explain" style="margin-bottom:10px;">
            <div style="font-weight:700;margin-bottom:5px;color:${q.rawOptions[state.drillSelectedIdx].isCorrect ? 'var(--emerald)' : 'var(--accent)'};">
              ${q.rawOptions[state.drillSelectedIdx].isCorrect ? '✅ 回答正确！时空定位非常精准' : '❌ 存在时空错位！已自动同步收录至「📓 多维大错题笔记本」'}
            </div>
            <div style="white-space:pre-wrap;font-size:13px;line-height:1.65;color:var(--text-2);">${esc(q.analysis)}</div>
            <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" id="drill-next-btn">下一题 →</button>
              <button class="btn btn-sm" id="drill-go-nb">📓 去大错题本复盘</button>
            </div>
          </div>
          ${renderAiAndNoteBlock(drillPaper, q, pickedKey, DB)}
        ` : ''}
      </div>
    `;
  }

  function renderImportSubTab() {
    return `
      <div class="card" style="max-width:920px;margin:0 auto;">
        <h2 style="font-family:var(--font-serif);font-size:17px;margin-bottom:6px;">📥 后期批量投喂真题：导入新历史套卷（自动独立建卷与错题本）</h2>
        <p style="font-size:13px;color:var(--text-2);line-height:1.6;margin-bottom:10px;">
          以后你有任何新的高考真题或模拟卷（PDF / Word / 图片 / 纯文本），只需先点击下方按钮复制<strong>「真题拆卷规范提示词」</strong>，和试卷一起发给 AI，把生成的标准 JSON 粘贴进下方即可一键永久入库！
        </p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <button class="btn btn-violet btn-sm" id="imp-copy-prompt">📋 复制「真题转套卷 JSON」优化提示词</button>
          <button class="btn btn-sm" id="imp-fill-sample">🧪 填入 1 道示例套卷 JSON 测试体验</button>
        </div>
        <textarea id="imp-json-in" rows="12" style="width:100%;padding:10px;border:1px solid var(--border-strong);border-radius:10px;background:var(--bg-subtle);color:var(--text);font-family:var(--font-mono);font-size:12px;" placeholder='粘贴 AI 解析生成的套卷 JSON，例如：{"title":"2025年广东一模历史选择题","year":2025,"regionTag":"广东卷","questions":[...]}'></textarea>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
          <button class="btn btn-primary" id="imp-submit-paper">✅ 解析并入库为新套卷</button>
        </div>
      </div>
    `;
  }

  function render(container, app) {
    const DB = window.HistoryDB;
    const papers = DB.getAllPapers();
    const totalQ = papers.reduce((a, p) => a + p.questions.length, 0);
    const errCount = DB.getAllErrorNotes().length;

    app.setTopbar('真题套卷与时空自测', `${papers.length} 套真题卷 (${totalQ} 题) · 大错题本 ${errCount} 条`);

    const navHtml = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
        <div class="seg-control">
          <button class="seg-btn ${state.subTab === 'papers' ? 'active' : ''}" data-qsub="papers">📄 真题套卷库 & 本卷错题本 (${papers.length}套)</button>
          <button class="seg-btn ${state.subTab === 'drill' ? 'active' : ''}" data-qsub="drill">⚡ 时空共振随机自测</button>
          <button class="seg-btn ${state.subTab === 'import' ? 'active' : ''}" data-qsub="import">📥 导入新真题套卷</button>
        </div>
        <button class="btn btn-sm btn-hide-kp" id="qz-open-big-nb">📓 进入多维大错题笔记本 (${errCount})</button>
      </div>
    `;

    let bodyHtml = '';
    if (state.subTab === 'papers') bodyHtml = renderPapersSubTab(container, app, DB);
    else if (state.subTab === 'drill') bodyHtml = renderDrillSubTab(DB);
    else bodyHtml = renderImportSubTab();

    container.innerHTML = navHtml + bodyHtml;
    bindEvents(container, app, DB);
  }

  function findActiveContextQuestion(qid, DB) {
    if (state.subTab === 'drill' && state.drillQuestion && state.drillQuestion.id === qid) {
      const pickedKey = state.drillSelectedIdx !== null ? state.drillQuestion.rawOptions[state.drillSelectedIdx]?.key : '';
      return {
        paper: { id: 'chrono_drill', title: '时空共振随机自测库', regionTag: '时空共振自测' },
        question: state.drillQuestion,
        userChoice: pickedKey
      };
    }
    for (const p of DB.getAllPapers()) {
      const q = p.questions.find((x) => x.id === qid);
      if (q) {
        const att = DB.getExamAttempts()[qid];
        return { paper: p, question: q, userChoice: att?.choice || DB.getErrorNote(qid)?.userChoice || '' };
      }
    }
    return null;
  }

  function bindEvents(container, app, DB) {
    container.querySelectorAll('[data-qsub]').forEach((b) => {
      b.onclick = () => { state.subTab = b.dataset.qsub; app.rerender(); };
    });

    const goNb = container.querySelector('#qz-open-big-nb');
    if (goNb) goNb.onclick = () => app.switchView('errorbook');
    const goNb2 = container.querySelector('#ex-go-big-nb');
    if (goNb2) goNb2.onclick = () => app.switchView('errorbook');
    const goNb3 = container.querySelector('#drill-go-nb');
    if (goNb3) goNb3.onclick = () => app.switchView('errorbook');

    // Papers selection & filtering
    container.querySelectorAll('[data-select-paper]').forEach((b) => {
      b.onclick = () => { state.activePaperId = b.dataset.selectPaper; state.paperFilter = 'all'; app.rerender(); };
    });
    container.querySelectorAll('[data-pfilter]').forEach((b) => {
      b.onclick = () => { state.paperFilter = b.dataset.pfilter; app.rerender(); };
    });

    const resetP = container.querySelector('#ex-reset-paper');
    if (resetP) resetP.onclick = () => { DB.clearPaperAttempts(state.activePaperId); app.toast('🔄 已清空本卷作答记录（已沉淀的错题笔记安全保留）'); app.rerender(); };

    const delP = container.querySelector('#ex-del-paper');
    if (delP) delP.onclick = () => { DB.deleteCustomPaper(state.activePaperId); state.activePaperId = ''; app.toast('🗑️ 已移除该导入套卷'); app.rerender(); };

    // Gemini / DeepSeek AI Config Panel Bindings (works both at paper top and inline inside any question!)
    const togApi = container.querySelector('#ex-toggle-api');
    if (togApi) togApi.onclick = () => {
      if (state.inlineConfigQid === '__top__') {
        state.inlineConfigQid = null;
      } else {
        const curP = DB.getAiApiConfig().activeProvider;
        state.configTab = curP === 'local' ? 'deepseek' : curP;
        state.apiTestState = null;
        state.inlineConfigQid = '__top__';
      }
      app.rerender();
    };
    container.querySelectorAll('[data-open-inline-cfg]').forEach((b) => {
      b.onclick = () => {
        const qid = b.dataset.openInlineCfg;
        if (state.inlineConfigQid === qid) {
          state.inlineConfigQid = null;
        } else {
          const curP = DB.getAiApiConfig().activeProvider;
          state.configTab = curP === 'local' ? 'deepseek' : curP;
          state.apiTestState = null;
          state.inlineConfigQid = qid;
        }
        app.rerender();
      };
    });
    container.querySelectorAll('[data-close-ai-cfg]').forEach((b) => {
      b.onclick = () => { state.inlineConfigQid = null; state.apiTestState = null; app.rerender(); };
    });
    container.querySelectorAll('[data-cfg-tab]').forEach((b) => {
      b.onclick = () => { state.configTab = b.dataset.cfgTab; state.apiTestState = null; app.rerender(); };
    });
    const eyeBtn = container.querySelector('#aicfg-toggle-eye');
    if (eyeBtn) eyeBtn.onclick = () => { state.showKeyPlain = !state.showKeyPlain; app.rerender(); };
    const mdlSel = container.querySelector('#aicfg-model-sel');
    if (mdlSel) mdlSel.onchange = () => {
      const inp = container.querySelector('#aicfg-model');
      if (!inp) return;
      if (mdlSel.value === '__custom__') {
        inp.style.display = 'block';
        inp.focus();
      } else {
        inp.style.display = 'none';
        inp.value = mdlSel.value;
      }
    };

    function readInlineCfgForm(provider) {
      const presets = DB.AI_PROVIDER_PRESETS;
      const preset = presets[provider] || {};
      const selVal = container.querySelector('#aicfg-model-sel')?.value;
      const inpModel = (container.querySelector('#aicfg-model')?.value || '').trim();
      const model = (selVal && selVal !== '__custom__') ? selVal : (inpModel || preset.defaultModel || '');
      return {
        apiKey: (container.querySelector('#aicfg-key')?.value || '').trim(),
        model,
        endpoint: (container.querySelector('#aicfg-ep')?.value || '').trim() || preset.defaultEndpoint || '',
        proxyUrl: (container.querySelector('#aicfg-proxy')?.value || '').trim()
      };
    }

    const testBtn = container.querySelector('#aicfg-test');
    if (testBtn) testBtn.onclick = async () => {
      const provider = testBtn.dataset.testProvider;
      const formCfg = readInlineCfgForm(provider);
      state.apiTestState = { status: 'loading', msg: `⏳ 正在探测 ${DB.AI_PROVIDER_PRESETS[provider]?.short || provider} (${formCfg.model}) 连通性…` };
      app.rerender();
      try {
        const r = await DB.testAiProviderConnection(provider, formCfg);
        state.apiTestState = { status: 'ok', msg: `✅ 连通成功（${r.model}）！模型回复：「${r.text.slice(0, 60)}」` };
      } catch (err) {
        state.apiTestState = { status: 'err', msg: `❌ 连通失败：${err.message}` };
      }
      app.rerender();
    };

    container.querySelectorAll('[data-save-ai-cfg]').forEach((b) => {
      b.onclick = () => {
        const provider = b.dataset.saveAiCfg;
        if (provider === 'local') {
          DB.saveAiApiConfig({ activeProvider: 'local' });
          state.inlineConfigQid = null;
          state.apiTestState = null;
          app.toast('🧭 已切换为免 Key 本地统编课本精讲引擎');
          app.rerender();
          return;
        }
        const formCfg = readInlineCfgForm(provider);
        DB.saveAiApiConfig({
          activeProvider: provider,
          providers: { [provider]: formCfg }
        });
        state.inlineConfigQid = null;
        state.apiTestState = null;
        app.toast(`✅ 已保存并启用 ${DB.AI_PROVIDER_PRESETS[provider].short} (${formCfg.model})，直接在题下窗口对话吧！`);
        app.rerender();
      };
    });

    // Quick provider switch pills inside question chat header
    container.querySelectorAll('[data-quick-prov]').forEach((b) => {
      b.onclick = () => {
        const p = b.dataset.quickProv;
        const qid = b.dataset.provQid;
        if (p === 'local') {
          DB.saveAiApiConfig({ activeProvider: 'local' });
          state.inlineConfigQid = null;
          delete state.aiError[qid];
          app.toast('🧭 已切换为本地课本引擎');
          app.rerender();
          return;
        }
        const cur = DB.getAiApiConfig();
        if (cur.providers[p]?.apiKey) {
          DB.saveAiApiConfig({ activeProvider: p });
          state.inlineConfigQid = null;
          delete state.aiError[qid];
          app.toast(`✅ 已切换至 ${DB.AI_PROVIDER_PRESETS[p].short} (${cur.providers[p].model}) 实时对话！`);
          app.rerender();
        } else {
          state.configTab = p;
          state.apiTestState = null;
          state.inlineConfigQid = qid;
          app.toast(`请输入你的 ${DB.AI_PROVIDER_PRESETS[p].short} API Key 即可开启直连对话`);
          app.rerender();
        }
      };
    });

    // Picking an option on a real-exam paper question
    container.querySelectorAll('[data-pick-opt]').forEach((b) => {
      b.onclick = () => {
        const qid = b.dataset.pickQid;
        const choice = b.dataset.pickOpt;
        const ctx = findActiveContextQuestion(qid, DB);
        if (!ctx) return;
        const { isCorrect } = DB.recordExamAttempt(ctx.paper, ctx.question, choice);
        if (!isCorrect) {
          state.openAiPanelIds[qid] = true;
          app.toast('❌ 已自动记入本卷错题本 & 大错题本，可在题下直接向 AI 追问！');
        } else {
          app.toast('✅ 回答正确！');
        }
        app.rerender();
      };
    });

    // Shared AI Q&A and Note Precipitation Bindings
    container.querySelectorAll('[data-toggle-ai]').forEach((b) => {
      b.onclick = () => { const id = b.dataset.toggleAi; state.openAiPanelIds[id] = !state.openAiPanelIds[id]; app.rerender(); };
    });
    container.querySelectorAll('[data-toggle-enote]').forEach((b) => {
      b.onclick = () => { const id = b.dataset.toggleEnote; state.openNoteEditorIds[id] = !state.openNoteEditorIds[id]; app.rerender(); };
    });
    container.querySelectorAll('[data-bookmark-err]').forEach((b) => {
      b.onclick = () => {
        const ctx = findActiveContextQuestion(b.dataset.bookmarkErr, DB);
        if (!ctx) return;
        DB.upsertErrorNoteFromQuestion(ctx.paper, ctx.question, { userChoice: ctx.userChoice });
        state.openNoteEditorIds[ctx.question.id] = true;
        app.toast('📌 已收入全局大错题本，可补充笔记与多维标签！');
        app.rerender();
      };
    });

    function scrollThreadBottom(qid) {
      requestAnimationFrame(() => {
        const box = document.querySelector(`[data-chat-thread="${qid}"]`);
        if (box) box.scrollTop = box.scrollHeight;
      });
    }

    async function runAskAi(qid, qText, forceLocal = false) {
      const ctx = findActiveContextQuestion(qid, DB);
      if (!ctx || state.sendingQid[qid]) return;
      const askStr = (qText || '').trim() || '请帮我彻底讲透本题错因、课本时空锚点与避坑口诀';
      const activeAi = DB.getActiveAiInfo();

      // If user chose Gemini/DeepSeek without a Key, guide them straight to inline Key box
      if (!forceLocal && activeAi.provider !== 'local' && !activeAi.apiKey) {
        state.configTab = activeAi.provider;
        state.inlineConfigQid = qid;
        state.aiError[qid] = { msg: `请先填写 ${activeAi.preset.short} API Key（或点下方改用本地课本库）`, lastQ: askStr };
        app.rerender();
        return;
      }

      const prevHistory = DB.getQuestionChat(qid);
      if (!forceLocal) {
        DB.appendQuestionChat(qid, { role: 'user', text: askStr });
        if (DB.logAiQuestion) DB.logAiQuestion(ctx.paper, ctx.question, ctx.userChoice, askStr);
      }
      delete state.aiError[qid];
      state.sendingQid[qid] = true;
      app.rerender();
      scrollThreadBottom(qid);

      try {
        let res;
        if (forceLocal) {
          res = {
            provider: 'local',
            model: 'local-pep-217',
            reasoning: '',
            text: DB.generateGroundedLocalAnswer(ctx.question, ctx.userChoice, askStr)
          };
        } else {
          res = await DB.chatWithQuestionAi(ctx.paper.title, ctx.question, ctx.userChoice, prevHistory, askStr);
        }
        DB.appendQuestionChat(qid, {
          role: 'assistant',
          text: res.text,
          reasoning: res.reasoning || '',
          provider: res.provider,
          model: res.model
        });
      } catch (err) {
        state.aiError[qid] = { msg: err.message, lastQ: askStr };
      } finally {
        state.sendingQid[qid] = false;
        app.rerender();
        scrollThreadBottom(qid);
      }
    }

    container.querySelectorAll('[data-quick-ask]').forEach((b) => {
      b.onclick = () => runAskAi(b.dataset.quickAsk, b.dataset.qtxt);
    });
    container.querySelectorAll('[data-send-ai]').forEach((b) => {
      b.onclick = () => {
        const qid = b.dataset.sendAi;
        const inp = container.querySelector(`[data-ai-input="${qid}"]`);
        const val = inp ? inp.value : '';
        if (inp) inp.value = '';
        runAskAi(qid, val);
      };
    });
    container.querySelectorAll('[data-ai-input]').forEach((inp) => {
      inp.onkeydown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          const qid = inp.dataset.aiInput;
          const val = inp.value;
          inp.value = '';
          runAskAi(qid, val);
        }
      };
    });
    container.querySelectorAll('[data-fallback-local]').forEach((b) => {
      b.onclick = () => {
        const qid = b.dataset.fallbackLocal;
        const lastQ = state.aiError[qid]?.lastQ || '请帮我彻底讲透本题错因与时空锚点';
        runAskAi(qid, lastQ, true);
      };
    });
    container.querySelectorAll('[data-clear-chat]').forEach((b) => {
      b.onclick = () => {
        const qid = b.dataset.clearChat;
        DB.clearQuestionChat(qid);
        delete state.aiError[qid];
        app.toast('🧹 已清空本题当前对话窗口（已沉淀的错题笔记不受影响）');
        app.rerender();
      };
    });
    container.querySelectorAll('[data-copy-ai-prompt]').forEach((b) => {
      b.onclick = () => {
        const ctx = findActiveContextQuestion(b.dataset.copyAiPrompt, DB);
        if (!ctx) return;
        const inp = container.querySelector(`[data-ai-input="${ctx.question.id}"]`);
        const prompt = DB.buildQuestionAiPrompt(ctx.paper.title, ctx.question, ctx.userChoice, inp ? inp.value : '');
        app.copyText(prompt, '已复制携带题干/选项/时间轴上下文的精准提问词，直接粘进 NotebookLM 即可！');
      };
    });

    // Precipitate a single AI message into本题笔记 & 大错题笔记本
    container.querySelectorAll('[data-precipitate-msg]').forEach((b) => {
      b.onclick = () => {
        const qid = b.dataset.precipitateMsg;
        const idx = Number(b.dataset.msgIdx);
        const msgs = DB.getQuestionChat(qid);
        const aiMsg = msgs[idx];
        const ctx = findActiveContextQuestion(qid, DB);
        if (!aiMsg || !ctx) return;
        let pairQ = '题下 AI 追问';
        for (let i = idx - 1; i >= 0; i--) {
          if (msgs[i].role === 'user') { pairQ = msgs[i].text; break; }
        }
        const prev = DB.getErrorNote(qid);
        const cleanReply = aiMsg.text.replace(/\n> 💡[\s\S]*$/, '').trim();
        const provLabel = aiMsg.provider === 'gemini' ? 'Gemini' : aiMsg.provider === 'deepseek' ? 'DeepSeek' : 'AI';
        const snippet = `【${provLabel} 追问沉淀：${pairQ}】\n${cleanReply}`;
        const appendedBody = prev?.noteBody ? `${prev.noteBody}\n\n---\n${snippet}` : snippet;
        const qaEntry = { q: pairQ, a: aiMsg.text, mode: aiMsg.provider, time: new Date().toLocaleString('zh-CN') };
        DB.upsertErrorNoteFromQuestion(ctx.paper, ctx.question, {
          userChoice: ctx.userChoice,
          noteBody: appendedBody,
          qaHistory: [qaEntry, ...(prev?.qaHistory || [])]
        });
        state.openNoteEditorIds[qid] = true;
        app.toast('📌 已将此条 AI 回复沉淀至本题下方笔记，并同步写入「📓 多维大错题笔记本」！');
        app.rerender();
      };
    });

    // Precipitate entire multi-turn chat thread into本题笔记 & 大错题笔记本
    container.querySelectorAll('[data-precipitate-all]').forEach((b) => {
      b.onclick = () => {
        const qid = b.dataset.precipitateAll;
        const msgs = DB.getQuestionChat(qid);
        const ctx = findActiveContextQuestion(qid, DB);
        if (!msgs.length || !ctx) return;
        const lines = msgs.map((m) => {
          const clean = m.text.replace(/\n> 💡[\s\S]*$/, '').trim();
          if (m.role === 'user') return `**问：** ${clean}`;
          const tag = m.provider === 'gemini' ? 'Gemini' : m.provider === 'deepseek' ? 'DeepSeek' : '本地课本库';
          return `**答（${tag}）：**\n${clean}`;
        });
        const prev = DB.getErrorNote(qid);
        const block = `【题下多轮 AI 对话沉淀（共 ${msgs.length} 条）】\n` + lines.join('\n\n');
        const appendedBody = prev?.noteBody ? `${prev.noteBody}\n\n---\n${block}` : block;
        const qaEntry = { q: `多轮对话归档 (${msgs.length} 条)`, a: block, mode: 'multi_turn', time: new Date().toLocaleString('zh-CN') };
        DB.upsertErrorNoteFromQuestion(ctx.paper, ctx.question, {
          userChoice: ctx.userChoice,
          noteBody: appendedBody,
          qaHistory: [qaEntry, ...(prev?.qaHistory || [])]
        });
        state.openNoteEditorIds[qid] = true;
        app.toast('📌 已将整段多轮对话沉淀至本题笔记，并同步至「📓 多维大错题笔记本」！');
        app.rerender();
      };
    });

    // Save external AI / NotebookLM pasted reply directly into note
    container.querySelectorAll('[data-save-ext-ai]').forEach((b) => {
      b.onclick = () => {
        const qid = b.dataset.saveExtAi;
        const ta = container.querySelector(`[data-ext-ai-box="${qid}"]`);
        const txt = (ta?.value || '').trim();
        if (!txt) { app.toast('请先粘贴 NotebookLM 或外部 AI 的回答'); return; }
        const ctx = findActiveContextQuestion(qid, DB);
        if (!ctx) return;
        const prev = DB.getErrorNote(qid);
        const qaEntry = { q: 'NotebookLM / 外部 AI 深度追问', a: txt, mode: 'external_nlm', time: new Date().toLocaleString('zh-CN') };
        const appendedBody = prev?.noteBody ? `${prev.noteBody}\n\n---\n【NotebookLM / 外部AI沉淀】\n${txt}` : `【NotebookLM / 外部AI沉淀】\n${txt}`;
        DB.upsertErrorNoteFromQuestion(ctx.paper, ctx.question, {
          userChoice: ctx.userChoice,
          noteBody: appendedBody,
          qaHistory: [qaEntry, ...(prev?.qaHistory || [])]
        });
        state.openNoteEditorIds[qid] = true;
        app.toast('📌 外部 AI 解答已沉淀至本题与大错题本！');
        app.rerender();
      };
    });

    // Save edited note + multi-dimension tags
    container.querySelectorAll('[data-save-enote]').forEach((b) => {
      b.onclick = () => {
        const qid = b.dataset.saveEnote;
        const ctx = findActiveContextQuestion(qid, DB);
        if (!ctx) return;
        const body = container.querySelector(`[data-enote-body="${qid}"]`)?.value.trim() || '';
        const era = container.querySelector(`[data-etag-era="${qid}"]`)?.value;
        const region = container.querySelector(`[data-etag-region="${qid}"]`)?.value;
        const dimension = container.querySelector(`[data-etag-dim="${qid}"]`)?.value;
        const textbook = container.querySelector(`[data-etag-tb="${qid}"]`)?.value;
        const mastery = container.querySelector(`[data-etag-mastery="${qid}"]`)?.value || 'todo';
        const topicsRaw = container.querySelector(`[data-etag-topics="${qid}"]`)?.value || '';
        const topics = topicsRaw.split(/[\s,，;；]+/).filter(Boolean).map((t) => (t.startsWith('#') ? t : `#${t}`));
        const errorTypes = [...container.querySelectorAll(`[data-etag-err="${qid}"]:checked`)].map((c) => c.value);

        DB.upsertErrorNoteFromQuestion(ctx.paper, ctx.question, {
          userChoice: ctx.userChoice,
          noteBody: body,
          mastery,
          tags: { era, region, dimension, textbook, errorTypes, topics }
        });
        state.openNoteEditorIds[qid] = false;
        app.toast('💾 笔记与多维标签已双向同步（本题下方 + 大错题笔记本）！');
        app.rerender();
      };
    });

    // Open linked timeline event drawer
    container.querySelectorAll('[data-open-ev]').forEach((b) => {
      b.onclick = () => app.openEventDrawer(b.dataset.openEv);
    });

    // Chrono Drill Bindings
    container.querySelectorAll('[data-qmode]').forEach((b) => {
      b.onclick = () => {
        state.drillMode = b.dataset.qmode;
        state.drillSelectedIdx = null;
        state.drillQuestion = generateDrillQuestion(state.drillMode);
        app.rerender();
      };
    });
    container.querySelectorAll('[data-drill-opt]').forEach((b) => {
      b.onclick = () => {
        const idx = Number(b.dataset.drillOpt);
        state.drillSelectedIdx = idx;
        state.drillTotal += 1;
        const q = state.drillQuestion;
        const picked = q.rawOptions[idx];
        if (picked.isCorrect) {
          state.drillScore += 1;
        } else {
          const drillPaper = { id: 'chrono_drill', title: '时空共振随机自测库', regionTag: '时空共振自测' };
          DB.upsertErrorNoteFromQuestion(drillPaper, q, { userChoice: picked.key });
          state.openAiPanelIds[q.id] = true;
        }
        app.rerender();
      };
    });
    const nextDrill = container.querySelector('#drill-next-btn');
    if (nextDrill) {
      nextDrill.onclick = () => {
        state.drillSelectedIdx = null;
        state.drillQuestion = generateDrillQuestion(state.drillMode);
        app.rerender();
      };
    }

    // Import new exam paper JSON bindings
    const impCopy = container.querySelector('#imp-copy-prompt');
    if (impCopy) impCopy.onclick = () => app.copyText(IMPORT_PAPER_PROMPT, '已复制「真题转套卷 JSON」提示词！把试卷发给 AI 即可生成标准 JSON');
    const impSample = container.querySelector('#imp-fill-sample');
    if (impSample) impSample.onclick = () => {
      const box = container.querySelector('#imp-json-in');
      if (box) {
        box.value = JSON.stringify({
          id: 'paper_sample_2025_custom',
          title: '2025年自定义导入模考精选卷（示例）',
          year: 2025,
          regionTag: '自导入真题卷',
          difficulty: '模考攻坚',
          description: '演示如何把任意外部真题套卷一键导入并生成独立套卷错题本。',
          questions: [{
            id: 'cust_q1',
            no: 1,
            stem: '1816年英国制定法案正式实行金本位制，此后主要资本主义国家先后采用，形成了以英镑为中心的国际金本位货币制度。这一制度确立的主要历史条件是（ ）',
            options: {
              A: '布雷顿森林体系确立了英镑与黄金的双挂钩机制',
              B: '英国工业革命推进与资本主义世界市场不断扩大',
              C: '欧洲联盟正式成立并统一了西欧金融结算标准',
              D: '二战后马歇尔计划向欧洲注入了大量黄金储备'
            },
            answer: 'B',
            analysis: '依据选必1第15课：随着资本主义世界市场不断扩大、国际货币结算日益频繁，率先开展工业革命成为世界工厂的英国于1816年确立金本位制。',
            distractors: {
              A: '时空与概念错位：布雷顿森林体系确立于1944年且以美元为中心。',
              B: '正确！准确对应选必1第15课国际金本位制形成的根本经济背景。',
              C: '时空错位：欧盟成立于1993年。',
              D: '时空错位：马歇尔计划实施于1947年二战后。'
            },
            yearAnchor: 1816,
            linkedEventIds: ['wd_gold_standard_1816', 'wd_ind_rev1_1765'],
            tags: { era: '世界近代', region: '西欧', dimension: '经济与社会', textbook: '选必1', errorTypes: ['时空错位', '冷门黑马漏记'], topics: ['#世界货币体系', '#金本位制'] }
          }]
        }, null, 2);
      }
    };
    const impSubmit = container.querySelector('#imp-submit-paper');
    if (impSubmit) impSubmit.onclick = () => {
      const raw = (container.querySelector('#imp-json-in')?.value || '').trim();
      if (!raw) { app.toast('请先粘贴套卷 JSON 内容'); return; }
      try {
        const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
        const parsed = JSON.parse(cleaned);
        const imported = DB.importExamPaper(parsed);
        state.activePaperId = imported.id;
        state.subTab = 'papers';
        state.paperFilter = 'all';
        app.toast(`✅ 已成功入库《${imported.title}》（共 ${imported.questions.length} 题）！`);
        app.rerender();
      } catch (err) {
        app.toast(`导入失败：${err.message}`);
      }
    };
  }

  window.HistoryQuizView = { render, jumpToPaperQuestion, IMPORT_PAPER_PROMPT };
})();
