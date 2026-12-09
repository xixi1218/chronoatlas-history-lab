#!/usr/bin/env python3
"""
从 sites/history-timeline-lab/ 单一数据源构建：
1. outputs/同步至NotebookLM_历史时空知识源/ 下的 6 份正交结构化 Markdown 知识源与网页生成提示词指南
2. outputs/史纬ChronoAtlas_高考历史时空对比离线单文件版.html（零依赖可双击/微信分享单文件版本）
3. 自动执行数据完整性校验（去重、坐标、区域、分期、年份、覆盖统计）
"""

import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKSPACE_ROOT = ROOT
OUT_NLM_DIR = WORKSPACE_ROOT / "outputs" / "nlm_knowledge_sources"
OUT_STANDALONE = WORKSPACE_ROOT / "outputs" / "ChronoAtlas_Offline_Standalone.html"


def js_literal_to_python(js_text: str):
    """Pure-Python parser for clean JS object/array literals (single quotes, comments, unquoted keys)."""
    # Extract RHS of assignment `window.XXX = <literal>;`
    m = re.search(r"window\.[A-Z0-9_]+\s*=\s*([\[{][\s\S]*[\]}])\s*;", js_text)
    if not m:
        raise ValueError("Could not locate window.<NAME> = ... literal")
    src = m.group(1)

    out = []
    i = 0
    n = len(src)
    while i < n:
        ch = src[i]
        # Skip // comments
        if ch == "/" and i + 1 < n and src[i + 1] == "/":
            i += 2
            while i < n and src[i] != "\n":
                i += 1
            continue
        # Skip /* ... */ comments
        if ch == "/" and i + 1 < n and src[i + 1] == "*":
            i += 2
            while i + 1 < n and not (src[i] == "*" and src[i + 1] == "/"):
                i += 1
            i += 2
            continue
        # Single-quoted string -> JSON double-quoted string
        if ch == "'":
            i += 1
            buf = ['"']
            while i < n:
                c = src[i]
                if c == "\\" and i + 1 < n:
                    nxt = src[i + 1]
                    if nxt == "'":
                        buf.append("'")
                    elif nxt in ('"', "\\", "/", "b", "f", "n", "r", "t"):
                        buf.append("\\" + nxt)
                    else:
                        buf.append(nxt)
                    i += 2
                    continue
                if c == "'":
                    i += 1
                    break
                if c == '"':
                    buf.append('\\"')
                elif c == "\n":
                    buf.append("\\n")
                else:
                    buf.append(c)
                i += 1
            buf.append('"')
            out.append("".join(buf))
            continue
        # Double-quoted string -> copy verbatim
        if ch == '"':
            buf = ['"']
            i += 1
            while i < n:
                c = src[i]
                buf.append(c)
                if c == "\\" and i + 1 < n:
                    buf.append(src[i + 1])
                    i += 2
                    continue
                i += 1
                if c == '"':
                    break
            out.append("".join(buf))
            continue
        # Identifier: check if object key followed by ':'
        if ch.isalpha() or ch == "_":
            j = i
            while j < n and (src[j].isalnum() or src[j] == "_"):
                j += 1
            word = src[i:j]
            k = j
            while k < n and src[k] in " \t\r\n":
                k += 1
            if k < n and src[k] == ":":
                out.append(f'"{word}"')
            else:
                out.append(word)
            i = j
            continue
        out.append(ch)
        i += 1

    cleaned = "".join(out)
    # Remove trailing commas before ] or }
    cleaned = re.sub(r",\s*([\]}])", r"\1", cleaned)
    return json.loads(cleaned)


def extract_dataset() -> dict:
    meta = js_literal_to_python((ROOT / "js" / "data" / "meta-presets.js").read_text(encoding="utf-8"))
    cn = js_literal_to_python((ROOT / "js" / "data" / "events-china.js").read_text(encoding="utf-8"))
    wd = js_literal_to_python((ROOT / "js" / "data" / "events-world.js").read_text(encoding="utf-8"))
    ex = js_literal_to_python((ROOT / "js" / "data" / "events-elective-darkhorse.js").read_text(encoding="utf-8"))
    events = sorted(cn + wd + ex, key=lambda e: (e["year"], e.get("endYear", e["year"])))
    return {"meta": meta, "events": events}


