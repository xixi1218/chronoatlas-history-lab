/* 史纬 · ChronoAtlas — 区域/分期/维度元数据、12套高考经典任意组合预设、跨区文明流向与离线世界简图路径 */
(function () {
  window.HISTORY_META = {
    regions: [
      { id: 'china', name: '中国', short: '中国', color: '#c0392b', soft: 'rgba(192, 57, 43, 0.12)', icon: '🏮', desc: '先秦至当代中华文明与近现代转型' },
      { id: 'west_europe', name: '西欧 / 欧洲核心', short: '西欧', color: '#1d4ed8', soft: 'rgba(29, 78, 216, 0.12)', icon: '🏛️', desc: '古希腊罗马、中古西欧、英法德荷与欧盟' },
      { id: 'east_europe_russia', name: '东欧 / 俄国(含拜占庭·苏联)', short: '俄/东欧', color: '#6d28d9', soft: 'rgba(109, 40, 217, 0.12)', icon: '🦅', desc: '拜占庭、基辅罗斯、沙俄、苏联与东欧' },
      { id: 'americas', name: '美洲（北美·拉美）', short: '美洲', color: '#0f766e', soft: 'rgba(15, 118, 110, 0.12)', icon: '🗽', desc: '印第安文明、美国独立内战与拉美独立现代化' },
      { id: 'east_south_asia', name: '亚洲其他（日·朝·印·东南亚）', short: '亚太/南亚', color: '#d97706', soft: 'rgba(217, 119, 6, 0.12)', icon: '🪷', desc: '古印度、日本、朝鲜半岛与东南亚' },
      { id: 'west_asia_nafrica', name: '西亚北非（中东·伊斯兰）', short: '西亚北非', color: '#b45309', soft: 'rgba(180, 83, 9, 0.12)', icon: '🕌', desc: '两河、古埃及、波斯、阿拉伯与奥斯曼' },
      { id: 'africa', name: '撒哈拉以南非洲', short: '非洲', color: '#15803d', soft: 'rgba(21, 128, 61, 0.12)', icon: '🌍', desc: '阿克苏姆、马里、津巴布韦、瓜分与非洲年' },
      { id: 'global', name: '跨区域 / 全球体系', short: '全球体系', color: '#334155', soft: 'rgba(51, 65, 85, 0.12)', icon: '🌐', desc: '新航路、白银流、国际格局与经济全球化' }
    ],

    eras: [
      { id: 'ancient_origin', name: '早期文明与轴心时代', range: [-3500, -221], label: '前3500—前221' },
      { id: 'classical_empire', name: '古典帝国与农耕扩展', range: [-221, 500], label: '前221—500' },
      { id: 'medieval_cross', name: '中古多元与跨区交流', range: [500, 1500], label: '500—1500' },
      { id: 'early_modern', name: '走向整体世界与社会转型', range: [1500, 1760], label: '1500—1760' },
      { id: 'industrial_rev', name: '工业革命与资产阶级时代', range: [1760, 1870], label: '1760—1870' },
      { id: 'imperialism_crisis', name: '二次工业革命与帝国主义危机', range: [1870, 1914], label: '1870—1914' },
      { id: 'wars_coldwar', name: '两次大战与冷战两极', range: [1914, 1991], label: '1914—1991' },
      { id: 'contemporary', name: '多极化、全球化与当代世界', range: [1991, 2026], label: '1991—至今' }
    ],

    tiers: {
      core: { label: '高考必考核心', badge: '🔴 核心主干', color: '#dc2626', bg: 'rgba(220, 38, 38, 0.12)' },
      important: { label: '常见延伸/选必', badge: '🟡 选必延伸', color: '#ca8a04', bg: 'rgba(202, 138, 4, 0.13)' },
      darkhorse: { label: '冷门/潜在黑马', badge: '🟣 冷门黑马', color: '#7c3aed', bg: 'rgba(124, 58, 237, 0.13)' }
    },

    dimensions: {
      politics: { label: '政治与制度', icon: '⚖️', color: '#2563eb' },
      economy: { label: '经济与社会', icon: '🪙', color: '#059669' },
      culture: { label: '思想科技文化', icon: '📜', color: '#9333ea' },
      diplomacy: { label: '战争外交格局', icon: '🧭', color: '#dc2626' }
    },

    /* 12 套高考经典高频“任意组合对比”预设：全面覆盖 中外同步 / 外国多地区横向 / 跨时期纵向 / 中外错位 */
    comparePresets: [
      {
        id: 'preset_axial',
        category: '中外共时对比',
        name: '轴心时代：先秦中国 vs 古希腊罗马 vs 古印度西亚',
        mode: 'sync',
        yearStart: -800,
        yearEnd: -220,
        slots: [
          { label: '中国（春秋战国）', regions: ['china'], yearStart: -800, yearEnd: -220, dim: 'all' },
          { label: '西欧（古希腊·罗马共和）', regions: ['west_europe'], yearStart: -800, yearEnd: -220, dim: 'all' },
          { label: '南亚与西亚（佛教·波斯·亚历山大）', regions: ['east_south_asia', 'west_asia_nafrica'], yearStart: -800, yearEnd: -220, dim: 'all' }
        ],
        thesis: '前8—前3世纪欧亚大陆思想井喷：中国从分封礼乐走向大一统官僚与百家争鸣；希腊孕育海洋城邦民主与理性哲学；印度佛教冲击种姓；波斯与亚历山大开启大帝国跨区融合。'
      },
      {
        id: 'preset_han_rome',
        category: '中外共时对比',
        name: '古典双雄：秦汉帝国 vs 罗马帝国（前221—500）',
        mode: 'sync',
        yearStart: -221,
        yearEnd: 500,
        slots: [
          { label: '中国（秦汉魏晋南北朝）', regions: ['china'], yearStart: -221, yearEnd: 500, dim: 'all' },
          { label: '地中海（罗马帝国与西罗马衰亡）', regions: ['west_europe'], yearStart: -221, yearEnd: 500, dim: 'all' }
        ],
        thesis: '东西两大帝国均以郡县/行省维系疆域、经丝绸之路间接通商；但4—5世纪面临游牧/民族迁徙冲击后出现“历史大分叉”：中国经民族交融走向隋唐重建统一，西欧走向千年封建分裂。'
      },
      {
        id: 'preset_tang_world',
        category: '中外共时对比',
        name: '中古盛世纵览：隋唐宋元 vs 拜占庭·阿拉伯·西欧·日本',
        mode: 'sync',
        yearStart: 500,
        yearEnd: 1350,
        slots: [
          { label: '中国（隋唐宋元）', regions: ['china'], yearStart: 500, yearEnd: 1350, dim: 'all' },
          { label: '西欧（封君封臣·城市自治）', regions: ['west_europe'], yearStart: 500, yearEnd: 1350, dim: 'all' },
          { label: '阿拉伯与拜占庭', regions: ['west_asia_nafrica', 'east_europe_russia'], yearStart: 500, yearEnd: 1350, dim: 'all' },
          { label: '日本与朝鲜（东亚文化圈）', regions: ['east_south_asia'], yearStart: 500, yearEnd: 1350, dim: 'all' }
        ],
        thesis: '中古绝非西欧一家之天下：中国制度与经济科技全面领先并辐射东亚；阿拉伯担当东西科技文化中转站；11世纪后西欧自治城市、大学与《大宪章》悄然种下现代转型的种子。'
      },
      {
        id: 'preset_great_divergence',
        category: '中外共时对比',
        name: '明清社会转型与“大分流”：中国 vs 西欧 vs 俄国（1500—1800）',
        mode: 'sync',
        yearStart: 1500,
        yearEnd: 1800,
        slots: [
          { label: '中国（明中后期至乾隆盛世）', regions: ['china'], yearStart: 1500, yearEnd: 1800, dim: 'all' },
          { label: '西欧（宗教改革·科学革命·启蒙·工业）', regions: ['west_europe'], yearStart: 1500, yearEnd: 1800, dim: 'all' },
          { label: '全球与俄美（大帆船·彼得改革·美国建国）', regions: ['global', 'east_europe_russia', 'americas'], yearStart: 1500, yearEnd: 1800, dim: 'all' }
        ],
        thesis: '1500—1800年决定近代百年命运：1567隆庆开关与大帆船贸易一度让中国坐拥全球白银中心，但1689《权利法案》与1765工业革命使欧美跃入宪政与工业时代，清廷军机处+一口通商终陷“大分流”。'
      },
      {
        id: 'preset_1860s_modernization',
        category: '中外共时对比',
        name: '19世纪60年代全球现代化浪潮：中国 vs 日本 vs 俄国 vs 美国',
        mode: 'sync',
        yearStart: 1850,
        yearEnd: 1900,
        slots: [
          { label: '中国（洋务运动·戊戌变法）', regions: ['china'], yearStart: 1850, yearEnd: 1900, dim: 'all' },
          { label: '日本（明治维新）', regions: ['east_south_asia'], yearStart: 1850, yearEnd: 1900, dim: 'all' },
          { label: '俄国（1861农奴制改革）', regions: ['east_europe_russia'], yearStart: 1850, yearEnd: 1900, dim: 'all' },
          { label: '美国（南北战争扫除奴隶制）', regions: ['americas'], yearStart: 1850, yearEnd: 1900, dim: 'all' }
        ],
        thesis: '1861—1868年工业浪潮倒逼四大国同频大改革：美国通过内战释放工业潜力跃居世界第一；日本明治维新彻底改制跻身列强；俄国自上而下改革留封建尾巴；中国受“中体西用”束缚在1894甲午战败。'
      },
      {
        id: 'preset_1905_1925',
        category: '中外共时对比',
        name: '一战前后东方觉醒：中国 vs 印度·土耳其·埃及 vs 俄国',
        mode: 'sync',
        yearStart: 1900,
        yearEnd: 1928,
        slots: [
          { label: '中国（辛亥·五四·建党·北伐）', regions: ['china'], yearStart: 1900, yearEnd: 1928, dim: 'all' },
          { label: '亚非民族解放（印·土·埃·伊朗）', regions: ['east_south_asia', 'west_asia_nafrica'], yearStart: 1900, yearEnd: 1928, dim: 'all' },
          { label: '俄国/苏联（十月革命·新经济政策）', regions: ['east_europe_russia'], yearStart: 1900, yearEnd: 1928, dim: 'all' }
        ],
        thesis: '帝国主义矛盾与一战催生亚非拉民族民主革命洪流：十月革命提供非资本主义现代化新选择，印度非暴力不合作、土耳其世俗改革与中国新民主主义革命展现出鲜明道路差异。'
      },
      {
        id: 'preset_coldwar_reforms',
        category: '中外共时对比',
        name: '20世纪70—90年代大转轨：中国改革开放 vs 西方新自由主义 vs 苏联解体',
        mode: 'sync',
        yearStart: 1970,
        yearEnd: 1995,
        slots: [
          { label: '中国（重返联合国·改革开放·南方谈话）', regions: ['china'], yearStart: 1970, yearEnd: 1995, dim: 'all' },
          { label: '美欧（滞胀·撒切尔里根·欧盟成立）', regions: ['west_europe', 'americas'], yearStart: 1970, yearEnd: 1995, dim: 'all' },
          { label: '苏联东欧（停滞·戈氏改革·解体）', regions: ['east_europe_russia'], yearStart: 1970, yearEnd: 1995, dim: 'all' }
        ],
        thesis: '1970年代全球进入制度大调整：欧美用新自由主义与信息化走出“滞胀”；苏联僵化改革引发解体终结两极；中国抓住和平发展与产业转移机遇，以渐进市场改革创造奇迹。'
      },
      {
        id: 'preset_foreign_regions_colonization',
        category: '外国跨地区对比',
        name: '外国不同地区反殖民对比：拉美 vs 亚洲 vs 非洲（1800—1994）',
        mode: 'custom',
        slots: [
          { label: '拉美（1804海地—1940卡德纳斯—1999运河）', regions: ['americas'], yearStart: 1800, yearEnd: 2000, dim: 'all' },
          { label: '亚洲（1857印度大起义—1947印巴—四小龙）', regions: ['east_south_asia'], yearStart: 1850, yearEnd: 1995, dim: 'all' },
          { label: '非洲（1884柏林瓜分—1896阿杜瓦—1960非洲年—1994南非）', regions: ['africa'], yearStart: 1880, yearEnd: 1995, dim: 'all' }
        ],
        thesis: '世界殖民体系瓦解呈明显时空梯次：拉美最早获政治独立（19世纪初）却陷考迪罗与经济依附；亚洲在二战后迅速独立并分化出东亚腾飞；非洲独立最晚（1960非洲年—1990纳米比亚）且受人为国界与单一经济掣肘最深。'
      },
      {
        id: 'preset_foreign_west_constitutions',
        category: '外国跨地区对比',
        name: '欧美代议制多路径对比：英国 vs 美国 vs 法国·德国（1640—1885）',
        mode: 'custom',
        slots: [
          { label: '欧美革命与立宪：西欧（英法德）', regions: ['west_europe'], yearStart: 1640, yearEnd: 1885, dim: 'politics' },
          { label: '北美立宪与内战：美国', regions: ['americas'], yearStart: 1770, yearEnd: 1885, dim: 'politics' }
        ],
        thesis: '各国资本主义代议制深受历史传统制约：英国渐进妥协成议会君主立宪；美国无封建包袱一步确立三权分立联邦共和；法国震荡百年确立议会共和；德国借王朝战争保留浓厚专制军国色彩。'
      },
      {
        id: 'preset_two_industrial_revs',
        category: '外国跨时期纵比',
        name: '两次工业革命跨时期纵比：蒸汽时代(1760—1850) vs 电气时代(1866—1914)',
        mode: 'custom',
        slots: [
          { label: '第一次工业革命（1760—1850）', regions: ['west_europe', 'americas', 'global'], yearStart: 1760, yearEnd: 1850, dim: 'economy' },
          { label: '第二次工业革命（1866—1914）', regions: ['west_europe', 'americas', 'global'], yearStart: 1866, yearEnd: 1914, dim: 'economy' }
        ],
        thesis: '纵比升级跃迁：① 中心由英国一枝独秀 → 美德多国并进；② 动力由蒸汽煤炭 → 电力石油内燃机；③ 技科结合由工匠经验 → 科学理论引领；④ 组织由工厂制自由竞争 → 垄断组织与帝国主义瓜分世界。'
      },
      {
        id: 'preset_thought_asynchronous',
        category: '中外错位思想对比',
        name: '中外人文启蒙错位对比：西欧文艺复兴/启蒙(1350—1789) vs 明清心学/实学(1500—1700)',
        mode: 'custom',
        slots: [
          { label: '西欧思想解放（1350—1789）', regions: ['west_europe'], yearStart: 1350, yearEnd: 1789, dim: 'culture' },
          { label: '中国明清进步思潮（1500—1700）', regions: ['china'], yearStart: 1500, yearEnd: 1700, dim: 'culture' }
        ],
        thesis: '同属商品经济活跃催生的反专制/重个性思潮，但西欧依托资产阶级壮大与近代科学革命，完成了从人文主义到主权在民宪政设计的跨越；明清黄宗羲顾炎武等受小农经济与专制钳制，未能突破传统儒家框架。'
      },
      {
        id: 'preset_world_orders',
        category: '全球秩序跨时期纵比',
        name: '近现代四大国际格局纵比：威斯特伐利亚 → 维也纳 → 凡尔赛 → 雅尔塔与多极化',
        mode: 'custom',
        slots: [
          { label: '欧洲中心秩序（1618—1914）', regions: ['west_europe', 'global'], yearStart: 1618, yearEnd: 1914, dim: 'diplomacy' },
          { label: '两战之间与冷战格局（1914—1991）', regions: ['global', 'west_europe', 'east_europe_russia', 'americas'], yearStart: 1914, yearEnd: 1991, dim: 'diplomacy' },
          { label: '冷战后多极与全球治理（1991—至今）', regions: ['global', 'china', 'west_europe'], yearStart: 1991, yearEnd: 2026, dim: 'diplomacy' }
        ],
        thesis: '国际法与全球秩序演变主线：从欧洲主权均势 → 欧洲霸权崩塌、美苏两极主宰 → 第三世界崛起与多极化、新兴经济体参与重塑国际治理新秩序。'
      }
    ],

    /* 跨区域历史联系弧线（用于时空地图交互动态连线） */
    flowArcs: [
      { id: 'arc_silk', name: '陆上丝绸之路', yearStart: -138, yearEnd: 1453, from: [34.3, 108.9], to: [41.9, 12.5], color: '#d97706', note: '汉武帝张骞凿空西域，串联长安—中亚—波斯—罗马，传播丝绸、造纸术与佛教物种。' },
      { id: 'arc_buddhism', name: '佛教东传路线', yearStart: -250, yearEnd: 750, from: [25.6, 85.1], to: [34.6, 112.5], color: '#ca8a04', note: '由古印度经中亚犍陀罗传入中原，进而经中国东传朝鲜半岛与日本。' },
      { id: 'arc_east_asia', name: '东亚中华文化圈辐射', yearStart: 589, yearEnd: 1600, from: [34.3, 108.9], to: [35.0, 135.8], color: '#c0392b', note: '汉字、儒学、律令、科举与建筑深刻影响日本大化改新与朝鲜王朝。' },
      { id: 'arc_paper_west', name: '造纸术经阿拉伯西传欧洲', yearStart: 751, yearEnd: 1450, from: [42.9, 71.4], to: [43.8, 11.3], color: '#9333ea', note: '751怛罗斯之战后造纸术经撒马尔罕、巴格达与北非传入欧洲，助推文艺复兴。' },
      { id: 'arc_columbian', name: '哥伦布大交换与大西洋航路', yearStart: 1492, yearEnd: 1800, from: [37.4, -6.0], to: [19.4, -99.1], color: '#1d4ed8', note: '物种、人口、白银与疫病跨大西洋剧烈流动，彻底打破全球文明孤立。' },
      { id: 'arc_galleon', name: '马尼拉大帆船太平洋白银线', yearStart: 1571, yearEnd: 1815, from: [16.9, -99.9], to: [24.5, 117.8], color: '#059669', note: '美洲波托西/墨西哥白银横跨太平洋经马尼拉换取中国丝瓷，支撑明清白银货币化。' },
      { id: 'arc_triangle', name: '黑奴三角贸易航线', yearStart: 1510, yearEnd: 1807, from: [5.6, -0.2], to: [18.5, -72.3], color: '#dc2626', note: '非洲黑奴被贩往美洲种植园，给非洲造成深重灾难，却加速西欧资本原始积累。' },
      { id: 'arc_industrial', name: '工业文明冲击与殖民扩张', yearStart: 1765, yearEnd: 1914, from: [51.5, -0.1], to: [31.2, 121.5], color: '#475569', note: '蒸汽机与炮舰将亚非拉卷入资本主义世界市场，同时倒逼中日俄等国开启现代化。' },
      { id: 'arc_marxism', name: '十月革命与马克思主义东传', yearStart: 1917, yearEnd: 1949, from: [59.9, 30.3], to: [39.9, 116.4], color: '#b91c1c', note: '俄国十月革命启发中国先进分子，经五四运动与中共建党走上中国化革命道路。' },
      { id: 'arc_coldwar', name: '冷战美苏全球对峙轴线', yearStart: 1947, yearEnd: 1991, from: [38.9, -77.0], to: [55.8, 37.6], color: '#6d28d9', note: '北约与华约、布雷顿森林与经互会形成近半世纪两极对峙，同时孕育多极化。' },
      { id: 'arc_bri', name: '当代经济全球化与“一带一路”', yearStart: 1995, yearEnd: 2026, from: [39.9, 116.4], to: [48.9, 2.4], color: '#0f766e', note: 'WTO、中欧班列、亚投行与数字贸易重塑欧亚非互联互通与多极全球治理。' }
    ],

    /* 纯本地零依赖 Equirectangular 世界大陆简化轮廓（lon: -180..180 -> x: 0..1000, lat: 90..-90 -> y: 0..500） */
    worldLandPolygons: [
      // North America
      'M 55,60 L 130,52 L 210,55 L 285,68 L 315,100 L 295,140 L 265,165 L 250,198 L 222,205 L 205,228 L 225,245 L 200,250 L 175,212 L 155,180 L 132,140 L 82,112 L 50,82 Z',
      // Greenland
      'M 340,26 L 418,22 L 432,58 L 392,84 L 352,72 Z',
      // South America
      'M 248,242 L 290,235 L 350,262 L 395,295 L 385,342 L 345,388 L 308,438 L 292,438 L 285,375 L 262,315 L 245,270 Z',
      // Europe
      'M 470,136 L 490,104 L 525,75 L 575,65 L 612,72 L 625,112 L 598,138 L 568,145 L 542,148 L 515,146 L 485,152 Z',
      // UK & Ireland
      'M 476,94 L 492,92 L 495,115 L 478,116 Z',
      // Africa
      'M 465,170 L 520,158 L 578,166 L 605,198 L 635,232 L 620,278 L 596,320 L 575,368 L 545,374 L 524,335 L 516,282 L 492,256 L 456,242 L 448,205 Z',
      // Madagascar
      'M 624,302 L 636,300 L 632,336 L 619,334 Z',
      // Eurasia / Asia
      'M 612,72 L 690,58 L 795,58 L 915,72 L 950,95 L 912,135 L 875,168 L 855,198 L 835,215 L 800,224 L 785,256 L 762,252 L 745,215 L 722,240 L 692,238 L 675,204 L 645,206 L 618,225 L 595,200 L 592,165 L 620,145 L 625,112 Z',
      // Japan
      'M 878,136 L 896,125 L 902,155 L 880,172 L 870,162 Z',
      // SE Asia Islands (Indonesia / Philippines)
      'M 822,222 L 842,226 L 844,248 L 824,244 Z',
      'M 778,266 L 826,272 L 866,278 L 862,289 L 818,284 L 774,276 Z',
      // Australia
      'M 812,315 L 882,306 L 922,336 L 914,386 L 868,398 L 816,384 L 804,352 Z',
      // New Zealand
      'M 952,390 L 968,382 L 972,412 L 954,418 Z'
    ]
  };
})();
