import type { IncomingMessage, ServerResponse } from "node:http";

export function createStaticHandler(options: {
  dir: string;
  base?: string;
  cacheControl?: string;
}): (req: IncomingMessage, res: ServerResponse) => void;
