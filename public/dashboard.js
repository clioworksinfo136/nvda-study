(() => {
  "use strict";

  let data = window.MARKET_DATA;
  const canvas = document.querySelector("#market-chart");
  const ctx = canvas.getContext("2d");
  const tooltip = document.querySelector("#chart-tooltip");
  const groups = {
    anchor: "equities",
    dow: "equities",
    nasdaq: "equities",
    vix: "equities",
    oil: "commodities",
    copper: "commodities",
    gold: "commodities",
    commodity: "commodities",
    yield2: "yields",
    yield30: "yields",
  };
  const order = ["anchor", "dow", "nasdaq", "vix", "oil", "copper", "gold", "commodity", "yield2", "yield30"];
  let activePeriod = "csco";
  let activeGroup = "all";
  let selected = new Set(["anchor", "dow", "nasdaq"]);
  let rangeStart = null;
  let rangeEnd = null;
  let geometry = null;

  const formatPct = (value) => `${value >= 0 ? "+" : ""}${value.toFixed(value >= 100 ? 0 : 1)}%`;
  const formatValue = (value) => value.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  const formatDate = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" });
  const formatPointDate = (iso) => `${iso.slice(2, 4)}/${iso.slice(5, 7)}/${iso.slice(8, 10)}`;
  const formatAxis = (value) => value >= 1000 ? `${Math.round(value / 1000)}k` : `${Math.round(value)}`;
  const period = () => data.periods[activePeriod];
  const visibleIds = () => order.filter(id => selected.has(id));
  const inRange = point => point.date.slice(0, 7) >= rangeStart && point.date.slice(0, 7) <= rangeEnd;

  function periodDates() {
    return period().series.anchor.points.map(point => point.date);
  }

  function configureRange(reset = true) {
    const dates = periodDates();
    const minMonth = dates[0].slice(0, 7);
    const maxMonth = dates.at(-1).slice(0, 7);
    const startInput = document.querySelector("#range-start");
    const endInput = document.querySelector("#range-end");
    if (reset || !rangeStart || !rangeEnd || rangeStart < minMonth || rangeEnd > maxMonth) {
      rangeStart = minMonth;
      rangeEnd = maxMonth;
    }
    startInput.min = endInput.min = minMonth;
    startInput.max = endInput.max = maxMonth;
    startInput.value = rangeStart;
    endInput.value = rangeEnd;
  }

  function setSummary() {
    const p = period();
    const anchor = p.series.anchor;
    const isNvda = activePeriod === "nvda";
    document.querySelector("#as-of").textContent = formatDate(p.asOf).toUpperCase();
    document.querySelector("#period-kicker").textContent = "PRIMARY SECURITY";
    document.querySelector("#period-window").textContent = `${formatDate(p.start)} — ${formatDate(p.endDate || p.asOf)}`.toUpperCase();
    document.querySelector("#anchor-name").textContent = isNvda ? "NVIDIA Corporation" : "Cisco Systems";
    document.querySelector("#anchor-code").textContent = anchor.code;
    document.querySelector("#anchor-return").textContent = formatPct(anchor.totalReturn);
    document.querySelector("#anchor-return").style.color = p.color;
    document.querySelector("#chart-title").textContent = isNvda ? "The NVIDIA era" : "The Cisco era";
    document.documentElement.style.setProperty("--accent", p.color);
    document.querySelector(".method-label").style.color = p.color;
    document.querySelector("#generated-at").textContent = `DATA SNAPSHOT — ${new Date(data.generated).toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }).toUpperCase()}`;
    renderSparkline(anchor.points, p.color);
  }

  function renderSparkline(points, color) {
    const values = points.map(point => point.index);
    const min = Math.min(...values.map(Math.log));
    const max = Math.max(...values.map(Math.log));
    const x = i => i / (values.length - 1) * 1000;
    const y = value => 210 - ((Math.log(value) - min) / Math.max(.001, max - min)) * 180;
    const line = values.map((value, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(value).toFixed(1)}`).join(" ");
    const area = `${line} L1000,230 L0,230 Z`;
    document.querySelector("#sparkline").innerHTML =
      `<svg viewBox="0 0 1000 230" preserveAspectRatio="none"><path d="${area}" fill="${color}" opacity=".09"/><path d="${line}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  }

  function renderLegend() {
    const p = period();
    document.querySelector("#legend").innerHTML = order.map(id => {
      const series = p.series[id];
      const isSelected = selected.has(id);
      return `<button class="${isSelected ? "" : "off"}" data-series="${id}" style="--series-color:${series.color}" aria-pressed="${isSelected}" title="Select or deselect ${series.label}">
        <span class="legend-check">${isSelected ? "✓" : "＋"}</span>
        <span class="legend-swatch" style="background:${series.color}"></span>
        <span>${series.label}</span>
      </button>`;
    }).join("");
    document.querySelector("#selection-count").textContent = `${selected.size} SELECTED`;
    document.querySelector("#chart-note").textContent =
      `${formatDate(rangeStart + "-01")}–${formatDate(rangeEnd + "-01")}: selected lines are rebased to 100 at the beginning of this range. ${p.series.commodity.note || ""}`;
  }

  function renderScoreboard() {
    const p = period();
    const cards = order.map(id => {
      const series = p.series[id];
      return `<article class="score-card">
        <div class="score-meta"><span class="score-dot" style="background:${series.color}"></span>${series.label.toUpperCase()}</div>
        <strong class="${series.totalReturn >= 0 ? "positive" : "negative"}">${formatPct(series.totalReturn)}</strong>
        <small>${formatDate(series.endDate)} · ${series.code}</small>
      </article>`;
    });
    document.querySelector("#score-grid").innerHTML = cards.join("");
  }

  function renderComparison() {
    const labels = {
      anchor: "Anchor stock", dow: "Dow Jones", nasdaq: "Nasdaq", vix: "VIX",
      oil: "WTI oil", copper: "Copper", gold: "Gold",
      yield2: "2-year yield", yield30: "30-year yield", commodity: "Commodity basket"
    };
    document.querySelector("#comparison-body").innerHTML = order.map(id => {
      const oldValue = data.periods.csco.series[id].totalReturn;
      const newValue = data.periods.nvda.series[id].totalReturn;
      const spread = newValue - oldValue;
      return `<tr>
        <td class="asset-cell">${labels[id]}</td>
        <td class="${oldValue >= 0 ? "positive" : "negative"}">${formatPct(oldValue)}</td>
        <td class="${newValue >= 0 ? "positive" : "negative"}">${formatPct(newValue)}</td>
        <td class="spread">${spread >= 0 ? "+" : ""}${spread.toFixed(1)} pts</td>
      </tr>`;
    }).join("");
  }

  function fitCanvas() {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    return { width: rect.width, height: rect.height };
  }

  function renderChart() {
    const { width, height } = fitCanvas();
    const p = period();
    const ids = visibleIds();
    const pad = { top: 20, right: 22, bottom: 45, left: width < 600 ? 45 : 58 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;
    const rawPointsById = Object.fromEntries(ids.map(id => [id, p.series[id].points.filter(inRange)]));
    const pointsById = Object.fromEntries(Object.entries(rawPointsById).map(([id, points]) => {
      const base = points[0]?.index || 100;
      return [id, points.map(point => ({ ...point, viewIndex: point.index / base * 100, viewReturn: (point.index / base - 1) * 100 }))];
    }));
    const allPoints = ids.flatMap(id => pointsById[id].map(point => point.viewIndex));
    ctx.clearRect(0, 0, width, height);
    if (!allPoints.length) {
      geometry = null;
      ctx.fillStyle = "#858b95";
      ctx.font = '12px "DM Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillText("Select at least one series to compare", width / 2, height / 2);
      return;
    }
    let min = Math.min(...allPoints);
    let max = Math.max(...allPoints);
    const logMin = Math.log10(min) - .05;
    const logMax = Math.log10(max) + .05;
    const logSpan = Math.max(.2, logMax - logMin);
    min = 10 ** logMin;
    max = 10 ** logMax;
    const dates = p.series.anchor.points.filter(inRange).map(point => point.date);
    const startTime = new Date(`${dates[0]}T00:00:00`).getTime();
    const endTime = new Date(`${dates.at(-1)}T00:00:00`).getTime();
    const xAt = date => {
      const time = new Date(`${date}T00:00:00`).getTime();
      return pad.left + ((time - startTime) / Math.max(1, endTime - startTime)) * plotW;
    };
    const yAt = value => pad.top + ((logMax - Math.log10(value)) / logSpan) * plotH;

    ctx.lineWidth = 1;
    ctx.font = '10px "DM Mono", monospace';
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";

    const ticks = [];
    for (let magnitude = 1; magnitude <= 100000; magnitude *= 10) {
      for (const factor of [1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5, 6, 7, 8, 9]) {
        const value = magnitude * factor;
        if (value >= min && value <= max) ticks.push(value);
      }
    }
    for (const value of ticks) {
      const y = yAt(value);
      const isMajor = [1, 2, 5].some(factor => {
        const ratio = value / (10 ** Math.floor(Math.log10(value)));
        return Math.abs(ratio - factor) < .001;
      });
      ctx.strokeStyle = value === 100 ? "#5f6874" : (isMajor ? "#30353d" : "#1d2127");
      ctx.lineWidth = isMajor ? 1 : .65;
      ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(width - pad.right, y); ctx.stroke();
      if (isMajor) {
        ctx.fillStyle = value === 100 ? "#d0d2d5" : "#6e747e";
        ctx.fillText(formatAxis(value), pad.left - 12, y);
      }
    }

    const observationCount = dates.length;
    const labelStep = Math.max(1, Math.ceil(observationCount / (width < 650 ? 5 : 9)));
    dates.filter((_, i) => i % labelStep === 0 || i === dates.length - 1).forEach(date => {
      const x = xAt(date);
      ctx.strokeStyle = "#20242a";
      ctx.beginPath(); ctx.moveTo(x, pad.top); ctx.lineTo(x, height - pad.bottom); ctx.stroke();
      ctx.fillStyle = "#6e747e";
      ctx.textAlign = "center";
      ctx.fillText(`${date.slice(2, 4)}-${date.slice(5, 7)}`, x, height - 23);
    });

    ids.forEach(id => {
      const points = pointsById[id];
      const color = p.series[id].color;
      const lineW = id === "anchor" ? 3 : 1.35;
      ctx.beginPath();
      points.forEach((point, i) => {
        const x = xAt(point.date);
        const y = yAt(point.viewIndex);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = lineW;
      ctx.globalAlpha = id === "anchor" ? 1 : .78;
      ctx.stroke();
      ctx.globalAlpha = 1;
    });

    geometry = { width, height, pad, dates, xAt, yAt, ids, pointsById };
  }

  function updatePointer(event) {
    if (!geometry) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    if (x < geometry.pad.left || x > geometry.width - geometry.pad.right) {
      tooltip.hidden = true;
      renderChart();
      return;
    }
    const fraction = (x - geometry.pad.left) / (geometry.width - geometry.pad.left - geometry.pad.right);
    const date = geometry.dates[Math.round(fraction * (geometry.dates.length - 1))];
    const p = period();
    tooltip.innerHTML = `<div class="tip-date">${formatPointDate(date)}</div>` +
      geometry.ids.map(id => {
        const point = geometry.pointsById[id].filter(item => item.date <= date).at(-1);
        if (!point) return "";
        return `<div class="tip-row"><span>${p.series[id].label}</span><b style="color:${p.series[id].color}">${formatValue(point.value)}</b></div>`;
      }).join("");
    tooltip.hidden = false;
    const tipWidth = 190;
    tooltip.style.left = `${Math.min(geometry.width - tipWidth - 8, Math.max(8, x + 16))}px`;
    tooltip.style.top = `${Math.max(8, Math.min(geometry.height - tooltip.offsetHeight - 8, event.clientY - rect.top - 25))}px`;

    renderChart();
    const hoverX = geometry.xAt(date);
    ctx.strokeStyle = "#69717e";
    ctx.setLineDash([3, 4]);
    ctx.beginPath(); ctx.moveTo(hoverX, geometry.pad.top); ctx.lineTo(hoverX, geometry.height - geometry.pad.bottom); ctx.stroke();
    ctx.setLineDash([]);
  }

  function setPeriod(key) {
    activePeriod = key;
    selected = new Set(["anchor", "dow", "nasdaq"]);
    document.querySelectorAll(".period-button").forEach(button => button.classList.toggle("active", button.dataset.period === key));
    document.querySelectorAll(".filter").forEach(button => button.classList.remove("active"));
    activeGroup = "custom";
    configureRange();
    setSummary();
    renderLegend();
    renderScoreboard();
    renderChart();
  }

  document.querySelectorAll(".period-button").forEach(button => button.addEventListener("click", () => setPeriod(button.dataset.period)));
  document.querySelectorAll(".filter").forEach(button => button.addEventListener("click", () => {
    activeGroup = button.dataset.group;
    if (activeGroup === "all") {
      selected = new Set(order);
    } else {
      selected = new Set(order.filter(id => groups[id] === activeGroup || id === "anchor"));
    }
    document.querySelectorAll(".filter").forEach(item => item.classList.toggle("active", item === button));
    renderLegend();
    renderChart();
  }));
  document.querySelector("#legend").addEventListener("click", event => {
    const button = event.target.closest("button[data-series]");
    if (!button) return;
    const id = button.dataset.series;
    if (selected.has(id)) selected.delete(id);
    else selected.add(id);
    document.querySelectorAll(".filter").forEach(item => item.classList.remove("active"));
    activeGroup = "custom";
    renderLegend();
    renderChart();
  });

  function applyRange(start, end) {
    const dates = periodDates();
    const minMonth = dates[0].slice(0, 7);
    const maxMonth = dates.at(-1).slice(0, 7);
    start = start < minMonth ? minMonth : start;
    end = end > maxMonth ? maxMonth : end;
    if (start > end) [start, end] = [end, start];
    rangeStart = start;
    rangeEnd = end;
    configureRange(false);
    renderLegend();
    renderChart();
  }

  function zoomRange(factor, center = .5) {
    const dates = periodDates();
    let startIndex = dates.findIndex(date => date.slice(0, 7) >= rangeStart);
    let endIndex = dates.findLastIndex(date => date.slice(0, 7) <= rangeEnd);
    if (startIndex < 0 || endIndex < 0) return;
    const length = endIndex - startIndex + 1;
    const targetLength = Math.max(3, Math.min(dates.length, Math.round(length * factor)));
    if (targetLength === length && factor > 1 && length === dates.length) return;
    const pivot = startIndex + length * center;
    startIndex = Math.round(pivot - targetLength * center);
    endIndex = startIndex + targetLength - 1;
    if (startIndex < 0) { endIndex -= startIndex; startIndex = 0; }
    if (endIndex >= dates.length) { startIndex -= endIndex - dates.length + 1; endIndex = dates.length - 1; }
    startIndex = Math.max(0, startIndex);
    applyRange(dates[startIndex].slice(0, 7), dates[endIndex].slice(0, 7));
  }

  document.querySelector("#range-start").addEventListener("change", event => {
    if (event.target.value) applyRange(event.target.value, rangeEnd);
  });
  document.querySelector("#range-end").addEventListener("change", event => {
    if (event.target.value) applyRange(rangeStart, event.target.value);
  });
  document.querySelector("#zoom-in").addEventListener("click", () => zoomRange(.65));
  document.querySelector("#zoom-out").addEventListener("click", () => zoomRange(1.55));
  document.querySelector("#zoom-reset").addEventListener("click", () => { configureRange(); renderLegend(); renderChart(); });
  canvas.addEventListener("wheel", event => {
    event.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const center = Math.max(0, Math.min(1, (event.clientX - rect.left - 58) / Math.max(1, rect.width - 80)));
    zoomRange(event.deltaY < 0 ? .75 : 1.35, center);
  }, { passive: false });
  canvas.addEventListener("mousemove", updatePointer);
  canvas.addEventListener("mouseleave", () => { tooltip.hidden = true; renderChart(); });
  window.addEventListener("resize", renderChart);

  let refreshTimer = null;
  let refreshing = false;
  const refreshButton = document.querySelector("#fetch-data");
  const refreshStatus = document.querySelector("#refresh-status");
  const autoRefresh = document.querySelector("#auto-refresh");

  async function refreshData() {
    if (refreshing) return;
    refreshing = true;
    refreshButton.disabled = true;
    refreshButton.textContent = "FETCHING…";
    refreshStatus.classList.remove("error");
    refreshStatus.textContent = "Updating all series…";
    try {
      if (typeof window.refreshMarketSnapshot !== "function") {
        throw new Error("Amplify refresh is not available yet.");
      }
      const result = await window.refreshMarketSnapshot();
      data.generated = result.generated;
      data.periods.nvda = result.period;
      window.MARKET_DATA = data;
      configureRange(false);
      setSummary();
      renderLegend();
      renderScoreboard();
      renderComparison();
      renderChart();
      refreshStatus.textContent = `Updated ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
    } catch (error) {
      refreshStatus.classList.add("error");
      refreshStatus.textContent = error instanceof Error ? error.message : "Refresh failed.";
    } finally {
      refreshing = false;
      refreshButton.disabled = false;
      refreshButton.textContent = "FETCH LATEST DATA";
    }
  }

  refreshButton.addEventListener("click", refreshData);
  autoRefresh.addEventListener("change", () => {
    clearInterval(refreshTimer);
    refreshTimer = null;
    if (autoRefresh.checked) {
      refreshTimer = setInterval(refreshData, 15 * 60 * 1000);
      refreshStatus.textContent = "Auto-refresh every 15 min";
    } else {
      refreshStatus.textContent = "Auto-refresh off";
    }
  });

  configureRange();
  setSummary();
  renderLegend();
  renderScoreboard();
  renderComparison();
  renderChart();
})();
