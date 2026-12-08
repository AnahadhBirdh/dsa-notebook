import type { Plugin } from 'vite';
import gfgCalendar from '../api/gfg-calendar.ts';
import gfgSolved from '../api/gfg-solved.ts';
import leetcodeCalendar from '../api/leetcode-calendar.ts';
import leetcodeRecent from '../api/leetcode-recent.ts';
import type { ApiResponse } from '../api/gfg-solved.ts';

const routes = new Map([
  ['/api/gfg-calendar', gfgCalendar],
  ['/api/gfg-solved', gfgSolved],
  ['/api/leetcode-calendar', leetcodeCalendar],
  ['/api/leetcode-recent', leetcodeRecent],
]);

/** Serve the real Vercel practice handlers when using Vite on a developer machine. */
export function devPracticeApi(): Plugin {
  return {
    name: 'dsa-practice-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        const handler = routes.get(url.pathname);
        if (!handler) return next();
        const query = Object.fromEntries([...new Set(url.searchParams.keys())].map((key) => {
          const values = url.searchParams.getAll(key);
          return [key, values.length === 1 ? values[0] : values];
        }));
        const result: ApiResponse = {
          status(code) { response.statusCode = code; return result; },
          setHeader(name, value) { response.setHeader(name, value); },
          json(body) {
            response.setHeader('Content-Type', 'application/json; charset=utf-8');
            response.end(JSON.stringify(body));
          },
        };
        void handler({ method: request.method, query }, result).catch(() => {
          if (response.writableEnded) return;
          result.status(500).json({ error: 'Practice endpoint failed.' });
        });
      });
    },
  };
}
