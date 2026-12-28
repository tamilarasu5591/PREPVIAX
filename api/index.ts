import type { IncomingMessage, ServerResponse } from 'http';

const appPromise = import('../server.ts').then((m) => m.default);

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const app = await appPromise;
    return app(req as never, res as never);
  } catch (error) {
    console.error('[v0] server load failed', error);
    res.statusCode = 500;
    res.setHeader('content-type', 'text/plain');
    res.end(`[v0 debug] ${error instanceof Error ? error.stack : String(error)}`);
  }
}