def fmt_year(y: int) -> str:
    return f"前{abs(y)}年" if y < 0 else f"{y}年"


def validate_dataset(data: dict) -> dict:
    meta = data["meta"]
    events = data["events"]
    valid_regions = {r["id"] for r in meta["regions"]}
    valid_eras = {e["id"] for e in meta["eras"]}
    valid_tiers = set(meta["tiers"].keys())
    valid_dims = set(meta["dimensions"].keys())

    ids = set()
    errors = []
    for ev in events:
        eid = ev.get("id")
        if not eid or eid in ids:
            errors.append(f"Duplicate or missing id: {eid}")
        ids.add(eid)
        if ev.get("region") not in valid_regions:
            errors.append(f"Invalid region on {eid}: {ev.get('region')}")
        if ev.get("era") not in valid_eras:
            errors.append(f"Invalid era on {eid}: {ev.get('era')}")
        if ev.get("tier") not in valid_tiers:
            errors.append(f"Invalid tier on {eid}: {ev.get('tier')}")
        if not isinstance(ev.get("year"), (int, float)):
            errors.append(f"Invalid year on {eid}")
        for d in ev.get("dimensions", []):
            if d not in valid_dims:
                errors.append(f"Invalid dimension on {eid}: {d}")
        coords = ev.get("coords")
        if not (isinstance(coords, list) and len(coords) == 2):
            errors.append(f"Missing coords on {eid}")

    if errors:
        raise ValueError("Data validation errors:\n" + "\n".join(errors))

    stats = {
        "total": len(events),
        "china": sum(1 for e in events if e["region"] == "china"),
        "world": sum(1 for e in events if e["region"] != "china"),
        "core": sum(1 for e in events if e["tier"] == "core"),
        "important": sum(1 for e in events if e["tier"] == "important"),
        "darkhorse": sum(1 for e in events if e["tier"] == "darkhorse"),
        "presets": len(meta["comparePresets"]),
    }
    return stats


