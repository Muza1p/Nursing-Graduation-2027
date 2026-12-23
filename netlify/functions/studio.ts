import express from 'express';
import serverless from 'serverless-http';
import { registerStudio } from '../../src/server/studio';
import { protect } from '../../src/server/access';
const app = express();
app.use(express.json({ limit: '6mb' }));
app.use(protect);
registerStudio(app);
const invoke = serverless(app);
export const handler = (event: any, context: any) => {
  const path = String(event.path || '').replace(
    /^\/\.netlify\/functions\/studio\//,
    '/api/',
  );
  if (!/^\/api\/(ai-studio|receipts|roster)\//.test(path))
    return { statusCode: 404, body: '' };
  return invoke({ ...event, path }, context);
};
