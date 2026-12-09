/* 视图 5：NotebookLM 网页一键生成工坊 & 双向联动中枢 */
(function () {
  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  const NLM_WEBAPP_PROMPTS = [
    {
      id: 'webapp_full',
      badge: '🌟 推荐首选 · NotebookLM 原生交互网站生成词',
      title: '在 NotebookLM / Gemini Notebook 里直接生成「高考历史时空分布与任意对比交互网站」',
      desc: '把本地 outputs/同步至NotebookLM_历史时空知识源/ 中的 5 份结构化 Markdown 知识源拖入 NotebookLM 后，直接粘贴下方提示词发送，即可在 NotebookLM 内一键生成交互式网页应用（点击 Open in a new tab 使用或分享）！',
      prompt: `请严格基于本笔记本中上传的全部高考历史时空知识源（覆盖统编版《中外历史纲要上/下》与《选择性必修1/2/3》），为我生成一个功能完整、视觉典雅的「高考历史时空分布与多维任意对比」交互式学习网站（Make me an interactive website）。

核心功能与交互要求：
1. 【核心画布：交互式自由组合对比时间轴（最重要！）】
   - 画面中央提供共享年份主轴，支持一键切换：①「↕️ 竖向左右分轨/多轨对齐时间轴」；②「↔️ 横向上下分轨时间轴（主轴上方轨A、下方轨B，如中国在上、西欧在下）」。
   - 支持自由往时间轴上填板块（1~4条轨道任意增删改名，每条轨道可多选中国/西欧/俄苏/美洲/亚洲其他/西亚北非/非洲/全球体系，支持自定义起止年份与常用中外/外外预设一键切换）。
   - **每个时间节点卡片必须具备**：
     (a) 清晰的「年份 + 具体事件名称」；
     (b) 紧跟其下的「简明知识点」区块——支持**全局一键隐藏/展开（默写背诵模式）**以及**单张卡片独立点击展开/收起**；
     (c) 卡片下方内置**「📝 学生行内笔记」**编辑与展示区（可直接在卡片里写笔记并保存到 localStorage）；
     (d) 支持学生在时间轴上点击「➕ 添加时间点」或点击年份刻度直接插入/编辑自定义时间点（含年份、事件、知识点与笔记），立即按真实年份落位到对应轨道。

2. 【全景总表与冷门黑马雷达】
   - 完整收纳来源中的全部历史时间点，用醒目标签区分「🔴 高考必考核心」「🟡 选必延伸」「🟣 冷门/潜在黑马考点」，支持一键「冷门黑马雷达」与关键词检索。

3. 【任意组合深度对比矩阵与同年共振】
   - 自动高亮不同轨道之间的「同年/近距共振节点」（如前594初税亩↔梭伦改革、1689尼布楚条约↔权利法案、1861总理衙门↔农奴制改革↔美国内战、1905废科举/同盟会↔相对论、1971重返联合国↔美元脱钩），并自动生成「政治/经济/文化/外交」四维对比归纳总表。

4. 【时空共振与冷门黑马自测】
   - 内置互动刷题区，支持「同时期跨区配对」「中外事件排序」「冷门黑马排雷」三种高考选择题训练。

视觉风格：典雅史志学术风（暖白宣纸底色 + 朱砂红与藏青配色 + 清晰等宽年份排版），所有文字使用简体中文，确保数据严格忠实于上传来源，不编造年份。`
    },
    {
      id: 'webapp_compare_only',
      badge: '⚖️ 专精版 · 极致对比矩阵微应用',
      title: '生成专注「中外对比 + 外国跨地区/跨时期对比归纳」的专题对比网页',
      desc: '如果你希望 NotebookLM 生成的网页更聚焦在“任意组合横向纵向比较与高考大题论证提纲”，用这段提示词效果最稳！',
      prompt: `请根据本笔记本中的历史时空知识源，帮我做一个专注「历史任意组合对比与阶段特征归纳」的交互式网页（interactive comparison web app）：
1. 左侧可自由添加 2~3 个对比卡片，每个卡片可独立选择【地区（中国/西欧/俄苏/美洲/日印东南亚/西亚北非/非洲/全球）】+【历史时期或自定义年份区间】+【专题维度（制度/经济/思想/外交）】；
2. 右侧实时并排展示所选组合的时间线卡片，并自动在顶部生成一个四维对比总结表格（政治、经济、思想科技、对外联系）与“异同成因分析”；
3. 内置快捷案例按钮：中国vs西欧(1500-1800)、中国vs日本vs俄国(1850-1900)、拉美vs亚洲vs非洲去殖民化、英国vs美国vs法德代议制、第一次vs第二次工业革命；
4. 所有史实年份严格以笔记本来源为准，中文界面，排版清爽易读。`
    },
    {
      id: 'exam_ingest',
      badge: '📥 后期投喂真题专用 · 拆卷转 JSON 规范提示词',
      title: '把任意一份历史真题/模拟卷一键解析为可导入工作台的套卷 JSON',
      desc: '后期你拿到任何省市高考真题或一模卷，直接把卷子文本/PDF 和下方提示词发给 AI，把返回的 JSON 粘进「📝 真题套卷与自测 → 导入新真题套卷」即可自动建卷与建本卷错题本！',
      prompt: `请充当资深高中历史教研员（精通 2019/2020 统编版五册高中历史教材），将我提供的这份历史试卷中的【选择题部分】完整解析并转换为可直接导入「史纬 ChronoAtlas 工作台」的纯 JSON 对象（仅输出合法 JSON，不要附带额外解释）：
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
}`
    },
    {
      id: 'studio_pack',
      badge: '🎨 Studio 多模态配套 · 播客/信息图/闪卡/对比表 CSV',
      title: '同步生成 NotebookLM Studio 对比表 (Data Table) + 闪卡 + 双人音频播客指令',
      desc: '在 NotebookLM 右侧 Studio 面板生成 Data Table、Audio Overview、Quiz 或 Mind Map 时，把下面这段填进「自定义聚焦指令 (Customize)」！',
      prompt: `聚焦高中新高考历史“时空观念”核心素养（严格依据统编版五册高中教材标准口径，不堆砌超纲冷僻细节）：
1. 重点串联“同年/近距跨区域历史共振”（如前536铸刑书/前450十二铜表法、前221秦统一/古典帝国、476西罗马灭亡/494孝文帝改革、646大化改新/贞观之治、751怛罗斯之战、1517宗教改革/王阳明心学、1567-1581白银大帆船与一条鞭法、1644明清易代/1648威斯特伐利亚和约、1689权利法案/尼布楚条约、1776独立宣言与国富论、1861总理衙门/俄农奴制改革/美国内战、1871巴黎公社/德意志统一、1905废科举同盟会/亚洲觉醒、1919巴黎和会/五四运动、1955万隆会议/华约、1971重返联合国/美元脱钩、1978改革开放/新自由主义、1991苏联解体/1992南方谈话）；
2. 专门点出统编五册课本正文里的“选必冷门考点”（如前841国人暴动、前536铸刑书、前14世纪赫梯冶铁、751怛罗斯之战、1066诺曼征服与普通法、1347黑死病、1494教皇子午线、1567隆庆开关、1804海地独立、1816金本位制、1883德国社会保险与美国彭德尔顿法、1896阿杜瓦战役、1928非战公约、1972世界遗产公约、1999 G20）；
3. 用标准高中历史课本表述（① 背景 ② 内容 ③ 影响）提炼每条知识点，并给出 1 句高考大题标准采分结论。`
    }
  ];

  function render(container, app) {
    const DB = window.HistoryDB;
    const all = DB.getAllEvents();
    const darkCount = all.filter((e) => e.tier === 'darkhorse').length;
    const noteCount = Object.keys(DB.getNotes()).length;
    const wrongCount = DB.getWrongQuiz().length;
    const nlmUrl = DB.getNlmUrl();

    app.setTopbar('AI 工坊 (Grok & NotebookLM)', 'xAI Grok 实时共振分析 / 题库解析 + NotebookLM 双向同步');

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;border:1.5px solid rgba(37,99,235,0.4);background:linear-gradient(135deg,rgba(37,99,235,0.06),rgba(124,58,237,0.05));">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <h2 style="font-size:16.5px;margin:0;color:var(--navy);">⚡ xAI Grok Historical Resonance &amp; Event Parser (<code>api.x.ai/v1</code>)</h2>
          <span class="tag" style="background:var(--violet-soft);color:var(--violet);">BYOK · Key stays in sessionStorage only</span>
        </div>
        <p class="hint" style="margin-bottom:10px;">
          Grounds xAI Grok on the verified 5-volume timeline nodes in <code>HistoryDB</code> to synthesize cross-civilization comparisons or parse raw exam/textbook passages directly into importable timeline events.
        </p>
        <div style="display:grid;grid-template-columns:1.3fr 1fr;gap:8px;margin-bottom:10px;">
          <label style="font-size:12px;display:flex;flex-direction:column;gap:4px;">
            <span>xAI API Key</span>
            <input id="grok-hist-key" type="password" autocomplete="off" placeholder="xai-... (never persisted to disk)" style="padding:7px 10px;border:1px solid var(--border-strong);border-radius:8px;background:var(--bg-surface);color:var(--text);" />
          </label>
          <label style="font-size:12px;display:flex;flex-direction:column;gap:4px;">
            <span>Grok Model</span>
            <select id="grok-hist-model" style="padding:7px 10px;border:1px solid var(--border-strong);border-radius:8px;background:var(--bg-surface);color:var(--text);">
              <option value="grok-4">grok-4 (Flagship Synthesis)</option>
              <option value="grok-3-mini">grok-3-mini (Fast &amp; Cost-Efficient)</option>
              <option value="grok-3">grok-3</option>
            </select>
          </label>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:12px;">
          <div style="background:var(--bg-surface);border:1px solid var(--border);border-radius:10px;padding:12px;">
            <strong style="font-size:13.5px;color:var(--accent);">Mode 1 · Cross-Civilization Resonance Analyzer</strong>
            <p class="hint" style="margin:4px 0 8px;">Extract ground-truth nodes from a time window across selected regions and let Grok synthesize a 4-dimension exam comparison &amp; distractor traps.</p>
            <div style="display:flex;gap:6px;align-items:center;margin-bottom:8px;">
              <input id="grok-year-start" type="number" value="1500" style="width:90px;padding:5px 8px;border:1px solid var(--border-strong);border-radius:6px;background:var(--bg-subtle);color:var(--text);" />
              <span>—</span>
              <input id="grok-year-end" type="number" value="1800" style="width:90px;padding:5px 8px;border:1px solid var(--border-strong);border-radius:6px;background:var(--bg-subtle);color:var(--text);" />
              <span style="font-size:11.5px;color:var(--text-muted);">(BCE as negative)</span>
            </div>
            <div id="grok-region-checks" style="display:flex;flex-wrap:wrap;gap:8px;font-size:12px;margin-bottom:10px;">
              ${DB.meta.regions.slice(0, 6).map((r, i) => `
                <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;">
                  <input type="checkbox" value="${r.id}" ${i < 2 ? 'checked' : ''} /> ${esc(r.short)}
                </label>
              `).join('')}
            </div>
            <button class="btn btn-primary btn-sm" id="grok-run-resonance">⚡ Analyze Resonance with Grok</button>
          </div>

          <div style="background:var(--bg-surface);border:1px solid var(--border);border-radius:10px;padding:12px;display:flex;flex-direction:column;">
            <strong style="font-size:13.5px;color:var(--violet);">Mode 2 · Exam / Textbook Passage → Timeline JSON</strong>
            <p class="hint" style="margin:4px 0 8px;">Paste any history question or textbook paragraph; Grok extracts a validated <code>ChronoAtlas</code> node ready to import.</p>
            <textarea id="grok-parse-input" rows="3" placeholder="例如：1581年张居正推行一条鞭法，把田赋、徭役和杂税合并折银征收，客观上促进了白银货币化与商品经济发展。" style="width:100%;padding:7px;border:1px solid var(--border-strong);border-radius:8px;background:var(--bg-subtle);color:var(--text);font-size:12px;margin-bottom:8px;"></textarea>
            <div style="display:flex;gap:8px;margin-top:auto;flex-wrap:wrap;">
              <button class="btn btn-violet btn-sm" id="grok-run-parse">⚡ Parse Event JSON</button>
              <button class="btn btn-sm" id="grok-import-parsed" style="display:none;">➕ Import Directly into Timeline</button>
            </div>
          </div>
        </div>

        <div id="grok-hist-output" style="display:none;margin-top:12px;padding:12px;border-radius:10px;border:1px solid var(--border-strong);background:var(--bg-surface);font-size:12.5px;line-height:1.65;white-space:pre-wrap;"></div>
      </div>

      <div class="nlm-hero">
        <h2>🤖 结合 NotebookLM 生成与迭代你的专属历史学习网站（双轨工作流）</h2>
        <p style="font-size:13px;color:var(--text-2);line-height:1.65;">
          你既可以直接使用当前这套离线全功能网站（<strong>史纬 ChronoAtlas</strong>，已完整收纳 <strong>${all.length}</strong> 条高考主干+选必+<strong>${darkCount}</strong> 条冷门黑马节点），也可以按下方 <strong>3 步零门槛流程</strong>，把导出的结构化 Markdown 知识源喂进 <strong>NotebookLM / Gemini Notebook</strong>，利用其原生交互网页与 Studio 能力，在 NotebookLM 内部直接生成同款可分享交互网站、对比数据表、音频播客与溯源问答！
        </p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:center;">
          <input id="nlm-bound-url" value="${esc(nlmUrl)}" placeholder="粘贴你的历史 NotebookLM 笔记本链接…" style="flex:1;min-width:240px;padding:7px 11px;border:1px solid var(--border-strong);border-radius:8px;background:var(--bg-surface);color:var(--text);font-size:12.5px;" />
          <button class="btn btn-sm" id="nlm-save-url">💾 保存笔记本绑定</button>
          <a class="btn btn-sm btn-violet" id="nlm-launch-link" href="${esc(nlmUrl)}" target="_blank" rel="noopener">🚀 打开 NotebookLM ↗</a>
        </div>
      </div>

      <!-- 3-Step Action Guide -->
      <div class="card" style="margin-bottom:16px;">
        <h3 style="font-family:var(--font-serif);font-size:16px;margin-bottom:10px;">🧭 3 步把本知识库变成 NotebookLM 内部交互网站</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;font-size:12.5px;">
          <div style="background:var(--bg-subtle);border:1px solid var(--border);border-radius:10px;padding:11px 12px;">
            <strong style="color:var(--accent);">第 1 步 · 灌入结构化知识源</strong>
            <p style="margin-top:4px;color:var(--text-2);">打开工作区 <code>outputs/同步至NotebookLM_历史时空知识源/</code>，把 <code>01~05</code> 号 Markdown 资料拖入新建的 NotebookLM 历史笔记本（或点下方按钮一键导出最新含你笔记/自定义节点的完整源）。</p>
          </div>
          <div style="background:var(--bg-subtle);border:1px solid var(--border);border-radius:10px;padding:11px 12px;">
            <strong style="color:var(--violet);">第 2 步 · 粘贴元提示词生成网页</strong>
            <p style="margin-top:4px;color:var(--text-2);">点击下方「📋 一键复制网页生成提示词」，在 NotebookLM 对话框直接发送，等待其编译完成后点击 <strong>Open in a new tab</strong> 即可在 NotebookLM 内运行并分享！</p>
          </div>
          <div style="background:var(--bg-subtle);border:1px solid var(--border);border-radius:10px;padding:11px 12px;">
            <strong style="color:var(--emerald);">第 3 步 · 双向沉淀闭环</strong>
            <p style="margin-top:4px;color:var(--text-2);">把你在本地网站记的 <strong>${noteCount}</strong> 条笔记和 <strong>${wrongCount}</strong> 条错题一键同步回 NotebookLM 追问；再把 NotebookLM 新挖出的冷门考点 JSON 导回本网站永久扩充！</p>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
          <button class="btn btn-primary btn-sm" id="nlm-export-full-md">📥 导出全库时空知识源 (.md 下载+落盘)</button>
          <button class="btn btn-sm" id="nlm-export-delta-md">📓 导出我的笔记+错题增量包 (.md)</button>
          <button class="btn btn-sm" id="nlm-open-import-modal">➕ 把 NotebookLM 生成的新考点 JSON 导入本站</button>
        </div>
        <div id="nlm-sync-feedback" style="font-size:12px;color:var(--emerald);margin-top:7px;"></div>
      </div>

      <!-- Ready-to-copy Prompts -->
      <div class="nlm-grid">
        ${NLM_WEBAPP_PROMPTS.map((item) => `
          <div class="card" style="display:flex;flex-direction:column;">
            <span class="tag" style="background:var(--violet-soft);color:var(--violet);width:fit-content;margin-bottom:6px;">${esc(item.badge)}</span>
            <h3 style="font-size:14.5px;line-height:1.4;">${esc(item.title)}</h3>
            <p class="hint" style="margin-top:5px;">${esc(item.desc)}</p>
            <pre class="prompt-pre">${esc(item.prompt)}</pre>
            <div style="margin-top:auto;display:flex;gap:8px;">
              <button class="btn btn-violet btn-sm" data-copy-prompt="${item.id}">📋 一键复制此提示词</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;

    container.querySelector('#nlm-save-url').onclick = () => {
      const u = container.querySelector('#nlm-bound-url').value.trim();
      DB.setNlmUrl(u);
      container.querySelector('#nlm-launch-link').href = DB.getNlmUrl();
      app.toast('✅ 已保存你的 NotebookLM 历史笔记本链接');
    };

    container.querySelectorAll('[data-copy-prompt]').forEach((btn) => {
      btn.onclick = () => {
        const found = NLM_WEBAPP_PROMPTS.find((x) => x.id === btn.dataset.copyPrompt);
        if (found) app.copyText(found.prompt, '已复制 NotebookLM 网页/Studio 生成提示词！');
      };
    });

    container.querySelector('#nlm-export-full-md').onclick = async () => {
      const md = app.buildFullKnowledgeMarkdown();
      app.downloadTextFile('史纬ChronoAtlas_全量高考历史时空知识源.md', md);
      const res = await DB.syncToLocalServer('/api/export-nlm-source', {
        filename: '实时导出_全量高考历史时空知识源.md',
        content: md
      });
      const fb = container.querySelector('#nlm-sync-feedback');
      fb.textContent = res && res.ok
        ? `✅ 已下载 .md 并同步写入工作区：outputs/同步至NotebookLM_历史时空知识源/${res.filename}`
        : '✅ 已触发 .md 文件下载，可直接拖入 NotebookLM 作为知识来源！';
    };

    container.querySelector('#nlm-export-delta-md').onclick = async () => {
      const md = app.buildPersonalDeltaMarkdown();
      app.copyText(md, '已复制个人笔记与错题增量包 Markdown！');
      app.downloadTextFile('史纬ChronoAtlas_个人笔记与错题增量包.md', md);
      const res = await DB.syncToLocalServer('/api/export-nlm-source', {
        filename: '个人增量_笔记与时空错题包.md',
        content: md
      });
      const fb = container.querySelector('#nlm-sync-feedback');
      fb.textContent = res && res.ok
        ? `✅ 个人增量包已落盘至 outputs/同步至NotebookLM_历史时空知识源/${res.filename} 并复制到剪贴板！`
        : '✅ 已下载并复制个人笔记/错题增量包，直接粘进 NotebookLM 追问即可！';
    };

    container.querySelector('#nlm-open-import-modal').onclick = () => app.openImportModal('json');

    // xAI Grok Historical Resonance & Event Parser handlers
    const GROK_SESSION_KEY = 'chronoatlas_xai_api_key_session';
    const grokKeyEl = container.querySelector('#grok-hist-key');
    const grokModelEl = container.querySelector('#grok-hist-model');
    const grokOutEl = container.querySelector('#grok-hist-output');
    const grokImportBtn = container.querySelector('#grok-import-parsed');
    let lastParsedEvent = null;

    try {
      const savedKey = sessionStorage.getItem(GROK_SESSION_KEY);
      if (savedKey) grokKeyEl.value = savedKey;
    } catch {}
    grokKeyEl.oninput = () => {
      try {
        const v = grokKeyEl.value.trim();
        if (v) sessionStorage.setItem(GROK_SESSION_KEY, v);
        else sessionStorage.removeItem(GROK_SESSION_KEY);
      } catch {}
    };

    async function callGrokDirect(systemPrompt, userPrompt) {
      const apiKey = grokKeyEl.value.trim();
      const model = grokModelEl.value;
      if (!apiKey) throw new Error('Please enter your xAI API Key first.');
      const res = await fetch('https://api.x.ai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          temperature: 0.25,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ]
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error?.message || `xAI API HTTP ${res.status}`);
      const text = data?.choices?.[0]?.message?.content;
      if (!text) throw new Error('Grok returned an empty response.');
      return text;
    }

    container.querySelector('#grok-run-resonance').onclick = async (e) => {
      const btn = e.currentTarget;
      const yStart = Number(container.querySelector('#grok-year-start').value);
      const yEnd = Number(container.querySelector('#grok-year-end').value);
      const regions = Array.from(container.querySelectorAll('#grok-region-checks input:checked')).map((i) => i.value);
      if (regions.length < 2) {
        app.toast('请至少勾选 2 个区域进行跨文明对比');
        return;
      }
      const matched = DB.filterEvents({ regions, yearStart: yStart, yearEnd: yEnd }).slice(0, 32);
      if (!matched.length) {
        app.toast('该时间窗与区域组合暂无匹配节点，请放宽年份范围');
        return;
      }
      const grounded = matched.map((ev) => `- ${ev.dateLabel} [${DB.getRegion(ev.region).short}] ${ev.title} (${ev.textbook}): ${ev.summary}`).join('\n');
      btn.disabled = true;
      grokImportBtn.style.display = 'none';
      grokOutEl.style.display = 'block';
      grokOutEl.textContent = `⏳ Grounding ${matched.length} timeline nodes and querying ${grokModelEl.value} via api.x.ai...`;
      try {
        const out = await callGrokDirect(
          'You are a comparative history curriculum analyst aligned with the 5-volume Chinese high school history textbooks. Base your synthesis strictly on the provided timeline nodes without inventing dates.',
          `Analyze historical resonance between ${DB.formatYear(yStart)} and ${DB.formatYear(yEnd)} across regions (${regions.join(', ')}).\n\nVerified Timeline Nodes:\n${grounded}\n\nProvide:\n1. Synchronous Resonance Pairs (same-year or near-year turning points)\n2. 4-Dimension Comparative Matrix (Politics / Economy / Thought & Tech / Diplomacy)\n3. 2 Typical Exam Distractor Traps ("chronological mismatch" / "causal reversal").`
        );
        grokOutEl.textContent = out;
      } catch (err) {
        grokOutEl.textContent = `❌ ${err.message || err}`;
      } finally {
        btn.disabled = false;
      }
    };

    container.querySelector('#grok-run-parse').onclick = async (e) => {
      const btn = e.currentTarget;
      const passage = container.querySelector('#grok-parse-input').value.trim();
      if (!passage) {
        app.toast('请先粘贴一段历史题干或教材文本');
        return;
      }
      btn.disabled = true;
      grokImportBtn.style.display = 'none';
      lastParsedEvent = null;
      grokOutEl.style.display = 'block';
      grokOutEl.textContent = `⏳ Parsing into ChronoAtlas JSON schema via ${grokModelEl.value}...`;
      try {
        const raw = await callGrokDirect(
          'Extract a single ChronoAtlas event JSON object ONLY (no markdown fences). Schema: {"id":"custom_slug","year":1581,"dateLabel":"1581年","title":"...","region":"china|west_europe|russia|americas|asia_other|mena|africa|global","tier":"core|important|darkhorse","dimensions":["politics"|"economy"|"culture"|"diplomacy"],"textbook":"纲要上|纲要下|选必1|选必2|选必3","summary":"...","gaokaoFocus":"...","keywords":["..."],"coords":[lat,lon]}. Use negative integer for BCE years.',
          passage
        );
        const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
        const first = cleaned.indexOf('{');
        const last = cleaned.lastIndexOf('}');
        if (first === -1 || last === -1) throw new Error('Model output did not contain JSON.');
        const obj = JSON.parse(cleaned.slice(first, last + 1));
        if (!obj.title || obj.year === undefined) throw new Error('Parsed JSON missing title or year.');
        obj.id = `grok_${Date.now().toString(36)}`;
        lastParsedEvent = obj;
        grokOutEl.textContent = JSON.stringify(obj, null, 2);
        grokImportBtn.style.display = 'inline-flex';
      } catch (err) {
        grokOutEl.textContent = `❌ ${err.message || err}`;
      } finally {
        btn.disabled = false;
      }
    };

    grokImportBtn.onclick = () => {
      if (!lastParsedEvent) return;
      const added = DB.addCustomEvents([lastParsedEvent]);
      if (added > 0) {
        app.toast(`✅ 已将「${lastParsedEvent.title}」导入时间轴！`);
        grokImportBtn.style.display = 'none';
      } else {
        app.toast('⚠️ 该事件未能导入（请检查年份或标题）');
      }
    };
  }

  window.HistoryNlmHubView = { render };
})();