def build_nlm_pack(data: dict, stats: dict):
    OUT_NLM_DIR.mkdir(parents=True, exist_ok=True)
    meta = data["meta"]
    events = data["events"]
    reg_map = {r["id"]: r for r in meta["regions"]}
    era_map = {e["id"]: e for e in meta["eras"]}
    tier_map = meta["tiers"]
    dim_map = meta["dimensions"]

    # 00: Guide & Prompts
    doc00 = f"""# 00 · NotebookLM 一键生成「高考历史时空分布与任意对比交互网站」操作指南与超级提示词

> **适用平台**：Google NotebookLM / Gemini Notebook（支持原生“交互微应用 / Make me an interactive website”功能与 11 类 Studio 产物）
> **知识库规模**：统编版五册全覆盖（《中外历史纲要上/下》《选择性必修1/2/3》），共 **{stats['total']}** 个精确时空锚点（中国史 {stats['china']} 项 + 世界史七大区域 {stats['world']} 项；含 🔴 核心主干 {stats['core']} 项、🟡 选必延伸 {stats['important']} 项、🟣 冷门黑马 {stats['darkhorse']} 项）。

---

## 一、三步在 NotebookLM 里直接生成交互式历史学习网站

1. **新建笔记本并灌入本文件夹 01~05 号知识源**
   - 打开 [NotebookLM](https://notebook.google.com/)，点击「新建笔记本」，命名为 `高考历史时空分布与多维对比库`。
   - 将本目录中的 `01` 至 `05` 共 5 份结构化 Markdown 文件一次性拖入左侧 **Sources（来源）**（如果使用本机 `NotebookLM-Fleet`，可在侧边栏一键勾选批量入库）。
2. **粘贴下方【提示词 A】到 NotebookLM 对话框发送**
   - 等待 Gemini Notebook 解析全部来源并编译生成交互式网页应用。
   - 生成后点击 **Open in a new tab（在新标签页打开）** 即可全屏使用，或点击分享链接发给同学/老师！
3. **配合右侧 Studio 同步产出多模态复习包**
   - 使用【提示词 C】作为自定义聚焦指令，一键生成 **Data Table（多维对比 CSV 表）**、**Audio Overview（中外对比双人播客）**、**Mind Map（时空思维导图）** 与 **Quiz/Flashcards（冷门考点抽认卡）**。

---

## 二、提示词 A：全功能「史纬」高考历史时空分布与任意对比网站（直接粘贴发送）

```text
请严格基于本笔记本中上传的全部 5 份高考历史时空知识源（覆盖统编版《中外历史纲要上/下》与《选择性必修1/2/3》），为我生成一个功能完整、视觉典雅的「高考历史时空分布与多维任意对比」交互式学习网站（Make me an interactive website）。

请务必完整实现以下四大核心模块：
1. 【核心画布：交互式自由组合对比时间轴（最重要！）】
   - 画面中央提供共享年份主轴，支持一键切换：①「↕️ 竖向左右分轨/多轨对齐时间轴」；②「↔️ 横向上下分轨时间轴（主轴上方轨A、下方轨B，如中国在上、西欧在下）」。
   - 支持自由往时间轴上填板块（1~4条轨道任意增删改名，每条轨道可多选中国/西欧/俄苏/美洲/亚洲其他/西亚北非/非洲/全球体系，支持自定义起止年份与常用中外/外外预设）。
   - **每个时间节点卡片必须具备**：
     (a) 清晰的「年份 + 具体事件名称」；
     (b) 紧跟其下的「简明知识点」区块——支持**全局一键隐藏/展开（默写背诵模式）**以及**单张卡片独立点击展开/收起**；
     (c) 卡片下方内置**「📝 学生行内笔记」**编辑与展示区（可直接在卡片里记笔记并保存到 localStorage）；
     (d) 支持学生在时间轴上直接点击「➕ 添加时间点」或年份刻度插入自定义时间点（含年份、事件、知识点、笔记），按年份精准落位。

2. 【全景时空总表与冷门排雷】
   - 完整收纳来源中的全部历史时间点，并用醒目标签区分：「🔴 高考必考核心」「🟡 选必延伸」「🟣 冷门/潜在黑马考点」，支持「冷门黑马雷达」与关键词筛选。

3. 【任意组合深度对比矩阵与同年共振】
   - 支持同时期共时对比与跨地区/跨时期自由对比，自动高亮「同年/近距共振节点」（如前594初税亩↔梭伦改革、1689尼布楚条约↔权利法案、1861总理衙门↔俄农奴制改革↔美国内战、1905废科举/同盟会↔相对论、1971重返联合国↔美元脱钩），并自动生成四维对比归纳总表。

4. 【高考时空共振与冷门黑马自测】
   - 内置互动刷题区，支持「同时期跨区配对」「中外事件排序」「冷门黑马排雷」三种高考选择题训练。

设计风格要求：典雅历史图志学术风（暖白纸张底色 + 朱砂红/藏青配色 + 清晰对齐的年份排版），全部中文界面，所有年份和史实严格忠实于本笔记本来源，绝不虚构。
```

---

## 三、提示词 B：专注「任意组合深度对比与大题论证」轻量微应用

```text
请基于本笔记本的历史时空来源，帮我制作一个专注「任意组合对比与阶段特征归纳」的交互式网页（Make me an interactive comparison web app）：
- 顶部提供 2~4 个可自由增删的对比槽，每个槽位独立选择【空间区域（可多选）】+【起始年与终止年】+【政治/经济/文化/外交维度】；
- 提供一键预设：中外共时（轴心时代、汉与罗马、明清大分流、1860s中美俄日现代化、70-90年代大转轨）、外国跨地区（拉美vs亚洲vs非洲反殖民、英美法德代议制）、外国跨时期（两次工业革命、四大国际格局）；
- 底部自动生成四维对比矩阵表格，并高亮同年巧合事件与高考历史论述题核心结论。
```

---

## 四、提示词 C：NotebookLM Studio（对比表 CSV / 播客 / 闪卡 / 测验）自定义聚焦指令

```text
请紧扣新高考历史“时空观念”素养（严格采用统编版五册高中教材标准表述，避免过细超纲冷僻细节）：
1. 按“同一时间截面的跨文明共振”与“跨时期纵向演化”组织内容，拒绝孤立死记年份；
2. 专门强化 04 号来源中统编课本正文出现但易忽略的“选必/冷门时间点”（如前841国人暴动、前536铸刑书、前14世纪赫梯冶铁、751怛罗斯之战、1066诺曼征服与普通法、1347黑死病、1494教皇子午线、1567隆庆开关、1804海地独立、1816金本位制、1883德国社保与美国彭德尔顿法、1896阿杜瓦战役、1928非战公约、1972世界遗产公约、1999 G20）；
3. 每条知识点严格用高中教材标准采分点表述，每组对比提炼 1 句可直接用于新高考 12 分历史论述题的结论句。
```
"""
    (OUT_NLM_DIR / "00_NotebookLM一键生成历史交互网站_操作指南与超级提示词.md").write_text(doc00, encoding="utf-8")

    # 01: China Timeline
    cn_events = [e for e in events if e["region"] == "china"]
    lines01 = [
        "# 01 · 中国史高考全考点与冷门黑马时空总轴（先秦至当代）",
        f"> 覆盖统编版《中外历史纲要（上）》及《选择性必修1/2/3》中国部分，共收录 **{len(cn_events)}** 个时空节点。",
        ""
    ]
    for era in meta["eras"]:
        elist = [e for e in cn_events if e["era"] == era["id"]]
        if not elist:
            continue
        lines01.append(f"## {era['name']}（{era['label']}）")
        lines01.append("")
        lines01.append("| 年份/时期 | 频度分级 | 历史事件 | 维度 | 教材出处 | 核心史实与高考命题切入点 |")
        lines01.append("| --- | --- | --- | --- | --- | --- |")
        for e in elist:
            dims = "/".join(dim_map[d]["label"][:2] for d in e["dimensions"])
            tbadge = tier_map[e["tier"]]["badge"]
            desc = f"{e['summary']} **【考眼】**{e['gaokaoFocus']}"
            lines01.append(f"| {e['dateLabel']} | {tbadge} | **{e['title']}** | {dims} | {e['textbook']} | {desc} |")
        lines01.append("")
    (OUT_NLM_DIR / "01_中国史高考全考点与冷门黑马时空总轴.md").write_text("\n".join(lines01), encoding="utf-8")

    # 02: World Timeline grouped by Region for arbitrary foreign comparisons
    wd_events = [e for e in events if e["region"] != "china"]
    lines02 = [
        "# 02 · 世界史七大区域高考全考点与冷门黑马时空总轴",
        f"> 覆盖统编版《中外历史纲要（下）》及《选择性必修1/2/3》世界部分，共收录 **{len(wd_events)}** 个时空节点，按七大空间文明板块归类，便于 NotebookLM 任意抽取外国不同地区/不同时期进行横向与纵向对比。",
        ""
    ]
    for reg in meta["regions"]:
        if reg["id"] == "china":
            continue
        rlist = [e for e in wd_events if e["region"] == reg["id"]]
        lines02.append(f"## {reg['icon']} {reg['name']}（共 {len(rlist)} 项）")
        lines02.append(f"> 范围说明：{reg['desc']}")
        lines02.append("")
        lines02.append("| 年份/时期 | 分期 | 频度分级 | 历史事件 | 维度 | 教材出处 | 核心史实与高考命题切入点 |")
        lines02.append("| --- | --- | --- | --- | --- | --- | --- |")
        for e in rlist:
            dims = "/".join(dim_map[d]["label"][:2] for d in e["dimensions"])
            tbadge = tier_map[e["tier"]]["badge"]
            era_lbl = era_map[e["era"]]["label"]
            desc = f"{e['summary']} **【考眼】**{e['gaokaoFocus']}"
            lines02.append(f"| {e['dateLabel']} | {era_lbl} | {tbadge} | **{e['title']}** | {dims} | {e['textbook']} | {desc} |")
        lines02.append("")
    (OUT_NLM_DIR / "02_世界史七大区域高考全考点与冷门黑马时空总轴.md").write_text("\n".join(lines02), encoding="utf-8")

    # 03: Synchrony & 12 Flagship Comparisons
    lines03 = [
        "# 03 · 中外同步共振速查表 & 高考经典 12 大多维对比矩阵",
        "> 专治新高考“中外同时期横向比较”“外国不同地区比较”“同一主题跨时期纵比”三大压轴题型。",
        "",
        "## 一、高考高频「同年 / 近距时空共振」速查金表",
        "",
        "| 核心年份 | 中国时空坐标 | 同期世界其他地区坐标 | 高考对比核心结论 |",
        "| --- | --- | --- | --- |",
        "| **前536—前450年** | 前536郑国子产铸刑书 | 前450罗马《十二铜表法》 | 中外早期成文法破冰，打破贵族垄断法律。 |",
        "| **前221—前202年** | 秦统一中国、西汉建立 | 罗马共和国扩张、印度孔雀帝国阿育王 | 欧亚大陆同时迈入古典大帝国时代。 |",
        "| **476—494年** | 494北魏孝文帝改革（民族交融） | 476西罗马灭亡（日耳曼封建割据） | 游牧/迁徙民族冲击后的历史大分叉：中国复归隋唐统一，西欧进入千年分裂。 |",
        "| **622—649年** | 627—649唐贞观之治 | 622伊斯兰教创立、646日本大化改新 | 盛唐辐射东亚文化圈，同期阿拉伯在西亚崛起为欧亚桥梁。 |",
        "| **751—780年** | 751怛罗斯之战、755安史之乱、780两税法 | 阿拉伯阿拔斯王朝鼎盛（造纸术西传） | 战乱背后是造纸术经中亚阿拉伯西传欧洲的文明红利。 |",
        "| **1066—1076年** | 1069王安石变法、1076《吕氏乡约》 | 1066诺曼征服英国、西欧自治城市兴起 | 北宋官僚文治与商品经济高峰期，西欧步入城市自治与普通法孕育期。 |",
        "| **1405—1492年** | 1405—1433郑和七下西洋（朝贡贸易） | 1487—1522欧洲新航路开辟（殖民商贸） | 一以朝贡宣威中止、一以商业殖民开启全球联系。 |",
        "| **1517年前后** | 王阳明心学“致良知” | 1517马丁·路德宗教改革“因信称义” | 几乎同步强调内心良知与信仰自主，但社会阶级土壤截然不同。 |",
        "| **1567—1581年** | 1567隆庆开关、1581张居正一条鞭法 | 1571马尼拉大帆船贸易、荷英商业扩张 | 美洲白银经太平洋大规模入华，直接支撑明代赋役折银与早期全球化。 |",
        "| **1644—1648年** | 1644明清易代（清军入关） | 1640英国革命、1648《威斯特伐利亚和约》 | 欧洲迈向主权国家与代议制，清廷强化专制大一统。 |",
        "| **1689年** | 中俄《尼布楚条约》（康熙鼎盛） | 英国《权利法案》确立君主立宪、彼得一世改革 | 英国确立议会主权、俄国主动西学，中国达到传统专制帝国顶峰。 |",
        "| **18世纪前期** | 雍正设军机处、摊丁入亩（君主专制顶峰） | 英国责任内阁制逐渐形成、欧洲启蒙运动高潮 | 君主专制封顶 vs 国王“统而不治”，中英制度彻底分流。 |",
        "| **1757—1789年** | 乾隆闭关自守（广州十三行）与文字狱 | 1765工业革命开始、1776美国独立、1789法国大革命 | 工业革命+资产阶级革命重塑欧美，清廷逐渐落后于世界潮流。 |",
        "| **1861—1868年** | 1861设总理衙门启洋务运动 | 1861俄农奴制改革、1861美国内战、1868日本明治维新 | 工业浪潮倒逼四大国同频变革，制度彻底程度决定甲午后百年国运。 |",
        "| **1871年** | 洋务运动筹办民用企业（1872轮船招商局） | 巴黎公社、德意志帝国统一 | 普法战争重塑欧陆霸权并催生无产阶级政权首试。 |",
        "| **1905年** | 废除科举制、中国同盟会成立 | 爱因斯坦狭义相对论、俄国1905革命、伊朗立宪、印度反英高潮 | 亚洲资产阶级全面觉醒与现代物理学革命共振。 |",
        "| **1919年** | 五四运动（新民主主义开端） | 巴黎和会、共产国际成立、印埃民族运动高潮 | 一战后强权分赃与十月革命共同点燃殖民地半殖民地解放浪潮。 |",
        "| **1955—1956年** | 万隆会议“求同存异”、三大改造完成、《论十大关系》 | 1955华约成立、1956苏共二十大、埃及收回苏伊士运河 | 两极对抗定型同时，第三世界崛起且社会主义阵营开始反思苏联模式。 |",
        "| **1971—1972年** | 中国重返联合国、尼克松访华、中日建交 | 1971尼克松停止美元兑黄金（布雷顿森林瓦解）、1973石油滞胀 | 美国霸权相对衰落战略收缩，多极化与中国外交大突破共振。 |",
        "| **1978—1985年** | 1978改革开放（农村→城市） | 1979撒切尔/里根新自由主义、1982拉美债务危机、1985戈尔巴乔夫改革 | 全球经济制度大转轨，中国渐进市场改革脱颖而出。 |",
        "| **1991—1992年** | 1991加入APEC、1992南方谈话与市场经济目标 | 1991苏联解体、1992《马斯特里赫特条约》 | 冷战终结，世界全面进入多极化与经济全球化加速期。 |",
        "",
        "## 二、高考经典 12 大多维对比专题矩阵",
        ""
    ]
    for idx, preset in enumerate(meta["comparePresets"], 1):
        lines03.append(f"### {idx}. 【{preset['category']}】{preset['name']}")
        lines03.append(f"- **核心归纳结论**：{preset['thesis']}")
        for s_i, slot in enumerate(preset["slots"], 1):
            ys = preset["yearStart"] if preset["mode"] == "sync" else slot["yearStart"]
            ye = preset["yearEnd"] if preset["mode"] == "sync" else slot["yearEnd"]
            dim = slot.get("dim", "all")
            matched = [
                e for e in events
                if e["region"] in slot["regions"]
                and (e.get("endYear") or e["year"]) >= min(ys, ye)
                and e["year"] <= max(ys, ye)
                and (dim == "all" or dim in e["dimensions"])
            ]
            ev_brief = "；".join(f"{e['dateLabel']} {e['title']}" for e in matched[:10])
            lines03.append(f"- **对比列 {s_i} · {slot['label']}**（{fmt_year(ys)}—{fmt_year(ye)}，共 {len(matched)} 项）：{ev_brief}")
        lines03.append("")
    (OUT_NLM_DIR / "03_中外同步与跨地区跨时期_高考经典12大对比矩阵.md").write_text("\n".join(lines03), encoding="utf-8")

    # 04: Darkhorse / Low-frequency Exam Traps
    darks = [e for e in events if e["tier"] == "darkhorse"]
    lines04 = [
        "# 04 · 高考历史「冷门但可能考到」黑马时间点排雷手册",
        f"> 专门汇编教材小字、地图注记、选择性必修边角与新高考高频反套路命制的 **{len(darks)}** 个冷门黑马时空节点。请重点复习！",
        "",
        "| 年份/时期 | 空间区域 | 黑马考点名称 | 教材出处 | 核心史实 | 命题陷阱与时空联动 |",
        "| --- | --- | --- | --- | --- | --- |"
    ]
    for e in darks:
        r = reg_map[e["region"]]
        lines04.append(f"| {e['dateLabel']} | {r['icon']} {r['short']} | **{e['title']}** | {e['textbook']} | {e['summary']} | {e['gaokaoFocus']} |")
    (OUT_NLM_DIR / "04_高考历史冷门高频失分黑马时间点排雷手册.md").write_text("\n".join(lines04), encoding="utf-8")

    # 05: Elective 1/2/3 Thematic Vertical Synthesis
    lines05 = [
        "# 05 · 选择性必修三大专题（政治制度 · 经济生活 · 文化交流）跨时空通史纵表",
        "> 打破中外与古今界限，按统编《选择性必修1/2/3》逻辑归类，方便 NotebookLM 回答一切“纵向演变与中西专题对比”问题。",
        ""
    ]
    specs = [
        ("一、《选择性必修1 · 国家制度与社会治理》通史纵轴（政体·变法·选官·法治·国际法·货币赋税·基层保障）", "选必1"),
        ("二、《选择性必修2 · 经济与社会生活》通史纵轴（农耕物种·工业革命·商贸金融·交通运河·医疗疫病）", "选必2"),
        ("三、《选择性必修3 · 文化交流与传播》通史纵轴（多元文明·人口迁徙·商路战争·印刷传媒·文化遗产）", "选必3"),
    ]
    for heading, tag in specs:
        matched = [e for e in events if tag in e["textbook"]]
        lines05.append(f"## {heading}（共 {len(matched)} 项）")
        lines05.append("")
        lines05.append("| 年份/时期 | 区域 | 考点名称 | 教材出处 | 专题要点与纵横联系 |")
        lines05.append("| --- | --- | --- | --- | --- |")
        for e in matched:
            r = reg_map[e["region"]]
            lines05.append(f"| {e['dateLabel']} | {r['short']} | **{e['title']}** | {e['textbook']} | {e['summary']} → {e['gaokaoFocus']} |")
        lines05.append("")
    (OUT_NLM_DIR / "05_选择性必修三大专题_制度经济文化通史纵表.md").write_text("\n".join(lines05), encoding="utf-8")


