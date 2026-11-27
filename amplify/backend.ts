import { defineBackend } from '@aws-amplify/backend';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { refreshMarketData } from './functions/refresh-market-data/resource';

defineBackend({
  auth,
  data,
  refreshMarketData,
});
