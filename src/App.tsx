import { useEffect, useState } from "react";
import { generateClient } from "aws-amplify/data";
import type { Schema } from "../amplify/data/resource";

const client = generateClient<Schema>();

declare global {
  interface Window {
    MARKET_DATA?: unknown;
    refreshMarketSnapshot?: () => Promise<{
      generated: string;
      period: unknown;
    }>;
  }
}

function App() {
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    window.refreshMarketSnapshot = async () => {
      const result = await client.graphql({
        query: "query RefreshMarketData { refreshMarketData }",
        authMode: "apiKey",
      }) as { data: { refreshMarketData: string }; errors?: Array<{ message: string }> };
      if (result.errors?.length || !result.data) {
        throw new Error(result.errors?.[0]?.message ?? "Amplify backend has not been deployed with the refresh query.");
      }
      const packed = JSON.parse(result.data.refreshMarketData) as { encoding?: string; data?: string };
      if (packed.encoding !== "gzip-base64" || !packed.data) {
        return packed as { generated: string; period: unknown };
      }
      const binary = Uint8Array.from(atob(packed.data), (character) => character.charCodeAt(0));
      const stream = new Blob([binary]).stream().pipeThrough(new DecompressionStream("gzip"));
      return JSON.parse(await new Response(stream).text()) as { generated: string; period: unknown };
    };

    let cancelled = false;
    const loadDashboard = async () => {
      try {
        const response = await fetch("/market-data.json", { cache: "no-store" });
        if (!response.ok) throw new Error(`Initial data failed to load (${response.status}).`);
        window.MARKET_DATA = await response.json();
        if (cancelled) return;
        const script = document.createElement("script");
        script.src = "/dashboard.js";
        script.dataset.marketDashboard = "true";
        document.body.appendChild(script);
      } catch (error) {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : "Unable to load market data.");
      }
    };

    void loadDashboard();
    return () => {
      cancelled = true;
      document.querySelector('script[data-market-dashboard="true"]')?.remove();
      delete window.refreshMarketSnapshot;
    };
  }, []);

  return (
    <main className="market-app">
      {loadError && <div className="load-error">{loadError}</div>}
      <header className="hero">
        <div>
          <p className="eyebrow">MARKET REGIME / 01</p>
          <h1>One boom.<br /><span>Two cycles.</span></h1>
        </div>
        <div className="hero-copy">
          <p>A like-for-like view of Cisco’s 1994–2002 run and NVIDIA’s 2023–present ascent—set against rates, risk assets, energy, and metals.</p>
          <div className="status"><span />DATA THROUGH <b id="as-of">—</b></div>
        </div>
      </header>

      <section className="period-switch" aria-label="Select period">
        <button className="period-button active" data-period="csco">
          <span>1994 — 2002</span><strong>CSCO</strong><small>CISCO ERA</small>
        </button>
        <div className="switch-divider">VS</div>
        <button className="period-button" data-period="nvda">
          <span>2023 — PRESENT</span><strong>NVDA</strong><small>NVIDIA ERA</small>
        </button>
      </section>

      <section className="summary" aria-label="Performance summary">
        <article className="anchor-card">
          <div className="card-heading">
            <span id="period-kicker">PRIMARY SECURITY</span>
            <span id="period-window">JAN 1994 — DEC 2002</span>
          </div>
          <div className="anchor-stat">
            <div><p id="anchor-name">Cisco Systems</p><strong id="anchor-code">CSCO</strong></div>
            <div className="return-block"><span id="anchor-return">—</span><small>TOTAL CHANGE</small></div>
          </div>
          <div className="sparkline" id="sparkline" aria-hidden="true" />
        </article>
        <article className="method-card">
          <span className="method-label">READING THE CHART</span>
          <p>Every line begins at <strong>100</strong>. Equal vertical distance represents equal percentage moves.</p>
          <div className="method-row"><span>FREQUENCY</span><b>DAILY / SOURCE</b></div>
          <div className="method-row"><span>Y-AXIS</span><b>LOG / INDEXED</b></div>
        </article>
      </section>

      <section className="chart-section">
        <div className="chart-heading">
          <div>
            <p className="eyebrow">RELATIVE PERFORMANCE / INDEXED</p>
            <h2 id="chart-title">The Cisco era</h2>
          </div>
          <div className="chart-controls" role="group" aria-label="Chart filters">
            <button className="filter" data-group="all">ALL</button>
            <button className="filter" data-group="equities">EQUITIES</button>
            <button className="filter" data-group="commodities">COMMODITIES</button>
            <button className="filter" data-group="yields">YIELDS</button>
          </div>
        </div>
        <div className="range-toolbar">
          <div className="range-fields">
            <label>FROM <input id="range-start" type="month" aria-label="Chart start month" /></label>
            <span className="range-arrow">→</span>
            <label>TO <input id="range-end" type="month" aria-label="Chart end month" /></label>
          </div>
          <div className="zoom-controls" role="group" aria-label="Zoom controls">
            <button id="zoom-in" title="Zoom in">＋</button>
            <button id="zoom-out" title="Zoom out">−</button>
            <button id="zoom-reset">RESET RANGE</button>
          </div>
          <div className="refresh-controls">
            <button id="fetch-data">FETCH LATEST DATA</button>
            <label className="auto-refresh"><input id="auto-refresh" type="checkbox" /><span>AUTO · 15 MIN</span></label>
            <span id="refresh-status" role="status" aria-live="polite" />
          </div>
          <span className="zoom-hint">Use the controls or scroll over the chart to zoom</span>
        </div>
        <div className="chart-wrap">
          <canvas id="market-chart" aria-label="Log-scale indexed performance chart" />
          <div className="tooltip" id="chart-tooltip" hidden />
        </div>
        <div className="series-picker">
          <div className="picker-heading">
            <strong>COMPARE SERIES</strong><span id="selection-count">0 SELECTED</span>
          </div>
          <div className="legend" id="legend" />
        </div>
        <p className="chart-note" id="chart-note" />
      </section>

      <section className="scoreboard">
        <div className="section-heading">
          <p className="eyebrow">PERIOD SCOREBOARD</p><h2>What else moved?</h2>
          <p>Percentage change from the first source observation in the selected period.</p>
        </div>
        <div className="score-grid" id="score-grid" />
      </section>

      <section className="comparison-table">
        <div className="section-heading">
          <p className="eyebrow">SIDE BY SIDE / TOTAL CHANGE</p><h2>Same lens, different regime</h2>
        </div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>ASSET</th><th>CSCO ERA</th><th>NVDA ERA</th><th>SPREAD</th></tr></thead>
            <tbody id="comparison-body" />
          </table>
        </div>
      </section>

      <footer>
        <div>
          <strong>Methodology</strong>
          <p>Available daily closing levels are rebased to 100 within each selected range and drawn on a logarithmic y-axis. Equities are split-adjusted. Monthly-only historical commodity sources remain monthly and are not interpolated. Yields and VIX are indexed levels, not total-return instruments.</p>
        </div>
        <div>
          <strong>Sources</strong>
          <p>Yahoo Finance; FRED; DataHub/World Bank; Markets Insider. The 1994–2002 commodity basket uses the IMF All-Commodity Price Index because public BCOM history for that window was unavailable.</p>
        </div>
        <span id="generated-at">DATA SNAPSHOT —</span>
      </footer>
    </main>
  );
}

export default App;
