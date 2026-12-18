import { appendFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { AGENT_ENDPOINT, FAILURE_LOG_ENDPOINT } from '../src/agent/protocol';
import { handleAgentRequest, type AgentEnv } from './agent';

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString('utf8');
}

async function send(res: ServerResponse, response: Response) {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => res.setHeader(key, value));
  res.end(await response.text());
}

/**
 * Serves the agent function from the dev server, and appends reported failures to a local file so
 * the log of everything the model got wrong survives page reloads.
 */
export function agentDevPlugin(env: AgentEnv, failureLogFile: string): Plugin {
  return {
    name: 'chart-studio-agent',
    configureServer(server) {
      server.middlewares.use(AGENT_ENDPOINT, async (req, res) => {
        const request = new Request(`http://localhost${AGENT_ENDPOINT}`, {
          method: req.method,
          headers: { 'content-type': 'application/json', 'x-access-code': String(req.headers['x-access-code'] ?? '') },
          body: req.method === 'POST' ? await readBody(req) : undefined,
        });
        await send(res, await handleAgentRequest(request, env));
      });

      server.middlewares.use(FAILURE_LOG_ENDPOINT, async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          return res.end();
        }
        try {
          // Re-serialise so each entry is exactly one line.
          await appendFile(failureLogFile, `${JSON.stringify(JSON.parse(await readBody(req)))}\n`);
          res.statusCode = 204;
        } catch {
          res.statusCode = 400;
        }
        res.end();
      });
    },
  };
}
