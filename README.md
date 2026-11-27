# CSCO vs NVDA regime comparison

React/Vite dashboard hosted on AWS Amplify Gen 2. It compares CSCO (1994–2002) and NVDA (2023–present) against the Dow, Nasdaq, VIX, oil, copper, gold, Treasury yields, and the Bloomberg Commodity Index.

## Local development

```bash
npm install
npm run dev
```

The dashboard first loads `public/market-data.json`, which contains the historical CSCO and NVDA datasets. This allows the site to render immediately without waiting for the backend.

## Live refresh

The **Fetch Latest Data** button calls the Amplify AppSync `refreshMarketData` query. The associated Lambda function is defined in `amplify/functions/refresh-market-data/handler.ts`.

- Refreshes the NVDA-era dataset from Yahoo Finance, FRED, and Markets Insider.
- Returns daily observations where the source provides them.
- Keeps the historical CSCO dataset from the bundled snapshot.
- Supports optional 15-minute refreshes while the page remains open.
- Uses an 180-second Lambda timeout and three fetch attempts per source.

In local Vite development, the initial chart works with the bundled data. Live refresh requires a deployed Amplify backend and current `amplify_outputs.json`.

## Deploy

Connect this repository to an Amplify Hosting app. The included `amplify.yml` runs both backend and frontend deployment:

```yaml
npx ampx pipeline-deploy --branch $AWS_BRANCH --app-id $AWS_APP_ID
npm run build
```

Amplify deploys the React app from `dist`, along with the AppSync API and `refreshMarketData` Lambda.

## Checks

```bash
npm run build
npm run lint
npx tsc -p amplify/tsconfig.json --noEmit
```

The public refresh operation uses the existing API key authorization mode. If the dashboard should not be publicly callable, replace `allow.publicApiKey()` with authenticated authorization and add the Amplify Authenticator to the frontend.
