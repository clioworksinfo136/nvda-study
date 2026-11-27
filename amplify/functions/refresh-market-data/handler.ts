import { gzipSync } from "node:zlib";

type QuotePoint = {
  date: string;
  value: number;
  index: number;
  return: number;
};

type SeriesResult = {
  label: string;
  code: string;
  color: string;
  source: string;
  points: QuotePoint[];
  totalReturn: number;
  startValue: number;
  endValue: number;
  startDate: string;
  endDate: string;
  note?: string;
};

type SeriesMetadata = Pick<SeriesResult, "label" | "code" | "color" | "source" | "note">;

const COLORS = {
  anchor: "#a78bfa",
  dow: "#62a8ff",
  nasdaq: "#f47ab2",
  vix: "#e85dff",
  oil: "#ff9f43",
  copper: "#c48a54",
  gold: "#ffd166",
  commodity: "#ff6b6b",
  yield2: "#69d2c1",
  yield30: "#9fa9ff",
};

async function fetchWithRetry(url: string, attempts = 3): Promise<Response> {
  let lastError: Error | undefined;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json,text/csv,*/*" },
      });
      if (response.ok) return response;
      lastError = new Error(`${response.status} from ${new URL(url).hostname}`);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    }
    await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
  }
  throw lastError ?? new Error(`Unable to fetch ${url}`);
}

async function yahooSeries(symbol: string, start: string, end: string): Promise<Map<string, number>> {
  const period1 = Math.floor(new Date(`${start}T00:00:00Z`).getTime() / 1000);
  const period2 = Math.floor(new Date(`${end}T23:59:59Z`).getTime() / 1000);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${period1}&period2=${period2}&interval=1d&events=history&includeAdjustedClose=true`;
  const payload = await (await fetchWithRetry(url)).json() as {
    chart?: { result?: Array<{ timestamp?: number[]; indicators?: { adjclose?: Array<{ adjclose?: Array<number | null> }>; quote?: Array<{ close?: Array<number | null> }> } }> };
  };
  const result = payload.chart?.result?.[0];
  if (!result?.timestamp) throw new Error(`No Yahoo Finance data for ${symbol}`);
  const adjusted = result.indicators?.adjclose?.[0]?.adjclose ?? result.indicators?.quote?.[0]?.close ?? [];
  const values = new Map<string, number>();
  result.timestamp.forEach((timestamp, index) => {
    const value = adjusted[index];
    if (typeof value === "number" && Number.isFinite(value)) {
      values.set(new Date(timestamp * 1000).toISOString().slice(0, 10), value);
    }
  });
  return values;
}

async function fredSeries(series: string, start: string, end: string): Promise<Map<string, number>> {
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${series}&cosd=${start}&coed=${end}`;
  const rows = (await (await fetchWithRetry(url)).text()).trim().split(/\r?\n/);
  const values = new Map<string, number>();
  for (const row of rows.slice(1)) {
    const [date, raw] = row.split(",");
    const value = Number(raw);
    if (date && Number.isFinite(value)) values.set(date, value);
  }
  return values;
}

async function bcomSeries(start: string, end: string): Promise<Map<string, number>> {
  const url = `https://markets.businessinsider.com/ajax/Valor_HistoricPriceList/1260382/${start}_${end}/CBC`;
  const rows = await (await fetchWithRetry(url)).json() as Array<{ Date: string; Close: number }>;
  const values = new Map<string, number>();
  for (const row of rows) {
    const [month, day, year] = row.Date.split("/");
    const fullYear = Number(year) < 70 ? `20${year}` : `19${year}`;
    values.set(`${fullYear}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`, Number(row.Close));
  }
  return values;
}

function normalize(values: Map<string, number>, metadata: SeriesMetadata): SeriesResult {
  const entries = [...values.entries()].filter(([, value]) => Number.isFinite(value) && value > 0).sort(([a], [b]) => a.localeCompare(b));
  if (!entries.length) throw new Error(`No observations for ${metadata.label}`);
  const base = entries[0][1];
  const points = entries.map(([date, value]) => {
    const index = (value / base) * 100;
    return { date, value, index, return: index - 100 };
  });
  return {
    ...metadata,
    points,
    totalReturn: points.at(-1)!.return,
    startValue: entries[0][1],
    endValue: entries.at(-1)![1],
    startDate: entries[0][0],
    endDate: entries.at(-1)![0],
  };
}

export const handler = async (): Promise<string> => {
  const start = "2023-01-01";
  const end = new Date().toISOString().slice(0, 10);
  const jobs = {
    anchor: yahooSeries("NVDA", start, end),
    dow: yahooSeries("^DJI", start, end),
    nasdaq: yahooSeries("^IXIC", start, end),
    vix: yahooSeries("^VIX", start, end),
    oil: fredSeries("DCOILWTICO", start, end),
    copper: yahooSeries("HG=F", start, end),
    gold: yahooSeries("GC=F", start, end),
    commodity: bcomSeries(start, end),
    yield2: fredSeries("DGS2", start, end),
    yield30: fredSeries("DGS30", start, end),
  };
  const values = await Promise.all(Object.entries(jobs).map(async ([key, job]) => [key, await job] as const));
  const raw = Object.fromEntries(values);
  const metadata = {
    anchor: { label: "NVIDIA (NVDA)", code: "NVDA", color: COLORS.anchor, source: "Yahoo Finance (split-adjusted)" },
    dow: { label: "Dow Jones", code: "^DJI", color: COLORS.dow, source: "Yahoo Finance" },
    nasdaq: { label: "Nasdaq Composite", code: "^IXIC", color: COLORS.nasdaq, source: "Yahoo Finance" },
    vix: { label: "VIX volatility index", code: "^VIX", color: COLORS.vix, source: "Yahoo Finance" },
    oil: { label: "WTI crude oil", code: "DCOILWTICO", color: COLORS.oil, source: "FRED" },
    copper: { label: "Copper", code: "HG=F", color: COLORS.copper, source: "Yahoo Finance futures" },
    gold: { label: "Gold", code: "GC=F", color: COLORS.gold, source: "Yahoo Finance futures" },
    commodity: { label: "Bloomberg Commodity", code: "BCOM (FCCO)", color: COLORS.commodity, source: "Markets Insider / Bloomberg Commodity Index", note: "Published BCOM observations" },
    yield2: { label: "2-year Treasury", code: "DGS2", color: COLORS.yield2, source: "FRED" },
    yield30: { label: "30-year Treasury", code: "DGS30", color: COLORS.yield30, source: "FRED" },
  };
  const series = Object.fromEntries(
    Object.entries(raw).map(([key, observations]) => [
      key,
      normalize(observations, metadata[key as keyof typeof metadata]),
    ]),
  );
  const anchor = series.anchor;
  const payload = {
    generated: new Date().toISOString(),
    period: {
      title: "NVIDIA era",
      shortTitle: "NVDA",
      start: start,
      end: end,
      color: COLORS.anchor,
      series,
      asOf: anchor.endDate,
      observations: anchor.points.length,
    },
  };
  return JSON.stringify({
    encoding: "gzip-base64",
    data: gzipSync(JSON.stringify(payload)).toString("base64"),
  });
};