def build_standalone_html():
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    css = (ROOT / "css" / "styles.css").read_text(encoding="utf-8")

    # Inline stylesheet
    html = html.replace('<link rel="stylesheet" href="./css/styles.css" />', f"<style>\n{css}\n</style>")

    # Inline all JS scripts in exact load order
    js_files = [
        "./js/data/meta-presets.js",
        "./js/data/events-china.js",
        "./js/data/events-world.js",
        "./js/data/events-elective-darkhorse.js",
        "./js/data/exam-bank.js",
        "./js/data/db.js",
        "./js/views/axis-view.js",
        "./js/views/timeline-view.js",
        "./js/views/compare-view.js",
        "./js/views/map-view.js",
        "./js/views/quiz-view.js",
        "./js/views/error-notebook-view.js",
        "./js/views/review-hub-view.js",
        "./js/views/nlm-hub-view.js",
        "./js/app.js",
    ]
    for rel in js_files:
        tag = f'<script src="{rel}"></script>'
        code = (ROOT / rel.lstrip("./")).read_text(encoding="utf-8")
        # Prevent premature closing </script> inside any template literal
        safe_code = code.replace("</script>", "<\\/script>")
        if tag not in html:
            raise RuntimeError(f"Expected script tag not found in index.html: {tag}")
        html = html.replace(tag, f"<script>\n/* === {rel} === */\n{safe_code}\n</script>")

    OUT_STANDALONE.parent.mkdir(parents=True, exist_ok=True)
    OUT_STANDALONE.write_text(html, encoding="utf-8")
    return OUT_STANDALONE


def main():
    data = extract_dataset()
    stats = validate_dataset(data)
    build_nlm_pack(data, stats)
    out_html = build_standalone_html()
    print(json.dumps({
        "ok": True,
        "stats": stats,
        "nlm_dir": str(OUT_NLM_DIR),
        "nlm_files": sorted(p.name for p in OUT_NLM_DIR.glob("*.md")),
        "standalone_html": str(out_html),
        "standalone_size_kb": round(out_html.stat().st_size / 1024, 1),
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
