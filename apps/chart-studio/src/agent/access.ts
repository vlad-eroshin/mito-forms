import { ACCESS_HEADER, AGENT_ENDPOINT, type AccessState } from './protocol';

const KEY = 'chart-studio:access-code';
/** Fired when the server turns down a code it took before, so the page can ask again. */
export const ACCESS_LOST = 'chart-studio:access-lost';

export const storedCode = () => localStorage.getItem(KEY) ?? '';
export const forgetCode = () => localStorage.removeItem(KEY);

/** The header every agent request carries; empty when the person has entered no code. */
export function accessHeaders(): Record<string, string> {
  const code = storedCode();
  return code ? { [ACCESS_HEADER]: code } : {};
}

/**
 * Ask the server whether the agent is open, and whether this code opens it. Costs no model call.
 * A code is kept only once the server has accepted it.
 */
export async function checkAccess(code = storedCode()): Promise<AccessState> {
  try {
    const response = await fetch(AGENT_ENDPOINT, { headers: code ? { [ACCESS_HEADER]: code } : {} });
    const body = (await response.json()) as { access?: AccessState };
    if (body.access === 'granted' && code) localStorage.setItem(KEY, code);
    if (body.access === 'required') forgetCode();
    // An answer that says nothing about access comes from a server without the gate.
    return body.access ?? 'open';
  } catch {
    // If the function cannot be reached, a turn will say so; the gate is not the problem to show.
    return 'open';
  }
}
