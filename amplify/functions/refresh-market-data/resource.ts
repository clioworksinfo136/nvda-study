import { defineFunction } from "@aws-amplify/backend";

export const refreshMarketData = defineFunction({
  name: "refresh-market-data",
  entry: "./handler.ts",
  timeoutSeconds: 180,
  memoryMB: 512,
});
