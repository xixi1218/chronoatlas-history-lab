/* 视图 3：时空地理分布图（纯离线矢量世界底图 + 年份滑块动态演进 + 跨区域文明交流弧线） */
(function () {
  const KEY_STOPS = [
    { year: -2000, label: '前2000 早期文明' },
    { year: -500, label: '前500 轴心时代' },
    { year: 100, label: '100 汉与罗马' },
    { year: 750, label: '750 盛唐与阿拉伯' },
    { year: 1300, label: '1300 宋元与欧亚贯通' },
    { year: 1580, label: '1580 白银大帆船时代' },
    { year: 1689, label: '1689 权利法案与尼布楚' },
    { year: 1789, label: '1789 工业与大革命' },
    { year: 1868, label: '1868 全球现代化共振' },
    { year: 1919, label: '1919 凡尔赛与五四' },
    { year: 1955, label: '1955 冷战与万隆' },
    { year: 1995, label: '1995 全球化与多极化' }
  ];

  const state = {
    centerYear: 1689,
    spanYears: 120,
    showArcs: true,
    playing: false,
    timerId: null
  };

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  /* Equirectangular projection: lon [-180..180] -> [0..1000], lat [90..-90] -> [0..500] */
  function project(coords) {
    const lat = coords[0], lon = coords[1];
    const x = ((lon + 180) / 360) * 1000;
    const y = ((90 - lat) / 180) * 500;
    return [x, y];
  }

  function stopTimer() {
    if (state.timerId) { clearInterval(state.timerId); state.timerId = null; }
    state.playing = false;
  }

  function render(container, app) {
    const DB = window.HistoryDB;
    const meta = DB.meta;
    const winStart = state.centerYear - state.spanYears;
    const winEnd = state.centerYear + state.spanYears;

    const visibleEvents = DB.getAllEvents().filter((ev) => {
      const s = ev.year;
      const e = ev.endYear || ev.year;
      return e >= winStart && s <= winEnd;
    });

    const visibleArcs = state.showArcs
      ? meta.flowArcs.filter((a) => a.yearEnd >= winStart && a.yearStart <= winEnd)
      : [];

    app.setTopbar('时空地理分布图', `${DB.formatYear(state.centerYear)} 前后 ±${state.spanYears} 年 · 全球点亮 ${visibleEvents.length} 处考点`);

    // Build SVG arcs (with true Bezier midpoint for labels + Pacific wraparound for Manila Galleon)
    const arcsSvg = visibleArcs.map((arc, aIdx) => {
      const [x1, y1] = project(arc.from);
      const [x2, y2] = project(arc.to);
      // If spanning Pacific (e.g. Mexico lon -99.9 to China/Manila lon +117.8), draw wrap-around arcs via edges
      if (Math.abs(x2 - x1) > 540) {
        const leftX = Math.min(x1, x2), leftY = x1 < x2 ? y1 : y2;
        const rightX = Math.max(x1, x2), rightY = x1 < x2 ? y2 : y1;
        const edgeY = (leftY + rightY) / 2;
        return `
          <g>
            <path d="M ${leftX.toFixed(1)},${leftY.toFixed(1)} Q ${(leftX / 2).toFixed(1)},${(edgeY + 18).toFixed(1)} 0,${edgeY.toFixed(1)}"
              fill="none" stroke="${arc.color}" stroke-width="2.4" stroke-dasharray="6,4" opacity="0.85" />
            <path d="M 1000,${edgeY.toFixed(1)} Q ${((1000 + rightX) / 2).toFixed(1)},${(edgeY + 18).toFixed(1)} ${rightX.toFixed(1)},${rightY.toFixed(1)}"
              fill="none" stroke="${arc.color}" stroke-width="2.4" stroke-dasharray="6,4" opacity="0.85" />
            <text x="920" y="${(edgeY + 26).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${arc.color}"
              style="paint-order:stroke;stroke:var(--bg-surface);stroke-width:3.5px;stroke-linejoin:round;">${esc(arc.name)}</text>
          </g>
        `;
      }
      const cx = (x1 + x2) / 2;
      const lift = Math.min(82, Math.max(28, Math.hypot(x2 - x1, y2 - y1) * 0.22));
      const cy = Math.max(24, Math.min(y1, y2) - lift);
      // True Bezier midpoint at t=0.5: B(0.5) = 0.25*P0 + 0.5*C + 0.25*P1
      const labelX = 0.25 * x1 + 0.5 * cx + 0.25 * x2;
      const labelY = Math.max(18, 0.25 * y1 + 0.5 * cy + 0.25 * y2 - 6 + (aIdx % 2 === 0 ? -4 : 10));
      return `
        <g>
          <path d="M ${x1.toFixed(1)},${y1.toFixed(1)} Q ${cx.toFixed(1)},${cy.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}"
            fill="none" stroke="${arc.color}" stroke-width="2.3" stroke-dasharray="6,4" opacity="0.82" />
          <text x="${labelX.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${arc.color}"
            style="paint-order:stroke;stroke:var(--bg-surface);stroke-width:3.5px;stroke-linejoin:round;">${esc(arc.name)}</text>
        </g>
      `;
    }).join('');

    // Jitter overlapping coords cleanly so dense clusters in Europe/East Asia remain distinct
    const coordCount = {};
    const dotsSvg = visibleEvents.map((ev) => {
      const reg = DB.getRegion(ev.region);
      const base = project(ev.coords || [35, 105]);
      const key = `${Math.round(base[0] / 12)}_${Math.round(base[1] / 12)}`;
      const idx = coordCount[key] || 0;
      coordCount[key] = idx + 1;
      const angle = idx * 2.39996;
      const rad = idx === 0 ? 0 : 8.5 + idx * 3.1;
      const cx = Math.max(12, Math.min(988, base[0] + Math.cos(angle) * rad));
      const cy = Math.max(14, Math.min(486, base[1] + Math.sin(angle) * rad));
      const r = ev.tier === 'core' ? 6.5 : ev.tier === 'darkhorse' ? 6 : 5;
      const stroke = ev.tier === 'darkhorse' ? '#6d28d9' : '#ffffff';
      return `
        <g class="map-node" data-event-id="${esc(ev.id)}">
          <circle class="map-dot" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${reg.color}" stroke="${stroke}" stroke-width="${ev.tier === 'darkhorse' ? 2.2 : 1.5}">
            <title>${esc(ev.dateLabel)} | ${esc(ev.title)} (${esc(reg.short)})</title>
          </circle>
        </g>
      `;
    }).join('');

    container.innerHTML = `
      <div class="map-stage">
        <div class="map-scrubber-bar">
          <div class="map-year-readout">${DB.formatYear(state.centerYear)}</div>
          <button class="btn btn-sm btn-primary" id="map-play-btn">${state.playing ? '⏸ 暂停演化' : '▶ 自动时空演进'}</button>
          <input type="range" class="map-slider" id="map-year-slider" min="-3500" max="2025" step="5" value="${state.centerYear}" />
          <label style="font-size:12px;display:flex;align-items:center;gap:5px;">
            窗口跨度
            <select id="map-span-sel" class="btn btn-sm" style="padding:4px 6px;">
              <option value="25" ${state.spanYears === 25 ? 'selected' : ''}>±25年（精准切片）</option>
              <option value="60" ${state.spanYears === 60 ? 'selected' : ''}>±60年（半世纪）</option>
              <option value="120" ${state.spanYears === 120 ? 'selected' : ''}>±120年（大转型）</option>
              <option value="300" ${state.spanYears === 300 ? 'selected' : ''}>±300年（长时段）</option>
            </select>
          </label>
          <label style="font-size:12px;display:flex;align-items:center;gap:4px;cursor:pointer;">
            <input type="checkbox" id="map-arcs-chk" ${state.showArcs ? 'checked' : ''} /> 跨区联系弧线
          </label>
        </div>

        <div class="chip-bar" style="margin-bottom:12px;">
          <span style="font-size:11.5px;color:var(--text-muted);font-weight:700;">快速定位历史截面：</span>
          ${KEY_STOPS.map((st) => `
            <button class="chip ${Math.abs(state.centerYear - st.year) <= 15 ? 'active' : ''}" data-stop-year="${st.year}">${esc(st.label)}</button>
          `).join('')}
        </div>

        <div class="map-svg-wrap">
          <svg class="map-svg" viewBox="0 0 1000 500" role="img" aria-label="全球历史时空分布矢量地图">
            <!-- Subtle lat/lon graticule -->
            <g stroke="rgba(120,113,108,0.16)" stroke-width="0.7">
              <line x1="0" y1="250" x2="1000" y2="250" stroke-dasharray="4,4" />
              <line x1="500" y1="0" x2="500" y2="500" stroke-dasharray="4,4" />
              <line x1="0" y1="125" x2="1000" y2="125" />
              <line x1="0" y1="375" x2="1000" y2="375" />
              <line x1="250" y1="0" x2="250" y2="500" />
              <line x1="750" y1="0" x2="750" y2="500" />
            </g>
            <!-- Offline World Continent Silhouettes -->
            <g>
              ${meta.worldLandPolygons.map((d) => `<path class="map-land" d="${d}" />`).join('')}
            </g>
            <!-- Cross-Regional Historical Flow Arcs -->
            ${arcsSvg}
            <!-- Active Event Dots -->
            ${dotsSvg}
          </svg>
        </div>

        <div class="map-legend">
          ${meta.regions.map((r) => `<span><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${r.color};margin-right:4px;"></i>${esc(r.short)}</span>`).join('')}
          <span style="margin-left:auto;color:var(--violet);font-weight:600;">🟣 紫色外圈 = 冷门黑马考点（点击任意圆点看详情与同期共振）</span>
        </div>
      </div>

      ${visibleArcs.length ? `
        <div class="card" style="margin-bottom:14px;">
          <h3 style="font-family:var(--font-serif);font-size:15px;margin-bottom:8px;">🌐 当前时段活跃的跨区域联系与交流通道</h3>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:8px;">
            ${visibleArcs.map((a) => `
              <div style="border:1px solid var(--border);border-left:3px solid ${a.color};border-radius:8px;padding:8px 10px;background:var(--bg-subtle);font-size:12px;">
                <strong style="color:${a.color};">${esc(a.name)}</strong> <span style="color:var(--text-muted);">(${DB.formatYear(a.yearStart)}—${DB.formatYear(a.yearEnd)})</span>
                <p style="margin-top:4px;color:var(--text-2);">${esc(a.note)}</p>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <div class="card">
        <h3 style="font-family:var(--font-serif);font-size:15px;margin-bottom:10px;">
          📍 当前时空截面点亮清单（${DB.formatYear(winStart)} — ${DB.formatYear(winEnd)}，共 ${visibleEvents.length} 项）
        </h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:9px;">
          ${visibleEvents.map((ev) => {
            const reg = DB.getRegion(ev.region);
            return `
              <div class="comp-ev" data-event-id="${esc(ev.id)}" style="border-left:3px solid ${reg.color};">
                <div class="comp-ev-top">
                  <span class="comp-ev-date">${esc(ev.dateLabel)}</span>
                  <span class="tag" style="background:${reg.soft};color:${reg.color};">${reg.icon} ${esc(reg.short)}</span>
                </div>
                <div class="comp-ev-title">${esc(ev.title)}</div>
                <div class="comp-ev-desc">${esc(ev.summary).slice(0, 74)}…</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    bindEvents(container, app);
  }

  function bindEvents(container, app) {
    const slider = container.querySelector('#map-year-slider');
    if (slider) {
      slider.oninput = () => {
        stopTimer();
        state.centerYear = Number(slider.value);
        app.rerender();
      };
    }

    const spanSel = container.querySelector('#map-span-sel');
    if (spanSel) {
      spanSel.onchange = () => { state.spanYears = Number(spanSel.value); app.rerender(); };
    }

    const arcChk = container.querySelector('#map-arcs-chk');
    if (arcChk) {
      arcChk.onchange = () => { state.showArcs = arcChk.checked; app.rerender(); };
    }

    container.querySelectorAll('[data-stop-year]').forEach((btn) => {
      btn.onclick = () => {
        stopTimer();
        state.centerYear = Number(btn.dataset.stopYear);
        // Smart default span for ancient vs modern
        state.spanYears = state.centerYear < 500 ? 300 : state.centerYear < 1700 ? 120 : 25;
        app.rerender();
      };
    });

    const playBtn = container.querySelector('#map-play-btn');
    if (playBtn) {
      playBtn.onclick = () => {
        if (state.playing) { stopTimer(); app.rerender(); return; }
        state.playing = true;
        if (state.centerYear >= 2000) state.centerYear = -2000;
        state.timerId = setInterval(() => {
          const step = state.centerYear < 0 ? 180 : state.centerYear < 1400 ? 90 : state.centerYear < 1800 ? 35 : 15;
          state.centerYear += step;
          if (state.centerYear > 2020) {
            state.centerYear = 2020;
            stopTimer();
          }
          if (app.getCurrentView() === 'map') app.rerender();
          else stopTimer();
        }, 700);
        app.rerender();
      };
    }

    container.querySelectorAll('[data-event-id]').forEach((el) => {
      el.onclick = () => app.openEventDrawer(el.dataset.eventId);
    });
  }

  window.HistoryMapView = { render, cleanup: stopTimer };
})();
