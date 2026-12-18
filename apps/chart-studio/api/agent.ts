import { handleAgentRequest } from '../server/agent.js';

/**
 * The agent function as a Vercel Function. The handler is the same one the Vite dev server runs;
 * this file only hands it the request and the project's environment variables.
 */
export const POST = (request: Request) => handleAgentRequest(request, process.env);
export const GET = (request: Request) => handleAgentRequest(request, process.env);
