import { connectLambda } from '@netlify/blobs';
import serverless from 'serverless-http';
import { createApp } from './server.js';

const app = createApp();
const serverlessHandler = serverless(app);

export const handler: typeof serverlessHandler = async (event, context) => {
  // Gives Netlify Blobs (used for the Demo Mode store) its credentials for this invocation.
  try {
    connectLambda(event as never);
  } catch {
    /* not running on Netlify, or Blobs unavailable – the demo store falls back automatically */
  }
  return serverlessHandler(event, context);
};
