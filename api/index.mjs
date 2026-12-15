import { createApp } from '../apps/api/dist/app.js';

const app = createApp();

export default function handler(req, res) {
  if (req.url) {
    const parsed = new URL(req.url, 'http://localhost');
    if (parsed.searchParams.has('__path')) {
      const subPath = parsed.searchParams.get('__path') ?? '';
      parsed.searchParams.delete('__path');
      const qs = parsed.searchParams.toString();
      req.url = `/api/${subPath}${qs ? `?${qs}` : ''}`;
    }
  }

  return app(req, res);
}
