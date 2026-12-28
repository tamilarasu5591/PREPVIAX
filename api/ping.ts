import type { IncomingMessage, ServerResponse } from 'http';

export default function handler(_req: IncomingMessage, res: ServerResponse) {
  res.setHeader('content-type', 'text/plain');
  res.end(`pong ${process.version}`);
}
