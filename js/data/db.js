/* 史纬 · ChronoAtlas — 核心数据索引、任意组合筛选器、同年共振引擎与个人学习档案持久化 */
(function () {
  const CUSTOM_EVENTS_KEY = 'chronoatlas_custom_events_v1';
  const OVERRIDES_KEY = 'chronoatlas_event_overrides_v1';
  const DELETED_IDS_KEY = 'chronoatlas_deleted_ids_v1';
  const NOTES_KEY = 'chronoatlas_notes_v1';
  const WRONG_QUIZ_KEY = 'chronoatlas_wrong_quiz_v1';
  const NLM_URL_KEY = 'chronoatlas_nlm_url_v1';
  const CUSTOM_PAPERS_KEY = 'chronoatlas_custom_papers_v1';
  const EXAM_ATTEMPTS_KEY = 'chronoatlas_exam_attempts_v1';
  const ERROR_NOTES_KEY = 'chronoatlas_error_notes_v1';
  const AI_API_CFG_KEY = 'chronoatlas_ai_api_cfg_v2';
  const LEGACY_AI_CFG_KEY = 'chronoatlas_ai_api_cfg_v1';
  const QUESTION_CHATS_KEY = 'chronoatlas_question_chats_v1';
  const AI_ASK_LOG_KEY = 'chronoatlas_ai_ask_log_v1';
  const AI_DIAGNOSES_KEY = 'chronoatlas_ai_diagnoses_v1';
  const STUDY_GUIDES_KEY = 'chronoatlas_study_guides_v1';

  const DAY_MS = 24 * 60 * 60 * 1000;
  // 艾宾浩斯遗忘曲线阶梯：Stage 0 首轮巩固(今日) → +1天 → +2天 → +4天 → +7天 → +15天 → 毕业斩杀
  const SRS_INTERVALS_DAYS = [0, 1, 2, 4, 7, 15];
  const SRS_STAGE_LABELS = [
    '首轮巩固（今日）',
    '第1轮（+1天）',
    '第2轮（+2天）',
    '第3轮（+4天）',
    '第4轮（+7天）',
    '终极巩固（+15天）',
    '🏆 已斩杀毕业'
  ];

  const AI_PROVIDER_PRESETS = {
    xai: {
      id: 'xai',
      label: '⚡ xAI Grok（api.x.ai 官方直连）',
      short: 'Grok',
      defaultEndpoint: 'https://api.x.ai/v1',
      defaultModel: 'grok-4',
      models: [
        { id: 'grok-4', label: 'grok-4（旗舰推理与跨文明史料分析）' },
        { id: 'grok-3-mini', label: 'grok-3-mini（高性价比快速答疑）' },
        { id: 'grok-3', label: 'grok-3（通用历史推演）' }
      ],
      keyPlaceholder: 'xai-xxxxxxxxxxxxxxxxxxxxxxxx',
      keyHelpUrl: 'https://console.x.ai/',
      keyHelpText: 'xAI Console 获取 API Key（仅保存在当前浏览器）'
    },
    deepseek: {
      id: 'deepseek',
      label: '🐳 DeepSeek（官方直连·国内免代理）',
      short: 'DeepSeek',
      defaultEndpoint: 'https://api.deepseek.com',
      defaultModel: 'deepseek-chat',
      models: [
        { id: 'deepseek-chat', label: 'deepseek-chat（V3 · 速度快，日常答疑推荐）' },
        { id: 'deepseek-reasoner', label: 'deepseek-reasoner（R1 · 深度推理，拆解难题）' }
      ],
      keyPlaceholder: 'sk-xxxxxxxxxxxxxxxxxxxxxxxx',
      keyHelpUrl: 'https://platform.deepseek.com/api_keys',
      keyHelpText: 'DeepSeek 开放平台获取 API Key（国内直连稳定）'
    },
    gemini: {
      id: 'gemini',
      label: '✨ Google Gemini（官方原生 API）',
      short: 'Gemini',
      defaultEndpoint: 'https://generativelanguage.googleapis.com/v1beta',
      defaultModel: 'gemini-2.5-flash',
      models: [
        { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash（速度快·性价比高，推荐）' },
        { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro（最强史料精析与论述推演）' },
        { id: 'gemini-2.0-flash', label: 'gemini-2.0-flash（轻量高速）' }
      ],
      keyPlaceholder: 'AIzaSyxxxxxxxxxxxxxxxxxxxxxxxx',
      keyHelpUrl: 'https://aistudio.google.com/apikey',
      keyHelpText: 'Google AI Studio 获取 API Key（需网络可访问 Google 或配本地代理）'
    },
    custom: {
      id: 'custom',
      label: '🔌 自定义 OpenAI 兼容中转站',
      short: '自定义 AI',
      defaultEndpoint: 'https://api.openai.com/v1',
      defaultModel: 'gpt-4o-mini',
      models: [],
      keyPlaceholder: 'sk-...',
      keyHelpUrl: '',
      keyHelpText: '支持硅基流动 / OpenRouter / OneAPI 等任意兼容中转站'
    },
    local: {
      id: 'local',
      label: '🧭 本地统编课本精讲（免 Key 离线）',
      short: '本地课本库',
      defaultEndpoint: '',
      defaultModel: 'local-pep-217',
      models: [],
      keyPlaceholder: '',
      keyHelpUrl: '',
      keyHelpText: '无需联网与 Key，直接联动本地 217 个统编课本时空节点答疑'
    }
  };

  const meta = window.HISTORY_META;

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }
  function saveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }

  function getCustomEvents() { return loadJson(CUSTOM_EVENTS_KEY, []); }
  function getEventOverrides() { return loadJson(OVERRIDES_KEY, {}); }
  function getDeletedIds() { return loadJson(DELETED_IDS_KEY, []); }
  function getCustomPapers() { return loadJson(CUSTOM_PAPERS_KEY, []); }
  function getExamAttempts() { return loadJson(EXAM_ATTEMPTS_KEY, {}); }
  function getErrorNotesMap() { return loadJson(ERROR_NOTES_KEY, {}); }
  function defaultAiApiConfig() {
    return {
      activeProvider: 'local',
      providers: {
        xai: { apiKey: '', model: 'grok-4', endpoint: 'https://api.x.ai/v1', proxyUrl: '' },
        deepseek: { apiKey: '', model: 'deepseek-chat', endpoint: 'https://api.deepseek.com', proxyUrl: '' },
        gemini: { apiKey: '', model: 'gemini-2.5-flash', endpoint: 'https://generativelanguage.googleapis.com/v1beta', proxyUrl: '' },
        custom: { apiKey: '', model: 'gpt-4o-mini', endpoint: 'https://api.openai.com/v1', proxyUrl: '' }
      }
    };
  }
  function getAiApiConfig() {
    const def = defaultAiApiConfig();
    const raw = loadJson(AI_API_CFG_KEY, null);
    if (raw && raw.providers) {
      return {
        activeProvider: AI_PROVIDER_PRESETS[raw.activeProvider] ? raw.activeProvider : 'local',
        providers: {
          xai: { ...def.providers.xai, ...(raw.providers.xai || {}) },
          deepseek: { ...def.providers.deepseek, ...(raw.providers.deepseek || {}) },
          gemini: { ...def.providers.gemini, ...(raw.providers.gemini || {}) },
          custom: { ...def.providers.custom, ...(raw.providers.custom || {}) }
        }
      };
    }
    const legacy = loadJson(LEGACY_AI_CFG_KEY, null);
    if (legacy && legacy.apiKey) {
      const ep = legacy.endpoint || '';
      const isXai = /x\.ai/i.test(ep) || /grok/i.test(legacy.model || '');
      const isDs = /deepseek/i.test(ep) || /deepseek/i.test(legacy.model || '');
      const isGm = /generativelanguage|gemini/i.test(ep) || /gemini/i.test(legacy.model || '');
      const p = isXai ? 'xai' : (isDs ? 'deepseek' : (isGm ? 'gemini' : 'custom'));
      def.activeProvider = p;
      def.providers[p] = { ...def.providers[p], apiKey: legacy.apiKey, model: legacy.model || def.providers[p].model, endpoint: ep || def.providers[p].endpoint };
    }
    return def;
  }
  function saveAiApiConfig(cfg) {
    const cur = getAiApiConfig();
    const merged = {
      activeProvider: AI_PROVIDER_PRESETS[cfg?.activeProvider] ? cfg.activeProvider : cur.activeProvider,
      providers: {
        xai: { ...cur.providers.xai, ...(cfg?.providers?.xai || {}) },
        deepseek: { ...cur.providers.deepseek, ...(cfg?.providers?.deepseek || {}) },
        gemini: { ...cur.providers.gemini, ...(cfg?.providers?.gemini || {}) },
        custom: { ...cur.providers.custom, ...(cfg?.providers?.custom || {}) }
      }
    };
    saveJson(AI_API_CFG_KEY, merged);
    return merged;
  }
  function getActiveAiInfo() {
    const cfg = getAiApiConfig();
    const p = cfg.activeProvider || 'local';
    const preset = AI_PROVIDER_PRESETS[p] || AI_PROVIDER_PRESETS.local;
    const pCfg = cfg.providers[p] || {};
    const hasKey = p !== 'local' && Boolean((pCfg.apiKey || '').trim());
    return {
      provider: p,
      preset,
      apiKey: (pCfg.apiKey || '').trim(),
      model: (pCfg.model || preset.defaultModel || '').trim(),
      endpoint: (pCfg.endpoint || preset.defaultEndpoint || '').trim(),
      proxyUrl: (pCfg.proxyUrl || '').trim(),
      isLiveReady: hasKey,
      badgeText: p === 'local'
        ? '🧭 本地课本引擎'
        : `${preset.short} · ${(pCfg.model || preset.defaultModel)}${hasKey ? '' : '（待填Key）'}`
    };
  }

  function getQuestionChatsMap() { return loadJson(QUESTION_CHATS_KEY, {}); }
  function getQuestionChat(qid) { return getQuestionChatsMap()[qid] || []; }
  function saveQuestionChat(qid, msgs) {
    const all = getQuestionChatsMap();
    all[qid] = (msgs || []).slice(-30);
    saveJson(QUESTION_CHATS_KEY, all);
  }
  function appendQuestionChat(qid, msg) {
    const list = [...getQuestionChat(qid), { ...msg, time: msg.time || new Date().toLocaleTimeString('zh-CN', { hour12: false }) }];
    saveQuestionChat(qid, list);
    return list;
  }
  function clearQuestionChat(qid) {
    const all = getQuestionChatsMap();
    delete all[qid];
    saveJson(QUESTION_CHATS_KEY, all);
  }

  function persistFullUserState() {
    syncToLocalServer('/api/save-user-state', {
      notes: getNotes(),
      customEvents: getCustomEvents(),
      eventOverrides: getEventOverrides(),
      deletedIds: getDeletedIds(),
      wrongQuiz: getWrongQuiz(),
      customPapers: getCustomPapers(),
      examAttempts: getExamAttempts(),
      errorNotes: getErrorNotesMap(),
      aiAskLog: getAiAskLog(),
      aiDiagnoses: getSavedDiagnoses(),
      studyGuides: getSavedStudyGuides()
    });
  }

  function getAllEvents() {
    const overrides = getEventOverrides();
    const deleted = new Set(getDeletedIds());
    const builtIn = [
      ...(window.HISTORY_EVENTS_CHINA || []),
      ...(window.HISTORY_EVENTS_WORLD || []),
      ...(window.HISTORY_EVENTS_EXTRA || [])
    ]
      .filter((e) => !deleted.has(e.id))
      .map((e) => (overrides[e.id] ? { ...e, ...overrides[e.id], id: e.id, isEdited: true } : e));
    const custom = getCustomEvents()
      .filter((e) => !deleted.has(e.id))
      .map((e) => ({ ...e, isCustom: true }));
    return [...builtIn, ...custom].sort((a, b) => a.year - b.year || (a.endYear || a.year) - (b.endYear || b.year));
  }

  function formatYear(y) {
    if (y === null || y === undefined || Number.isNaN(Number(y))) return '';
    const n = Number(y);
    return n < 0 ? `前${Math.abs(n)}年` : `${n}年`;
  }

  function getRegion(id) {
    return meta.regions.find((r) => r.id === id) || meta.regions[meta.regions.length - 1];
  }

  function getEra(id) {
    return meta.eras.find((e) => e.id === id) || meta.eras[0];
  }

  function filterEvents(opts = {}) {
    const all = getAllEvents();
    const q = (opts.query || '').trim().toLowerCase();
    return all.filter((ev) => {
      if (opts.regions && opts.regions.length && !opts.regions.includes(ev.region)) return false;
      if (opts.eras && opts.eras.length && !opts.eras.includes(ev.era)) return false;
      if (opts.tiers && opts.tiers.length && !opts.tiers.includes(ev.tier)) return false;
      if (opts.dim && opts.dim !== 'all' && !(ev.dimensions || []).includes(opts.dim)) return false;
      if (opts.textbook && opts.textbook !== 'all') {
        if (!(ev.textbook || '').includes(opts.textbook)) return false;
      }
      if (typeof opts.yearStart === 'number' && (ev.endYear || ev.year) < opts.yearStart) return false;
      if (typeof opts.yearEnd === 'number' && ev.year > opts.yearEnd) return false;
      if (q) {
        const hay = `${ev.title} ${ev.dateLabel} ${ev.summary} ${ev.gaokaoFocus} ${ev.textbook} ${(ev.keywords || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  /* 查找某事件的“同时期跨区域共振事件” */
  function getSynchronousPeers(eventObj, maxResults = 6) {
    const all = getAllEvents();
    const y = eventObj.year;
    // 动态容差：远古时代容差宽，近现代精确到 5–12 年
    const tol = y < -500 ? 180 : y < 500 ? 80 : y < 1500 ? 50 : y < 1800 ? 22 : y < 1900 ? 10 : 5;
    return all
      .filter((e) => e.id !== eventObj.id && e.region !== eventObj.region && Math.abs(e.year - y) <= tol)
      .sort((a, b) => Math.abs(a.year - y) - Math.abs(b.year - y))
      .slice(0, maxResults);
  }

  /* 检测对比槽位之间的“同年 / 近距共振对” */
  function detectResonances(slotResults) {
    const pairs = [];
    const seen = new Set();
    for (let i = 0; i < slotResults.length; i++) {
      for (let j = i + 1; j < slotResults.length; j++) {
        const listA = slotResults[i].events;
        const listB = slotResults[j].events;
        for (const a of listA) {
          for (const b of listB) {
            if (a.id === b.id) continue;
            const diff = Math.abs(a.year - b.year);
            const limit = a.year < 0 ? 30 : a.year < 1500 ? 15 : a.year < 1800 ? 6 : 2;
            if (diff <= limit) {
              const key = [a.id, b.id].sort().join('|');
              if (!seen.has(key)) {
                seen.add(key);
                pairs.push({ a, b, diff, slotA: slotResults[i].label, slotB: slotResults[j].label });
              }
            }
          }
        }
      }
    }
    return pairs.sort((x, y) => x.diff - y.diff || x.a.year - y.a.year).slice(0, 14);
  }

  /* 按四维（政/经/文/外）自动汇总某个对比槽的阶段特征归纳 */
  function summarizeSlotByDimensions(events) {
    const out = {};
    Object.keys(meta.dimensions).forEach((dimKey) => {
      const matched = events.filter((e) => (e.dimensions || []).includes(dimKey));
      out[dimKey] = {
        count: matched.length,
        highlights: matched.slice(0, 4).map((e) => `${e.dateLabel} ${e.title.split('（')[0]}`)
      };
    });
    return out;
  }

  /* 个人笔记、错题与自定义事件扩充 API */
  function getNotes() { return loadJson(NOTES_KEY, {}); }
  function saveNote(eventId, text) {
    const notes = getNotes();
    const cleaned = (text || '').trim();
    if (!cleaned) delete notes[eventId];
    else notes[eventId] = { text: cleaned, updatedAt: new Date().toLocaleString('zh-CN') };
    saveJson(NOTES_KEY, notes);
    syncToLocalServer('/api/save-user-state', { notes, customEvents: getCustomEvents(), wrongQuiz: getWrongQuiz() });
    return notes;
  }

  function getWrongQuiz() { return loadJson(WRONG_QUIZ_KEY, []); }
  function addWrongQuiz(item) {
    const arr = getWrongQuiz();
    arr.unshift({ ...item, time: new Date().toLocaleString('zh-CN') });
    const trimmed = arr.slice(0, 60);
    saveJson(WRONG_QUIZ_KEY, trimmed);
    syncToLocalServer('/api/save-user-state', { notes: getNotes(), customEvents: getCustomEvents(), wrongQuiz: trimmed });
    return trimmed;
  }

  function addCustomEvents(items) {
    const existing = getCustomEvents();
    const existingIds = new Set(existing.map((e) => e.id));
    let added = 0;
    items.forEach((raw, idx) => {
      if (!raw || !raw.title || raw.year === undefined) return;
      const id = raw.id || `custom_${Date.now()}_${idx}`;
      if (existingIds.has(id)) return;
      existing.push({
        id,
        year: Number(raw.year),
        endYear: raw.endYear ? Number(raw.endYear) : undefined,
        dateLabel: raw.dateLabel || formatYear(raw.year),
        title: String(raw.title).trim(),
        region: meta.regions.some((r) => r.id === raw.region) ? raw.region : 'china',
        era: inferEra(Number(raw.year), raw.era),
        tier: ['core', 'important', 'darkhorse'].includes(raw.tier) ? raw.tier : 'important',
        dimensions: Array.isArray(raw.dimensions) && raw.dimensions.length ? raw.dimensions : ['politics'],
        textbook: raw.textbook || 'NotebookLM / 个人补充',
        summary: raw.summary || '来自 NotebookLM 或个人学习补充记录。',
        gaokaoFocus: raw.gaokaoFocus || '建议结合同时期跨区域事件归纳阶段特征。',
        keywords: Array.isArray(raw.keywords) ? raw.keywords : [],
        coords: Array.isArray(raw.coords) && raw.coords.length === 2 ? raw.coords : [35.0, 105.0]
      });
      existingIds.add(id);
      added++;
    });
    saveJson(CUSTOM_EVENTS_KEY, existing);
    syncToLocalServer('/api/save-user-state', { notes: getNotes(), customEvents: existing, wrongQuiz: getWrongQuiz() });
    return added;
  }

  function removeCustomEvent(id) {
    const customList = getCustomEvents();
    const isCustom = customList.some((e) => e.id === id);
    if (isCustom) {
      saveJson(CUSTOM_EVENTS_KEY, customList.filter((e) => e.id !== id));
    } else {
      const deleted = getDeletedIds();
      if (!deleted.includes(id)) {
        deleted.push(id);
        saveJson(DELETED_IDS_KEY, deleted);
      }
    }
    persistFullUserState();
  }

  function updateCustomEvent(id, patch) {
    const list = getCustomEvents();
    const idx = list.findIndex((e) => e.id === id);
    const nextYear = patch.year !== undefined ? Number(patch.year) : undefined;
    if (idx !== -1) {
      const prev = list[idx];
      const y = nextYear !== undefined ? nextYear : prev.year;
      list[idx] = {
        ...prev,
        ...patch,
        id: prev.id,
        year: y,
        dateLabel: (patch.dateLabel || '').trim() || formatYear(y),
        era: inferEra(y, patch.era)
      };
      saveJson(CUSTOM_EVENTS_KEY, list);
    } else {
      // Built-in event direct WYSIWYG override!
      const overrides = getEventOverrides();
      const prev = overrides[id] || {};
      const merged = { ...prev, ...patch };
      if (nextYear !== undefined) {
        merged.year = nextYear;
        merged.dateLabel = (patch.dateLabel || '').trim() || formatYear(nextYear);
        merged.era = inferEra(nextYear, patch.era);
      }
      overrides[id] = merged;
      saveJson(OVERRIDES_KEY, overrides);
    }
    persistFullUserState();
    return true;
  }

  function restoreAllBuiltInEdits() {
    saveJson(OVERRIDES_KEY, {});
    saveJson(DELETED_IDS_KEY, []);
    persistFullUserState();
  }

  /* ==================== 真题套卷库 + 双向同步多维错题笔记本引擎 ==================== */
  function getAllPapers() {
    const builtIn = (window.HISTORY_EXAM_PAPERS || []).map((p) => ({ ...p, isCustom: false }));
    const custom = getCustomPapers().map((p) => ({ ...p, isCustom: true }));
    return [...custom, ...builtIn];
  }

  function importExamPaper(rawPaper) {
    if (!rawPaper || !rawPaper.title || !Array.isArray(rawPaper.questions) || !rawPaper.questions.length) {
      throw new Error('套卷 JSON 必须包含 title 与非空 questions 数组');
    }
    const paperId = rawPaper.id || `paper_custom_${Date.now()}`;
    const normalized = {
      id: paperId,
      title: String(rawPaper.title).trim(),
      year: Number(rawPaper.year) || new Date().getFullYear(),
      regionTag: String(rawPaper.regionTag || '自定义真题卷').trim(),
      difficulty: String(rawPaper.difficulty || '导入真题').trim(),
      description: String(rawPaper.description || `包含 ${rawPaper.questions.length} 道历史选择题`).trim(),
      questions: rawPaper.questions.map((q, idx) => ({
        id: q.id || `${paperId}_q${idx + 1}`,
        no: Number(q.no) || idx + 1,
        stem: String(q.stem || '').trim(),
        options: q.options || { A: '', B: '', C: '', D: '' },
        answer: String(q.answer || 'A').trim().toUpperCase(),
        analysis: String(q.analysis || '暂无解析，可在题下向 AI 提问并沉淀笔记。').trim(),
        distractors: q.distractors || {},
        yearAnchor: q.yearAnchor !== undefined ? Number(q.yearAnchor) : undefined,
        linkedEventIds: Array.isArray(q.linkedEventIds) ? q.linkedEventIds : [],
        tags: {
          era: q.tags?.era || '明清',
          region: q.tags?.region || '中国',
          dimension: q.tags?.dimension || '政治与制度',
          textbook: q.tags?.textbook || '纲要上',
          errorTypes: Array.isArray(q.tags?.errorTypes) ? q.tags.errorTypes : ['时空错位'],
          topics: Array.isArray(q.tags?.topics) ? q.tags.topics : []
        }
      }))
    };
    const list = getCustomPapers().filter((p) => p.id !== paperId);
    list.unshift(normalized);
    saveJson(CUSTOM_PAPERS_KEY, list);
    persistFullUserState();
    return normalized;
  }

  function deleteCustomPaper(paperId) {
    saveJson(CUSTOM_PAPERS_KEY, getCustomPapers().filter((p) => p.id !== paperId));
    persistFullUserState();
  }

  function recordExamAttempt(paper, question, choice) {
    const attempts = getExamAttempts();
    const isCorrect = String(choice).toUpperCase() === String(question.answer).toUpperCase();
    attempts[question.id] = {
      paperId: paper.id,
      choice: String(choice).toUpperCase(),
      isCorrect,
      updatedAt: new Date().toLocaleString('zh-CN')
    };
    saveJson(EXAM_ATTEMPTS_KEY, attempts);

    // 答错时自动收录进“本卷错题本 & 大错题笔记本”双向统一库（若已存在则保留其笔记与标签并更新最新错选）
    if (!isCorrect) {
      upsertErrorNoteFromQuestion(paper, question, { userChoice: String(choice).toUpperCase(), resetDueOnWrong: true });
    } else {
      persistFullUserState();
    }
    return { isCorrect, attempt: attempts[question.id] };
  }

  function clearPaperAttempts(paperId) {
    const attempts = getExamAttempts();
    Object.keys(attempts).forEach((qid) => {
      if (attempts[qid]?.paperId === paperId) delete attempts[qid];
    });
    saveJson(EXAM_ATTEMPTS_KEY, attempts);
    persistFullUserState();
  }

  function ensureSrs(note) {
    const existing = note?.srs;
    if (existing && typeof existing.stage === 'number') {
      return {
        stage: existing.stage,
        status: existing.status === 'killed' ? 'killed' : 'active',
        nextReviewAt: Number(existing.nextReviewAt || 0),
        lastReviewedAt: Number(existing.lastReviewedAt || 0),
        passCount: Number(existing.passCount || 0),
        lapseCount: Number(existing.lapseCount || 0),
        history: Array.isArray(existing.history) ? existing.history : []
      };
    }
    const isKilled = note?.mastery === 'mastered';
    return {
      stage: isKilled ? 6 : 0,
      status: isKilled ? 'killed' : 'active',
      nextReviewAt: isKilled ? 0 : Date.now(),
      lastReviewedAt: 0,
      passCount: 0,
      lapseCount: 0,
      history: []
    };
  }

  function getErrorNote(id) {
    const raw = getErrorNotesMap()[id];
    return raw ? { ...raw, srs: ensureSrs(raw) } : null;
  }

  function getAllErrorNotes() {
    return Object.values(getErrorNotesMap())
      .map((n) => ({ ...n, srs: ensureSrs(n) }))
      .sort((a, b) => (b.updatedTs || 0) - (a.updatedTs || 0));
  }

  function upsertErrorNoteFromQuestion(paper, question, patch = {}) {
    const map = getErrorNotesMap();
    const prev = map[question.id] || {};
    const defaultTags = question.tags || {};
    const mergedTags = {
      era: patch.tags?.era || prev.tags?.era || defaultTags.era || '明清',
      region: patch.tags?.region || prev.tags?.region || defaultTags.region || '中国',
      dimension: patch.tags?.dimension || prev.tags?.dimension || defaultTags.dimension || '政治与制度',
      textbook: patch.tags?.textbook || prev.tags?.textbook || defaultTags.textbook || '纲要上',
      errorTypes: Array.isArray(patch.tags?.errorTypes)
        ? patch.tags.errorTypes
        : (Array.isArray(prev.tags?.errorTypes) && prev.tags.errorTypes.length ? prev.tags.errorTypes : (defaultTags.errorTypes || ['时空错位'])),
      topics: Array.isArray(patch.tags?.topics)
        ? patch.tags.topics
        : (Array.isArray(prev.tags?.topics) ? prev.tags.topics : (defaultTags.topics || []))
    };

    const prevSrs = ensureSrs(prev);
    const nextMastery = patch.mastery || prev.mastery || 'todo';
    let nextSrs = patch.srs ? { ...prevSrs, ...patch.srs } : prevSrs;
    if (patch.resetDueOnWrong) {
      nextSrs = {
        ...prevSrs,
        stage: 0,
        status: 'active',
        nextReviewAt: Date.now(),
        lapseCount: prev.id ? prevSrs.lapseCount + 1 : prevSrs.lapseCount
      };
    } else if (patch.mastery === 'mastered' && !patch.srs) {
      nextSrs = { ...prevSrs, stage: 6, status: 'killed', nextReviewAt: 0 };
    } else if (patch.mastery && patch.mastery !== 'mastered' && prevSrs.status === 'killed' && !patch.srs) {
      nextSrs = { ...prevSrs, stage: 0, status: 'active', nextReviewAt: Date.now() };
    }

    map[question.id] = {
      id: question.id,
      sourceType: paper.id === 'chrono_drill' ? 'chrono_drill' : (paper.isAiTargeted ? 'ai_targeted' : 'exam_paper'),
      paperId: paper.id,
      paperTitle: paper.title,
      paperRegionTag: paper.regionTag || '真题套卷',
      questionNo: question.no || 0,
      stem: question.stem,
      options: question.options || {},
      answer: question.answer,
      userChoice: patch.userChoice !== undefined ? patch.userChoice : (prev.userChoice || ''),
      analysis: question.analysis || prev.analysis || '',
      distractors: question.distractors || prev.distractors || {},
      yearAnchor: question.yearAnchor !== undefined ? question.yearAnchor : prev.yearAnchor,
      linkedEventIds: question.linkedEventIds || prev.linkedEventIds || [],
      noteBody: patch.noteBody !== undefined ? patch.noteBody : (prev.noteBody || ''),
      qaHistory: Array.isArray(patch.qaHistory) ? patch.qaHistory : (prev.qaHistory || []),
      tags: mergedTags,
      mastery: nextMastery,
      srs: nextSrs,
      updatedAt: new Date().toLocaleString('zh-CN'),
      updatedTs: Date.now()
    };
    saveJson(ERROR_NOTES_KEY, map);
    persistFullUserState();
    return map[question.id];
  }

  function updateErrorNoteDirect(id, patch) {
    const map = getErrorNotesMap();
    const prev = map[id];
    if (!prev) return null;
    const prevSrs = ensureSrs(prev);
    let nextSrs = patch.srs ? { ...prevSrs, ...patch.srs } : prevSrs;
    if (patch.mastery === 'mastered' && !patch.srs) {
      nextSrs = { ...prevSrs, stage: 6, status: 'killed', nextReviewAt: 0 };
    } else if (patch.mastery && patch.mastery !== 'mastered' && prevSrs.status === 'killed' && !patch.srs) {
      nextSrs = { ...prevSrs, stage: 0, status: 'active', nextReviewAt: Date.now() };
    }
    map[id] = {
      ...prev,
      ...patch,
      srs: nextSrs,
      tags: patch.tags ? { ...prev.tags, ...patch.tags } : prev.tags,
      updatedAt: new Date().toLocaleString('zh-CN'),
      updatedTs: Date.now()
    };
    saveJson(ERROR_NOTES_KEY, map);
    persistFullUserState();
    return map[id];
  }

  function deleteErrorNote(id) {
    const map = getErrorNotesMap();
    delete map[id];
    saveJson(ERROR_NOTES_KEY, map);
    persistFullUserState();
  }

  /* 题下 AI 上下文提示词生成器 + 离线本地史实时空精讲引擎 + 可选真实兼容 API 调用 */
  function getLinkedEventsForQuestion(question) {
    const all = getAllEvents();
    const byId = Object.fromEntries(all.map((e) => [e.id, e]));
    const linked = (question.linkedEventIds || []).map((id) => byId[id]).filter(Boolean);
    if (!linked.length && question.yearAnchor !== undefined) {
      return all
        .filter((e) => Math.abs(e.year - question.yearAnchor) <= 20)
        .sort((a, b) => Math.abs(a.year - question.yearAnchor) - Math.abs(b.year - question.yearAnchor))
        .slice(0, 3);
    }
    return linked;
  }

  function buildQuestionAiPrompt(paperTitle, question, userChoice, studentQ) {
    const linked = getLinkedEventsForQuestion(question);
    const linkTxt = linked.length
      ? linked.map((e) => `${e.dateLabel} [${getRegion(e.region).short}] ${e.title}（${e.textbook}）`).join('；')
      : (question.yearAnchor !== undefined ? formatYear(question.yearAnchor) : '见材料时间线');
    const opts = question.options || {};
    const optStr = ['A', 'B', 'C', 'D'].filter((k) => opts[k]).map((k) => `${k}.${opts[k]}`).join(' | ');
    return `请严格以高中历史高考教研标准（统编版五册课本口径），针对我做错/疑惑的这道历史选择题进行深度答疑，并整理成可直接沉淀入我「大错题笔记本」的结构化笔记：\n\n- 【所属套卷】：${paperTitle}${question.no ? ` 第 ${question.no} 题` : ''}\n- 【题目材料】：${question.stem}\n- 【四项选项】：${optStr || '（自测题）'}\n- 【正确答案】：${question.answer} ｜ 【我的作答】：${userChoice || '待确认'}\n- 【关联时空坐标】：${linkTxt}\n- 【我的具体疑问】：${studentQ || '请帮我彻底讲透本题错因、课本时空锚点与避坑口诀'}\n\n请按以下 4 部分简明作答（控制在 350 字以内，便于直接存为高密度错题笔记）：\n1. **一针见血破错因**：指出为何容易误选干扰项（时空错位/概念混淆/材料误读/因果倒置等）；\n2. **课本主干与时空锚点**：用 1–2 句统编课本标准表述点透考点，并补 1 个同时期中外对比锚点；\n3. **秒杀口诀 / 避坑规则**：给出下次遇同类题一眼排雷的判断法则；\n4. **建议错题标签**：推荐 2 个最贴切的错因与专题标签。`;
  }

  function generateGroundedLocalAnswer(question, userChoice, studentQ) {
    const qText = (studentQ || '').trim();
    const linked = getLinkedEventsForQuestion(question);
    const peers = linked.length ? getSynchronousPeers(linked[0], 3) : [];
    const distractors = question.distractors || {};
    const wrongOpt = userChoice && userChoice !== question.answer ? userChoice : '';

    const parts = [];
    if (/错|为什么|干扰|选项/.test(qText) || wrongOpt) {
      const targetKey = wrongOpt || Object.keys(distractors).find((k) => k !== question.answer) || 'A';
      parts.push(`**1. 精准排雷（直击 ${wrongOpt ? `你的误选项 ${wrongOpt}` : `核心干扰项 ${targetKey}`}）**\n- ${targetKey} 项陷阱：${distractors[targetKey] || '与题干时空范围或材料主旨不符。'}\n- 正确项 ${question.answer} 依据：${distractors[question.answer] || question.analysis}`);
    } else {
      parts.push(`**1. 核心破题逻辑**\n${question.analysis}`);
    }

    if (linked.length) {
      parts.push(`**2. 课本时空锚点与同期对照**\n` +
        linked.map((e) => `- **${e.dateLabel} · ${e.title}**（${e.textbook}）：${e.summary}`).join('\n') +
        (peers.length ? `\n- ⚡ **同时期跨区共振**：${peers.map((p) => `${p.dateLabel}[${getRegion(p.region).short}]${p.title}`).join('；')}` : ''));
    }

    if (/口诀|技巧|模板|总结|规律/.test(qText) || !qText) {
      const errLabels = (question.tags?.errorTypes || ['时空错位']).join('、');
      parts.push(`**3. 高考避坑法则**\n- 本题高频易错类型：【${errLabels}】；做题先圈「时间词 + 空间词 + 设问限定词（根本/直接/本质）」，再核对课本阶段特征，凡出现“彻底/完全/消除/开始(错位)”等绝对词优先警惕！`);
    }

    if (/变式|同类|再出|延伸/.test(qText)) {
      const peerHint = peers[0] ? `可结合同时期【${peers[0].dateLabel} ${getRegion(peers[0].region).short}·${peers[0].title}】` : '可结合同专题纵向演变';
      parts.push(`**4. 变式迁移思路**\n- ${peerHint} 反向设问“中外同步特征或阶段分流原因”；也可点击上方「📋 复制提问给 NotebookLM」基于完整教材源生成 2 道全新省考变式选择题。`);
    }

    parts.push(`> 💡 以上内容由本地统编课本时空库 + 本题逐项解析实时生成；如需进一步开放追问，可点「📋 复制上下文问 NotebookLM」或配置 AI 接口直接对话。`);
    return parts.join('\n\n');
  }

  function buildQuestionSystemPrompt(paperTitle, question, userChoice) {
    const linked = getLinkedEventsForQuestion(question);
    const peers = linked.length ? getSynchronousPeers(linked[0], 3) : [];
    const linkTxt = linked.length
      ? linked.map((e) => `${e.dateLabel} [${getRegion(e.region).short}] ${e.title}（${e.textbook}）：${e.summary}`).join('\n')
      : (question.yearAnchor !== undefined ? `时间锚点：${formatYear(question.yearAnchor)}` : '见材料时间线');
    const peerTxt = peers.length
      ? peers.map((p) => `${p.dateLabel} [${getRegion(p.region).short}] ${p.title}`).join('；')
      : '无';
    const opts = question.options || {};
    const optStr = ['A', 'B', 'C', 'D'].filter((k) => opts[k]).map((k) => `${k}. ${opts[k]}`).join('\n');
    const dist = question.distractors || {};
    const distStr = ['A', 'B', 'C', 'D'].filter((k) => dist[k]).map((k) => `${k}项参考解析：${dist[k]}`).join('\n');

    return [
      '你是精通2019/2020统编版高中历史五册教材（《中外历史纲要上/下》《选择性必修1/2/3》）的新高考历史一线名师。',
      '你正在工作台的题下对话窗口中与学生进行多轮答疑：回答必须严格忠实统编高中课本口径（不扯超纲大学细节），语言凝练、分点清晰、便于学生一键沉淀为高密度错题笔记。',
      '',
      '=== 当前锁定题目上下文 ===',
      `【所属套卷】：${paperTitle}${question.no ? ` 第 ${question.no} 题` : ''}`,
      `【题目材料】：${question.stem}`,
      `【四项选项】：\n${optStr || '（随机自测题）'}`,
      `【正确答案】：${question.answer} ｜ 【学生作答】：${userChoice || '尚未作答 / 待确认'}`,
      `【标准总析】：${question.analysis || ''}`,
      distStr ? `【逐项排雷参考】：\n${distStr}` : '',
      `【关联统编时间轴节点】：\n${linkTxt}`,
      `【同时期跨区域共振参考】：${peerTxt}`,
      '=========================',
      '请直接针对学生的每一轮追问精准作答；如果学生问为什么错选，直击对应干扰项陷阱与时空锚点；如果学生要变式题或口诀，直接给出高质量高考风内容。'
    ].filter(Boolean).join('\n');
  }

  async function callAiTransport(provider, pCfg, systemPrompt, messages, isTest = false) {
    const payload = {
      provider,
      apiKey: (pCfg.apiKey || '').trim(),
      model: (pCfg.model || AI_PROVIDER_PRESETS[provider]?.defaultModel || '').trim(),
      endpoint: (pCfg.endpoint || AI_PROVIDER_PRESETS[provider]?.defaultEndpoint || '').trim(),
      proxyUrl: (pCfg.proxyUrl || '').trim(),
      systemPrompt,
      messages
    };

    // Priority 1: Local workbench Python relay (Zero-CORS when running local history_server.py)
    if (window.location.protocol !== 'file:') {
      try {
        const apiPath = isTest ? '/api/ai-test' : '/api/ai-chat';
        const res = await fetch(apiPath, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.includes('application/json')) {
          const data = await res.json();
          if (data && data.ok) {
            return { text: data.text, reasoning: data.reasoning || '', model: data.model || payload.model, provider };
          }
          if (data && data.error) throw new Error(data.error);
        }
        // If static host (e.g. GitHub Pages) returns 404/405/HTML, fall through to direct browser fetch
        if (res.status !== 404 && res.status !== 405 && res.status !== 501) {
          const data = await res.json().catch(() => ({}));
          if (data && data.error) throw new Error(data.error);
        }
      } catch (err) {
        if (err && /HTTP|API|Key|模型|错误/i.test(err.message)) throw err;
      }
    }

    // Priority 2: Direct browser fetch fallback when opened as offline standalone file:// HTML
    if (!payload.apiKey) throw new Error(`请先填写 ${provider.toUpperCase()} API Key`);
    if (provider === 'gemini' && !payload.endpoint.endsWith('/chat/completions')) {
      const base = payload.endpoint.replace(/\/$/, '');
      const url = `${base}/models/${encodeURIComponent(payload.model)}:generateContent?key=${encodeURIComponent(payload.apiKey)}`;
      const contents = messages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }));
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { temperature: 0.35 }
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error?.message || `Gemini HTTP ${res.status}`);
      const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('\n').trim();
      if (!text) throw new Error('Gemini 返回内容为空');
      return { text, reasoning: '', model: payload.model, provider };
    }

    const base = payload.endpoint.replace(/\/$/, '');
    const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
    const reqMsgs = [{ role: 'system', content: systemPrompt }, ...messages];
    const body = { model: payload.model, messages: reqMsgs };
    if (!/reasoner/i.test(payload.model)) body.temperature = 0.35;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${payload.apiKey}` },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error?.message || `API HTTP ${res.status}`);
    const msg = data?.choices?.[0]?.message || {};
    if (!msg.content) throw new Error('接口未返回有效回复');
    return { text: msg.content, reasoning: msg.reasoning_content || '', model: payload.model, provider };
  }

  async function testAiProviderConnection(provider, pCfg) {
    if (provider === 'local') {
      return { ok: true, text: '本地 217 节点统编课本精讲引擎已就绪（离线免 Key）！', model: 'local-pep-217', provider: 'local' };
    }
    return await callAiTransport(
      provider,
      pCfg,
      '你是高中历史助教，请简短确认已连通。',
      [{ role: 'user', content: '请回复：已成功连通，可以开始历史答疑！' }],
      true
    );
  }

  async function chatWithQuestionAi(paperTitle, question, userChoice, historyMessages, userMessage) {
    const info = getActiveAiInfo();
    if (info.provider === 'local') {
      return {
        provider: 'local',
        model: 'local-pep-217',
        reasoning: '',
        text: generateGroundedLocalAnswer(question, userChoice, userMessage)
      };
    }
    const systemPrompt = buildQuestionSystemPrompt(paperTitle, question, userChoice);
    const recentMsgs = (historyMessages || [])
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && m.text)
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.text }));
    recentMsgs.push({ role: 'user', content: userMessage });
    return await callAiTransport(info.provider, info, systemPrompt, recentMsgs, false);
  }

  async function askLiveAiOrLocal(paperTitle, question, userChoice, studentQ) {
    const res = await chatWithQuestionAi(paperTitle, question, userChoice, [], studentQ);
    return { mode: res.provider === 'local' ? 'local_grounded' : res.provider, text: res.text, reasoning: res.reasoning, model: res.model };
  }

  /* ==================== 艾宾浩斯遗忘曲线 SRS × 提问画像 × AI 靶向出题与复习讲义生态 ==================== */
  function getSrsBadgeInfo(note) {
    const srs = ensureSrs(note);
    if (srs.status === 'killed') {
      return { kind: 'killed', label: '🗡️ 已彻底卡掉毕业', short: '已斩杀', daysLeft: null, stageLabel: SRS_STAGE_LABELS[6] };
    }
    const diffMs = (srs.nextReviewAt || 0) - Date.now();
    if (diffMs <= 0) {
      return {
        kind: 'due',
        label: srs.stage === 0 ? '🔥 今日待首轮巩固' : `📅 今日到期（第${srs.stage}轮）`,
        short: '今日到期',
        daysLeft: 0,
        stageLabel: SRS_STAGE_LABELS[Math.min(srs.stage, 5)]
      };
    }
    const daysLeft = Math.max(1, Math.ceil(diffMs / DAY_MS));
    return {
      kind: 'upcoming',
      label: `⏳ ${daysLeft} 天后复刷（第${srs.stage}轮）`,
      short: `${daysLeft}天后`,
      daysLeft,
      stageLabel: SRS_STAGE_LABELS[Math.min(srs.stage, 5)]
    };
  }

  function getSrsSummary() {
    const all = getAllErrorNotes();
    const now = Date.now();
    const dueList = [];
    const upcomingList = [];
    const killedList = [];
    all.forEach((n) => {
      const s = ensureSrs(n);
      if (s.status === 'killed') killedList.push(n);
      else if ((s.nextReviewAt || 0) <= now) dueList.push(n);
      else upcomingList.push(n);
    });
    // Sort due by lapseCount desc (most stubborn first), then oldest due first
    dueList.sort((a, b) => (b.srs.lapseCount - a.srs.lapseCount) || ((a.srs.nextReviewAt || 0) - (b.srs.nextReviewAt || 0)));
    upcomingList.sort((a, b) => (a.srs.nextReviewAt || 0) - (b.srs.nextReviewAt || 0));
    const total = all.length;
    const active = dueList.length + upcomingList.length;
    const graduationRate = total ? Math.round((killedList.length / total) * 100) : 0;
    return {
      total,
      active,
      due: dueList.length,
      upcoming: upcomingList.length,
      killed: killedList.length,
      graduationRate,
      dueList,
      upcomingList,
      killedList
    };
  }

  function submitSrsReview(qid, outcome, metaInfo = {}) {
    const map = getErrorNotesMap();
    const prev = map[qid];
    if (!prev) return null;
    const srs = ensureSrs(prev);
    const now = Date.now();
    const histEntry = {
      result: outcome,
      choice: metaInfo.choice || '',
      time: new Date().toLocaleString('zh-CN'),
      ts: now
    };
    const nextHistory = [histEntry, ...(srs.history || [])].slice(0, 20);
    let nextSrs = { ...srs, lastReviewedAt: now, history: nextHistory };
    let nextMastery = prev.mastery || 'todo';
    let message = '';

    if (outcome === 'fail') {
      nextSrs.stage = 0;
      nextSrs.status = 'active';
      nextSrs.lapseCount = (srs.lapseCount || 0) + 1;
      nextSrs.nextReviewAt = now + 1 * DAY_MS; // Re-scheduled for tomorrow (still accessible via 提前抢刷)
      nextMastery = 'todo';
      message = `❌ 遗忘复发（累计复发 ${nextSrs.lapseCount} 次），已重置回第 0 阶（明天 +1 天重刷），并已记入 AI 薄弱画像！`;
    } else if (outcome === 'fuzzy') {
      nextSrs.stage = 1;
      nextSrs.status = 'active';
      nextSrs.passCount = (srs.passCount || 0) + 1;
      nextSrs.nextReviewAt = now + 1 * DAY_MS;
      nextMastery = 'review';
      message = '😅 标记为模糊/蒙对，安排明天（+1 天）再次巩固！';
    } else if (outcome === 'pass') {
      const nextStage = (srs.stage || 0) + 1;
      nextSrs.passCount = (srs.passCount || 0) + 1;
      if (nextStage >= SRS_INTERVALS_DAYS.length) {
        nextSrs.stage = 6;
        nextSrs.status = 'killed';
        nextSrs.nextReviewAt = 0;
        nextMastery = 'mastered';
        message = '🏆 恭喜完成全部 5 轮艾宾浩斯遗忘曲线考验，本题自动彻底毕业卡掉！';
      } else {
        const waitDays = SRS_INTERVALS_DAYS[nextStage];
        nextSrs.stage = nextStage;
        nextSrs.status = 'active';
        nextSrs.nextReviewAt = now + waitDays * DAY_MS;
        nextMastery = nextStage >= 3 ? 'review' : 'todo';
        message = `✅ 顺利过关！按艾宾浩斯曲线推进至第 ${nextStage} 阶（+${waitDays} 天后再次检验）`;
      }
    } else if (outcome === 'kill') {
      nextSrs.stage = 6;
      nextSrs.status = 'killed';
      nextSrs.passCount = (srs.passCount || 0) + 1;
      nextSrs.nextReviewAt = 0;
      nextMastery = 'mastered';
      message = '🗡️ 本题已彻底卡掉毕业！不再进入日常复刷队列（随时可在毕业库复活）。';
    } else if (outcome === 'revive') {
      nextSrs.stage = 0;
      nextSrs.status = 'active';
      nextSrs.nextReviewAt = now;
      nextMastery = 'review';
      message = '♻️ 已从毕业库复活本题，重新加入今日艾宾浩斯待刷队列！';
    }

    map[qid] = {
      ...prev,
      mastery: nextMastery,
      srs: nextSrs,
      updatedAt: new Date().toLocaleString('zh-CN'),
      updatedTs: now
    };
    saveJson(ERROR_NOTES_KEY, map);
    persistFullUserState();
    return { note: map[qid], message };
  }

  function killErrorNote(qid) { return submitSrsReview(qid, 'kill'); }
  function reviveErrorNote(qid) { return submitSrsReview(qid, 'revive'); }

  // 提问行为日志 & 意图识别
  const ASK_INTENT_DIAGNOSIS = {
    '干扰项排雷': '做选择题时容易被干扰项的绝对化措辞、偷换概念或半句正确迷惑，需强化「圈限定词 + 逐项排雷」习惯',
    '时空横向对照': '中外同时期横向坐标或先后时序尚未形成条件反射，建议多用「交互对比时间轴」做共时截面强化',
    '因果与本质逻辑': '容易混淆“表面现象 vs 根本原因/历史本质”或出现因果倒置，需紧盯生产力/经济基础决定上层建筑主线',
    '概念与制度辨析': '对统编课本专有历史概念及选必1/2/3细目边界不够清晰，建议按专题整理概念辨析表',
    '解题口诀与方法': '正在积极提炼做题规律与避坑法则，适合配合靶向变式题检验法则是否真正迁移到位',
    '变式迁移求练': '具备主动举一反三的冲刺意识，最适合持续用 AI 靶向变式卷进行压力测试',
    '史料解读与综合': '面对文言/数据/观点类新情境史料时提取主旨较吃力，需强化“抓主语 + 抓转折 + 抓时间”三步读材料'
  };

  function classifyQuestionIntent(text) {
    const s = String(text || '');
    if (/为什么.*错|不对|干扰|排除|误选|不是[A-D]|选[A-D]/i.test(s)) return '干扰项排雷';
    if (/同时期|同期|时间轴|中外|欧洲|世界|年代|哪一年|先后/i.test(s)) return '时空横向对照';
    if (/本质|根本|原因|影响|因果|实质|直接|为什么会/i.test(s)) return '因果与本质逻辑';
    if (/概念|区别|定义|制度|选必|课本|含义|什么叫/i.test(s)) return '概念与制度辨析';
    if (/口诀|技巧|模板|秒杀|避坑|规律|法则/i.test(s)) return '解题口诀与方法';
    if (/变式|出题|同类|再出|考我|举一反三/i.test(s)) return '变式迁移求练';
    return '史料解读与综合';
  }

  function getAiAskLog() { return loadJson(AI_ASK_LOG_KEY, []); }
  function clearAiAskLog() { saveJson(AI_ASK_LOG_KEY, []); persistFullUserState(); }
  function logAiQuestion(paper, question, userChoice, questionText) {
    const txt = String(questionText || '').trim();
    if (!txt) return null;
    const log = getAiAskLog();
    const entry = {
      id: `ask_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      qid: question?.id || '',
      paperId: paper?.id || '',
      paperTitle: paper?.title || '',
      questionText: txt,
      intent: classifyQuestionIntent(txt),
      tags: question?.tags || {},
      userChoice: userChoice || '',
      answer: question?.answer || '',
      isWrong: Boolean(userChoice && question?.answer && userChoice !== question.answer),
      time: new Date().toLocaleString('zh-CN'),
      ts: Date.now()
    };
    log.unshift(entry);
    saveJson(AI_ASK_LOG_KEY, log.slice(0, 200));
    persistFullUserState();
    return entry;
  }

  function getSavedDiagnoses() { return loadJson(AI_DIAGNOSES_KEY, []); }
  function deleteDiagnosis(id) {
    saveJson(AI_DIAGNOSES_KEY, getSavedDiagnoses().filter((x) => x.id !== id));
    persistFullUserState();
  }
  function getSavedStudyGuides() { return loadJson(STUDY_GUIDES_KEY, []); }
  function deleteStudyGuide(id) {
    saveJson(STUDY_GUIDES_KEY, getSavedStudyGuides().filter((x) => x.id !== id));
    persistFullUserState();
  }

  // 全量学习者认知画像聚合引擎（融合错题7维 + 遗忘曲线复发 + 每次向AI提过的真实问题！）
  function buildCognitiveProfile() {
    const srs = getSrsSummary();
    const notes = getAllErrorNotes();
    const askLog = getAiAskLog();
    const chatsMap = getQuestionChatsMap();

    const eraMap = {};
    const regMap = {};
    const dimMap = {};
    const tbMap = {};
    const errMap = {};
    const topicMap = {};
    const intentMap = {};

    const bump = (obj, key, weight = 1) => {
      if (!key) return;
      if (!obj[key]) obj[key] = { name: key, count: 0, weight: 0 };
      obj[key].count += 1;
      obj[key].weight = Number((obj[key].weight + weight).toFixed(1));
    };

    notes.forEach((n) => {
      const s = ensureSrs(n);
      // 活跃题和反复遗忘题拥有更高诊断权重，已斩杀题保留 0.5 历史痕迹权重
      const w = s.status === 'killed' ? 0.6 : (1.2 + (s.lapseCount || 0) * 1.5);
      const t = n.tags || {};
      bump(eraMap, t.era, w);
      bump(regMap, t.region, w);
      bump(dimMap, t.dimension, w);
      bump(tbMap, t.textbook, w);
      (t.errorTypes || []).forEach((et) => bump(errMap, et, w));
      (t.topics || []).forEach((tp) => bump(topicMap, tp, w));
    });

    // 同时汇总所有向 AI 提过的问题（含历史 chat 窗口中的用户消息）
    const combinedAsks = [...askLog];
    if (!combinedAsks.length) {
      Object.entries(chatsMap).forEach(([qid, msgs]) => {
        (msgs || []).filter((m) => m.role === 'user').forEach((m) => {
          combinedAsks.push({
            qid,
            questionText: m.text,
            intent: classifyQuestionIntent(m.text),
            tags: getErrorNote(qid)?.tags || {},
            time: m.time || ''
          });
        });
      });
    }

    combinedAsks.forEach((a) => {
      bump(intentMap, a.intent || classifyQuestionIntent(a.questionText), 1);
      const t = a.tags || {};
      if (t.era) bump(eraMap, t.era, 0.5);
      if (t.dimension) bump(dimMap, t.dimension, 0.5);
      (t.errorTypes || []).forEach((et) => bump(errMap, et, 0.5));
    });

    const sortBucket = (obj) => Object.values(obj).sort((a, b) => b.weight - a.weight || b.count - a.count);
    const topEras = sortBucket(eraMap);
    const topRegions = sortBucket(regMap);
    const topDimensions = sortBucket(dimMap);
    const topTextbooks = sortBucket(tbMap);
    const topErrorTypes = sortBucket(errMap);
    const topTopics = sortBucket(topicMap);
    const askIntents = sortBucket(intentMap).map((x) => ({
      ...x,
      diagnosis: ASK_INTENT_DIAGNOSIS[x.name] || ASK_INTENT_DIAGNOSIS['史料解读与综合']
    }));

    const stubbornQuestions = notes
      .filter((n) => (n.srs?.lapseCount || 0) > 0 || (n.qaHistory || []).length >= 2)
      .sort((a, b) => ((b.srs?.lapseCount || 0) - (a.srs?.lapseCount || 0)) || ((b.qaHistory?.length || 0) - (a.qaHistory?.length || 0)))
      .slice(0, 6);

    // 匹配本地 217 课本节点中的靶向补弱知识点
    const allEvs = getAllEvents();
    const eraTagToIds = {
      '先秦': ['ancient_origin'],
      '秦汉': ['imperial_early'],
      '魏晋隋唐': ['imperial_early', 'medieval_flourish'],
      '宋元': ['medieval_flourish'],
      '明清': ['early_modern'],
      '晚清民国': ['industrial_19c', 'interwar_ww2'],
      '现代中国': ['cold_war', 'contemporary'],
      '世界古代': ['ancient_origin', 'imperial_early', 'medieval_flourish'],
      '世界近代': ['early_modern', 'industrial_19c'],
      '世界现代': ['interwar_ww2', 'cold_war', 'contemporary']
    };
    const targetEraName = topEras[0]?.name || '明清';
    const targetEraIds = eraTagToIds[targetEraName] || ['early_modern', 'industrial_19c'];
    const recommendedEvents = allEvs
      .filter((e) => targetEraIds.includes(e.era))
      .sort((a, b) => (a.tier === 'darkhorse' ? -1 : 1) - (b.tier === 'darkhorse' ? -1 : 1))
      .slice(0, 8);

    return {
      srs,
      totalNotes: notes.length,
      totalAsks: combinedAsks.length,
      recentAsks: combinedAsks.slice(0, 12),
      topEras,
      topRegions,
      topDimensions,
      topTextbooks,
      topErrorTypes,
      topTopics,
      askIntents,
      stubbornQuestions,
      recommendedEvents,
      isPoolCleared: srs.total > 0 && srs.active === 0,
      hasData: notes.length > 0 || combinedAsks.length > 0
    };
  }

  function buildDiagnosisPrompt(profile) {
    const compact = {
      srsProgress: {
        totalWrongRecorded: profile.srs.total,
        activeInCurve: profile.srs.active,
        dueToday: profile.srs.due,
        killedGraduated: profile.srs.killed,
        graduationRate: `${profile.srs.graduationRate}%`
      },
      weakErasTop4: profile.topEras.slice(0, 4),
      weakRegionsTop3: profile.topRegions.slice(0, 3),
      weakDimensionsTop3: profile.topDimensions.slice(0, 3),
      weakTextbooksTop3: profile.topTextbooks.slice(0, 3),
      logicalErrorTypesTop5: profile.topErrorTypes.slice(0, 5),
      weakTopicsTop6: profile.topTopics.slice(0, 6),
      studentAskHabitIntents: profile.askIntents.slice(0, 4).map((x) => ({ intent: x.name, times: x.count })),
      recentQuestionsAskedToAI: profile.recentAsks.slice(0, 10).map((a) => ({
        question: a.questionText,
        intent: a.intent,
        era: a.tags?.era || '',
        errorTypes: a.tags?.errorTypes || []
      })),
      stubbornRepeatErrors: profile.stubbornQuestions.map((q) => ({
        stemPreview: q.stem.slice(0, 60),
        lapseCount: q.srs?.lapseCount || 0,
        errorTypes: q.tags?.errorTypes || []
      }))
    };
    return `请充当拥有 15 年教龄的新高考历史特级教研员与学习科学专家，严格对照 2019/2020 统编版高中历史五册教材，深度分析以下学生的真实历史学习数据（包含错题 7 维分布、艾宾浩斯遗忘曲线复发记录、以及该生在刷题过程中反复向 AI 提出的问题原文与提问方式）：\n\n【学生真实学习认知画像 JSON】\n${JSON.stringify(compact, null, 2)}\n\n请输出一份直击痛点、结构清晰的《个人历史学习诊断与逻辑纠偏报告》（600字左右）：\n1. **核心薄弱时空与教材板块（Top 3）**：指出失分与复发最集中的分期、区域、教材分册及背后知识断层；\n2. **高频逻辑错误病根剖析（结合他的 AI 提问方式！）**：剖析他最容易掉入哪 2–3 种命题逻辑陷阱（时空错位/概念混淆/现象当本质/绝对化陷阱/材料误读等），点出他提问习惯暴露出的思维特征；\n3. **考场 3 步纠偏硬动作**：给出下次做历史选择题可直接执行的 3 步排雷流程；\n4. **下阶段靶向出题与复习处方**：明确建议接下来优先用 AI 靶向出哪类变式题、补哪张时空对比表。`;
  }

  function buildLocalDiagnosisReport(profile) {
    const topEraTxt = profile.topEras.slice(0, 3).map((x) => `**${x.name}**（权重 ${x.weight}，${x.count}次）`).join('、') || '暂无显著薄弱分期（可先刷套卷或直接指定薄弱时段）';
    const topTbTxt = profile.topTextbooks.slice(0, 3).map((x) => `**${x.name}**（${x.count}次）`).join('、') || '统编五册均衡';
    const topErrTxt = profile.topErrorTypes.slice(0, 3).map((x) => `**${x.name}**（权重 ${x.weight}）`).join('、') || '时空错位、概念混淆';
    const topIntent = profile.askIntents[0];
    const recentAskSample = profile.recentAsks.slice(0, 3).map((a) => `「${a.questionText.slice(0, 48)}」`).join('；');

    return [
      `### 1. 核心薄弱时空与教材断层`,
      `- **高危失分分期**：${topEraTxt}`,
      `- **高频失分教材分册**：${topTbTxt}`,
      `- **遗忘曲线健康度**：累计沉淀错题 **${profile.srs.total}** 道，已彻底卡掉毕业 **${profile.srs.killed}** 道（毕业率 **${profile.srs.graduationRate}%**），仍有 **${profile.srs.active}** 道在遗忘曲线中滚轮复习${profile.stubbornQuestions.length ? `，其中 **${profile.stubbornQuestions.length}** 道属于反复遗忘顽固题` : ''}。`,
      ``,
      `### 2. 高频逻辑病根与 AI 提问行为剖析`,
      `- **最易踩坑的逻辑错误**：${topErrTxt}。`,
      topIntent
        ? `- **从你的 ${profile.totalAsks} 次 AI 提问习惯看思维特征**：你最高频的提问方式属于 **「${topIntent.name}」**（${topIntent.count}次）——${topIntent.diagnosis}。${recentAskSample ? `\n  - 典型提问样本：${recentAskSample}` : ''}`
        : `- **提问画像待丰富**：目前向 AI 提问记录较少，建议做错后在题下直接追问 DeepSeek / Gemini（比如“为什么不是A？”“这题和选必几哪课有关？”），系统将越用越懂你的思维盲区！`,
      ``,
      `### 3. 考场 3 步审题纠偏硬动作`,
      `1. **第一步·先锁时空锚点**：读题干立刻圈出年份/朝代/空间地点，先在脑中调出该年代的中外阶段特征，一眼砍掉跨时空干扰项；`,
      `2. **第二步·警惕绝对化与现象替代本质**：遇到“彻底/完全/消除/开始(错位)”先打问号，设问问“本质/根本原因”时向经济基础与阶级属性收敛；`,
      `3. **第三步·打通纲要与选必1/2/3**：遇到制度、赋税、法治、货币、物种/商路关键词，立即联动对应选必细目核对细节。`,
      ``,
      `### 4. 下阶段靶向补弱处方`,
      `- 建议立即前往 **「🎯 AI 靶向出题工坊」**，锁定 **【${profile.topEras[0]?.name || '明清 / 近代转型'} × ${profile.topErrorTypes[0]?.name || '时空错位'}】** 生成 3–5 道专项变式真题进行压力测试；`,
      `- 同步前往 **「📚 AI 专属复习讲义」** 生成专属时空对比与避坑清单，并将重点薄弱节点（${profile.recommendedEvents.slice(0, 3).map((e) => `${e.dateLabel} ${e.title}`).join('、')}）放到「交互对比时间轴」里一键隐藏默写 2 遍！`
    ].join('\n');
  }

  async function runCognitiveDiagnosis() {
    const profile = buildCognitiveProfile();
    const activeAi = getActiveAiInfo();
    const prompt = buildDiagnosisPrompt(profile);
    let text = '';
    let mode = 'local_profile';
    let model = 'local-pep-217';
    if (activeAi.provider !== 'local' && activeAi.apiKey) {
      const res = await callAiTransport(
        activeAi.provider,
        activeAi,
        '你是拥有15年教龄的新高考历史特级教研员与学习科学专家，严格采用统编版五册高中历史课本口径。',
        [{ role: 'user', content: prompt }],
        false
      );
      text = res.text;
      mode = activeAi.provider;
      model = res.model;
    } else {
      text = buildLocalDiagnosisReport(profile);
    }

    const record = {
      id: `diag_${Date.now()}`,
      time: new Date().toLocaleString('zh-CN'),
      ts: Date.now(),
      mode,
      model,
      topEra: profile.topEras[0]?.name || '全通史综合',
      topError: profile.topErrorTypes[0]?.name || '时空错位',
      totalNotes: profile.totalNotes,
      totalAsks: profile.totalAsks,
      graduationRate: profile.srs.graduationRate,
      content: text
    };
    const list = [record, ...getSavedDiagnoses()].slice(0, 20);
    saveJson(AI_DIAGNOSES_KEY, list);
    persistFullUserState();
    return record;
  }

  function buildTargetedQuizPrompt(opts = {}) {
    const profile = buildCognitiveProfile();
    const count = Number(opts.count) || 3;
    const focusEra = opts.focusEra && opts.focusEra !== 'auto' ? opts.focusEra : (profile.topEras[0]?.name || '明清');
    const focusError = opts.focusErrorType && opts.focusErrorType !== 'auto' ? opts.focusErrorType : (profile.topErrorTypes[0]?.name || '时空错位');
    const difficulty = opts.difficulty || '新高考标准';
    const recentAskTxt = profile.recentAsks.slice(0, 6).map((a) => `${a.questionText}（${a.intent}）`).join('；') || '聚焦时空定位与概念辨析';
    const nodeTxt = profile.recommendedEvents.slice(0, 6).map((e) => `${e.dateLabel}[${getRegion(e.region).short}]${e.title}(${e.textbook})`).join('；');

    return `请充当新高考历史命题专家（严格忠实 2019/2020 统编版高中历史五册教材，绝不引入超纲大学冷僻细节）。
请根据以下学生的薄弱点、高频逻辑错误与平时向 AI 提问的困惑，专门命制 ${count} 道全新高仿真新高考历史选择题：

- 重点攻克时空分期：${focusEra}
- 重点打击逻辑错误：${focusError}
- 学生平时高频困惑与提问特征：${recentAskTxt}
- 关联统编课本锚点：${nodeTxt}
- 难度设定：${difficulty}
${opts.extraNote ? `- 学生额外指定要求：${opts.extraNote}` : ''}

【硬性要求】
1. 必须采用真实史料情境/数据/史论观点设问，干扰项精准复现「${focusError}」等常见命题陷阱；
2. 仅输出一个合法的纯 JSON 对象（不要任何 Markdown 以外的闲聊文字），结构严格如下：
{
  "title": "AI靶向攻坚卷·${focusEra}×${focusError}（${count}题）",
  "year": ${new Date().getFullYear()},
  "regionTag": "AI靶向卷",
  "difficulty": "${difficulty}",
  "description": "基于你的遗忘曲线与AI提问画像专项定制：主攻${focusEra}与${focusError}",
  "questions": [
    {
      "id": "ai_target_q1",
      "no": 1,
      "stem": "完整史料题干与设问（ ）",
      "options": { "A": "选项A", "B": "选项B", "C": "选项C", "D": "选项D" },
      "answer": "C",
      "analysis": "严格按统编课本表述的总析",
      "distractors": { "A": "陷阱原因", "B": "陷阱原因", "C": "正确依据", "D": "陷阱原因" },
      "yearAnchor": 1861,
      "linkedEventIds": [],
      "tags": {
        "era": "${focusEra}",
        "region": "中国",
        "dimension": "政治与制度",
        "textbook": "纲要上",
        "errorTypes": ["${focusError}"],
        "topics": ["#AI靶向补弱", "#${focusEra}攻坚"]
      }
    }
  ]
}`;
  }

  function synthesizeLocalTargetedPaper(opts = {}) {
    const profile = buildCognitiveProfile();
    const count = Math.min(6, Math.max(2, Number(opts.count) || 3));
    const focusEra = opts.focusEra && opts.focusEra !== 'auto' ? opts.focusEra : (profile.topEras[0]?.name || '明清');
    const focusError = opts.focusErrorType && opts.focusErrorType !== 'auto' ? opts.focusErrorType : (profile.topErrorTypes[0]?.name || '时空错位');
    const allEvs = getAllEvents();
    const shuffleArr = (arr) => {
      const a = [...arr];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };

    const eraMap = {
      '先秦': ['ancient_origin'],
      '秦汉': ['imperial_early'],
      '魏晋隋唐': ['imperial_early', 'medieval_flourish'],
      '宋元': ['medieval_flourish'],
      '明清': ['early_modern'],
      '晚清民国': ['industrial_19c', 'interwar_ww2'],
      '现代中国': ['cold_war', 'contemporary'],
      '世界古代': ['ancient_origin', 'imperial_early', 'medieval_flourish'],
      '世界近代': ['early_modern', 'industrial_19c'],
      '世界现代': ['interwar_ww2', 'cold_war', 'contemporary']
    };
    const dimLabelMap = { politics: '政治与制度', economy: '经济与社会', culture: '思想科技文化', diplomacy: '外交与国际格局' };
    const regLabelMap = {
      china: '中国', west_europe: '西欧', east_europe: '俄苏东欧', americas: '美洲',
      asia_other: '亚太南亚', mena: '西亚北非', africa: '非洲', global: '全球体系'
    };
    const eraIds = eraMap[focusEra] || ['early_modern', 'industrial_19c'];
    let pool = shuffleArr(allEvs.filter((e) => eraIds.includes(e.era)));
    if (pool.length < count) pool = shuffleArr(allEvs);
    const chosen = pool.slice(0, count);
    const tsId = Date.now();
    const keys = ['A', 'B', 'C', 'D'];

    const questions = chosen.map((ev, idx) => {
      const peers = getSynchronousPeers(ev, 2);
      const wrongPool = shuffleArr(allEvs.filter((x) => x.id !== ev.id && x.era !== ev.era)).slice(0, 3);
      const isSyncStyle = idx % 2 === 1 && peers.length > 0;

      if (isSyncStyle) {
        const rightPeer = peers[0];
        const distEvs = shuffleArr(allEvs.filter((x) => x.id !== ev.id && x.id !== rightPeer.id && Math.abs(x.year - ev.year) > 80)).slice(0, 3);
        const optEvs = shuffleArr([rightPeer, ...distEvs]);
        const options = {};
        const distractors = {};
        let answer = 'A';
        optEvs.forEach((o, i) => {
          const k = keys[i];
          options[k] = `【${getRegion(o.region).short}】${o.title}`;
          if (o.id === rightPeer.id) {
            answer = k;
            distractors[k] = `正确！${rightPeer.dateLabel} 与 ${ev.dateLabel} 处于同一历史时空截面（${rightPeer.textbook}）。`;
          } else {
            distractors[k] = `时空错位陷阱：${o.title} 发生于 ${o.dateLabel}，与题干 ${ev.dateLabel} 明显不在同一历史阶段。`;
          }
        });
        return {
          id: `ai_loc_${tsId}_q${idx + 1}`,
          no: idx + 1,
          stem: `【AI靶向·时空横轴攻坚】某历史研究小组整理「${ev.dateLabel} · ${ev.title}」的同期中外背景资料时发现：“${ev.summary}”。与该事件几乎同时期在世界其他地区发生的历史大事是（ ）`,
          options,
          answer,
          analysis: `紧扣统编教材「${ev.textbook}」与「${rightPeer.textbook}」横向联动：${ev.dateLabel}【${getRegion(ev.region).short}】${ev.title}，同期【${getRegion(rightPeer.region).short}】正发生 ${rightPeer.dateLabel} ${rightPeer.title}。考眼：${ev.gaokaoFocus}`,
          distractors,
          yearAnchor: ev.year,
          linkedEventIds: [ev.id, rightPeer.id],
          tags: {
            era: focusEra,
            region: regLabelMap[ev.region] || '中国',
            dimension: dimLabelMap[ev.dimensions?.[0]] || '政治与制度',
            textbook: (ev.textbook || '').match(/纲要[上下]|选必[123]/)?.[0] || '纲要上',
            errorTypes: [focusError, '时空错位'].filter((v, i, a) => a.indexOf(v) === i),
            topics: ['#AI靶向补弱', '#中外同期共振']
          }
        };
      }

      // Style 2: 史料特征/考眼精准辨析题
      const optEvs = shuffleArr([ev, ...wrongPool]);
      const options = {};
      const distractors = {};
      let answer = 'A';
      optEvs.forEach((o, i) => {
        const k = keys[i];
        options[k] = `${o.dateLabel} · ${o.title}（${getRegion(o.region).short}）`;
        if (o.id === ev.id) {
          answer = k;
          distractors[k] = `正确！精准对应 ${ev.textbook} 核心考点：${ev.gaokaoFocus}`;
        } else {
          distractors[k] = `${focusError}干扰：该项发生于 ${o.dateLabel}（${o.textbook}），主要史实为「${o.summary.slice(0, 32)}…」，与题干不符。`;
        }
      });
      return {
        id: `ai_loc_${tsId}_q${idx + 1}`,
        no: idx + 1,
        stem: `【AI靶向·${focusError}排雷】统编高中历史教材记载了某一重要历史节点的特征：“${ev.summary}”。据此推断，该史料直接指向的准确时空事件是（ ）`,
        options,
        answer,
        analysis: `依据 ${ev.textbook}：正确答案 ${answer} 为 ${ev.dateLabel} · ${ev.title}。高考核心考眼：${ev.gaokaoFocus}`,
        distractors,
        yearAnchor: ev.year,
        linkedEventIds: [ev.id],
        tags: {
          era: focusEra,
          region: regLabelMap[ev.region] || '中国',
          dimension: dimLabelMap[ev.dimensions?.[0]] || '政治与制度',
          textbook: (ev.textbook || '').match(/纲要[上下]|选必[123]/)?.[0] || '纲要上',
          errorTypes: [focusError],
          topics: ['#AI靶向补弱', `#${focusEra}攻坚`]
        }
      };
    });

    const paper = importExamPaper({
      id: `paper_ai_target_${tsId}`,
      title: `AI靶向攻坚卷·${focusEra}×${focusError}（${questions.length}题）`,
      year: new Date().getFullYear(),
      regionTag: 'AI靶向卷',
      difficulty: opts.difficulty || '新高考标准',
      description: `基于你的薄弱画像（主攻：${focusEra} / ${focusError}）由本地统编 217 节点时空库实时合成；接入 DeepSeek/Gemini 后可全自动命制更丰富新史料原创题！`,
      questions
    });
    paper.isAiTargeted = true;
    return paper;
  }

  async function generateTargetedExamPaper(opts = {}) {
    const activeAi = getActiveAiInfo();
    if (activeAi.provider !== 'local' && activeAi.apiKey) {
      const prompt = buildTargetedQuizPrompt(opts);
      const res = await callAiTransport(
        activeAi.provider,
        activeAi,
        '你是严谨的新高考历史命题专家，严格遵循统编五册高中教材，只输出合法 JSON 对象。',
        [{ role: 'user', content: prompt }],
        false
      );
      const raw = res.text.trim();
      const firstBrace = raw.indexOf('{');
      const lastBrace = raw.lastIndexOf('}');
      if (firstBrace === -1 || lastBrace === -1) {
        throw new Error('模型未返回标准 JSON 结构，请重试或复制提示词手动校验。');
      }
      const parsed = JSON.parse(raw.slice(firstBrace, lastBrace + 1));
      parsed.id = `paper_ai_${Date.now()}`;
      parsed.regionTag = parsed.regionTag || 'AI靶向卷';
      const imported = importExamPaper(parsed);
      return { mode: 'live_api', provider: activeAi.provider, model: res.model, paper: imported };
    }
    const paper = synthesizeLocalTargetedPaper(opts);
    return { mode: 'local_synthesized', provider: 'local', model: 'local-pep-217', paper };
  }

  function buildStudyGuidePrompt(opts = {}) {
    const profile = buildCognitiveProfile();
    const styleNames = {
      logic_playbook: '高频逻辑陷阱排雷手册',
      spatiotemporal_table: '薄弱时段中外时空对照讲义',
      concept_essay: '易混概念辨析与12分论述高分模板'
    };
    const styleLabel = styleNames[opts.style] || styleNames.logic_playbook;
    const focusEra = opts.focusEra && opts.focusEra !== 'auto' ? opts.focusEra : (profile.topEras[0]?.name || '明清');
    const focusErr = opts.focusErrorType && opts.focusErrorType !== 'auto' ? opts.focusErrorType : (profile.topErrorTypes[0]?.name || '时空错位');
    const askSummary = profile.recentAsks.slice(0, 8).map((a) => `- [${a.intent}] ${a.questionText}`).join('\n') || '- 暂无提问记录，聚焦重点薄弱模块';
    const anchors = profile.recommendedEvents.slice(0, 8).map((e) => `- ${e.dateLabel} [${getRegion(e.region).short}] ${e.title}（${e.textbook}）：${e.summary}`).join('\n');

    return `请充当高中历史金牌教研员，严格依据 2019/2020 统编版五册高中历史教材，根据以下学生的错题分布、艾宾浩斯反复遗忘点与平时向 AI 提问的困惑，为他量身编写一份高密度 Markdown《个人定制历史补弱复习讲义》：

- 讲义主题风格：${styleLabel}
- 重点薄弱时空：${focusEra}（其余高危分期：${profile.topEras.slice(1, 3).map((x) => x.name).join('、') || '全通史联动'}）
- 高频逻辑错因：${focusErr}
- 他最近反复向 AI 追问的问题：
${askSummary}
- 关联课本时空锚点：
${anchors}

请严格按以下 5 大模块输出（语言精练、全是得分干货）：
## 一、你的专属薄弱地图与防坑总纲
## 二、核心时空纵横对照表（Markdown 表格：时间 | 中国/区域A | 同时期世界/区域B | 教材出处 | 高考考眼）
## 三、高频易混概念与「${focusErr}」陷阱逐组拆雷（含秒杀口诀）
## 四、结合你平时提问习惯的「审题排雷清单」
## 五、可直接套用的 12 分历史论述题高分论点句（2–3 句）`;
  }

  function compileLocalStudyGuide(opts = {}) {
    const profile = buildCognitiveProfile();
    const focusEra = opts.focusEra && opts.focusEra !== 'auto' ? opts.focusEra : (profile.topEras[0]?.name || '明清');
    const focusErr = opts.focusErrorType && opts.focusErrorType !== 'auto' ? opts.focusErrorType : (profile.topErrorTypes[0]?.name || '时空错位');
    const evs = profile.recommendedEvents.slice(0, 6);
    const notesSample = getAllErrorNotes().slice(0, 4);

    const tableRows = evs.map((e) => {
      const peers = getSynchronousPeers(e, 1);
      const peerTxt = peers[0] ? `${peers[0].dateLabel} [${getRegion(peers[0].region).short}] ${peers[0].title}` : '可于对比台横向检索';
      return `| ${e.dateLabel} | 【${getRegion(e.region).short}】**${e.title}** | ${peerTxt} | ${e.textbook} | ${e.gaokaoFocus} |`;
    }).join('\n');

    const askBullets = profile.recentAsks.slice(0, 5).map((a) => `- **[${a.intent}]** 你曾追问：“${a.questionText}” → 建议复习时先自问「时间锚点 + 教材出处 + 本质动因」三要素。`).join('\n')
      || `- 平时在题下向 DeepSeek / Gemini 多追问，系统会自动把你的核心疑惑提炼进此处！`;

    const noteBullets = notesSample.length
      ? notesSample.map((n, i) => `${i + 1}. **【${n.tags?.era || ''} · ${(n.tags?.errorTypes || []).join('/')}】** ${n.stem.slice(0, 55)}…\n   - 正解：**${n.answer}** ｜ 复盘要点：${(n.noteBody || n.analysis || '').slice(0, 140)}`).join('\n')
      : '- 当前错题本较干净，可重点围绕上方时空对照表进行「交互对比时间轴」隐藏知识点抽背。';

    return [
      `# 📚 史纬专属复习讲义：${focusEra} × 攻克「${focusErr}」`,
      `> 生成时间：${new Date().toLocaleString('zh-CN')} ｜ 严格对齐 2019/2020 统编版高中历史五册教材`,
      ``,
      `## 一、你的专属薄弱地图与防坑总纲`,
      `- **当前最需攻克的时空板块**：**${focusEra}**（累计错题毕业率 **${profile.srs.graduationRate}%**，待刷活跃错题 **${profile.srs.active}** 道）。`,
      `- **核心逻辑病根**：**${focusErr}**${profile.askIntents[0] ? `；从你的提问方式看，你在 **「${profile.askIntents[0].name}」** 上提问最多（${profile.askIntents[0].count}次）` : ''}。`,
      `- **提分抓手**：用“时间锚点锁定阶段特征 → 排除绝对化与跨期干扰 → 关联选必细目”三步闭环彻底消灭同类失分。`,
      ``,
      `## 二、核心时空纵横对照表（建议遮住右列抽背）`,
      `| 时间 | 核心事件（统编课本） | 同时期跨区共振 | 教材出处 | 高考命题考眼 |`,
      `| --- | --- | --- | --- | --- |`,
      tableRows,
      ``,
      `## 三、你的个人高频错题与提问盲区拆雷`,
      `### 3.1 你曾向 AI 提过的重点困惑`,
      askBullets,
      ``,
      `### 3.2 重点复盘错题精华`,
      noteBullets,
      ``,
      `## 四、考场防「${focusErr}」审题排雷清单`,
      `- [ ] 圈出题干时间词、空间词与设问限定词（根本/直接/本质/主要）`,
      `- [ ] 核对选项时间是否早于或晚于题干时间锚点（秒杀时空错位）`,
      `- [ ] 警惕“彻底/完全/消除/开始(张冠李戴)”等绝对化表达`,
      `- [ ] 选项若只复述材料局部现象，优先排查是否存在更具本质解释力的选项`,
      ``,
      `## 五、12 分历史论述题可直接套用的高分模板句`,
      `1. **横向大历史观**：*“同一历史截面下，不同文明虽处于相近时间坐标，却因经济基础、社会结构与制度传统的差异走向了截然不同的近代化/治理路径。”*`,
      `2. **纵深演进观**：*“制度变革与思想转型并非孤立事件，而是生产力发展与社会矛盾演变共同推动的必然产物，并在继承传统与回应时代危机中不断调适。”*`
    ].join('\n');
  }

  async function generateStudyGuide(opts = {}) {
    const profile = buildCognitiveProfile();
    const activeAi = getActiveAiInfo();
    const focusEra = opts.focusEra && opts.focusEra !== 'auto' ? opts.focusEra : (profile.topEras[0]?.name || '明清');
    const focusErr = opts.focusErrorType && opts.focusErrorType !== 'auto' ? opts.focusErrorType : (profile.topErrorTypes[0]?.name || '时空错位');
    let content = '';
    let mode = 'local_compiled';
    let model = 'local-pep-217';

    if (activeAi.provider !== 'local' && activeAi.apiKey) {
      const prompt = buildStudyGuidePrompt(opts);
      const res = await callAiTransport(
        activeAi.provider,
        activeAi,
        '你是精通2019/2020统编版高中历史五册教材的金牌高考教研员，擅长编写高密度得分复习讲义。',
        [{ role: 'user', content: prompt }],
        false
      );
      content = res.text;
      mode = activeAi.provider;
      model = res.model;
    } else {
      content = compileLocalStudyGuide(opts);
    }

    const guide = {
      id: `guide_${Date.now()}`,
      title: `专属补弱讲义 · ${focusEra} × ${focusErr}`,
      style: opts.style || 'logic_playbook',
      focusEra,
      focusErrorType: focusErr,
      mode,
      model,
      time: new Date().toLocaleString('zh-CN'),
      ts: Date.now(),
      content
    };
    const list = [guide, ...getSavedStudyGuides()].slice(0, 20);
    saveJson(STUDY_GUIDES_KEY, list);
    persistFullUserState();
    return guide;
  }

  const AXIS_CONFIG_KEY = 'chronoatlas_axis_config_v1';
  function getSavedAxisConfig() { return loadJson(AXIS_CONFIG_KEY, null); }
  function saveAxisConfig(cfg) { saveJson(AXIS_CONFIG_KEY, cfg); }

  function inferEra(year, explicit) {
    if (explicit && meta.eras.some((e) => e.id === explicit)) return explicit;
    const found = meta.eras.find((e) => year >= e.range[0] && year <= e.range[1]);
    return found ? found.id : (year < -221 ? 'ancient_origin' : 'contemporary');
  }

  function getNlmUrl() {
    return localStorage.getItem(NLM_URL_KEY) || 'https://notebook.google.com/';
  }
  function setNlmUrl(u) {
    localStorage.setItem(NLM_URL_KEY, (u || '').trim() || 'https://notebook.google.com/');
  }

  async function syncToLocalServer(endpoint, payload) {
    try {
      if (window.location.protocol === 'file:') return null;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  window.HistoryDB = {
    meta,
    getAllEvents,
    getCustomEvents,
    filterEvents,
    formatYear,
    getRegion,
    getEra,
    getSynchronousPeers,
    detectResonances,
    summarizeSlotByDimensions,
    getNotes,
    saveNote,
    getWrongQuiz,
    addWrongQuiz,
    addCustomEvents,
    updateCustomEvent,
    removeCustomEvent,
    getEventOverrides,
    getDeletedIds,
    restoreAllBuiltInEdits,
    getAllPapers,
    getCustomPapers,
    importExamPaper,
    deleteCustomPaper,
    getExamAttempts,
    recordExamAttempt,
    clearPaperAttempts,
    getErrorNote,
    getErrorNotesMap,
    getAllErrorNotes,
    upsertErrorNoteFromQuestion,
    updateErrorNoteDirect,
    deleteErrorNote,
    getLinkedEventsForQuestion,
    AI_PROVIDER_PRESETS,
    buildQuestionAiPrompt,
    buildQuestionSystemPrompt,
    generateGroundedLocalAnswer,
    askLiveAiOrLocal,
    chatWithQuestionAi,
    testAiProviderConnection,
    getAiApiConfig,
    saveAiApiConfig,
    getActiveAiInfo,
    getQuestionChat,
    saveQuestionChat,
    appendQuestionChat,
    clearQuestionChat,
    SRS_INTERVALS_DAYS,
    SRS_STAGE_LABELS,
    ensureSrs,
    getSrsBadgeInfo,
    getSrsSummary,
    submitSrsReview,
    killErrorNote,
    reviveErrorNote,
    classifyQuestionIntent,
    logAiQuestion,
    getAiAskLog,
    clearAiAskLog,
    buildCognitiveProfile,
    buildDiagnosisPrompt,
    runCognitiveDiagnosis,
    getSavedDiagnoses,
    deleteDiagnosis,
    buildTargetedQuizPrompt,
    generateTargetedExamPaper,
    buildStudyGuidePrompt,
    generateStudyGuide,
    getSavedStudyGuides,
    deleteStudyGuide,
    getSavedAxisConfig,
    saveAxisConfig,
    getNlmUrl,
    setNlmUrl,
    syncToLocalServer
  };
})();
