import { useState, type FormEvent } from 'react';

/**
 * Shown in place of the message box when the server wants an access code. The page is public and
 * the model is not: the editor works for anyone, the agent for people who were given a code.
 */
export function AccessForm({ onUnlock }: { onUnlock: (code: string) => Promise<boolean> }) {
  const [code, setCode] = useState('');
  const [state, setState] = useState<'idle' | 'checking' | 'refused'>('idle');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!code.trim() || state === 'checking') return;
    setState('checking');
    const opened = await onUnlock(code.trim());
    setState(opened ? 'idle' : 'refused');
  };

  return (
    <form
      onSubmit={submit}
      data-testid="access-form"
      className="flex flex-col gap-2 rounded-xl border-[1.5px] border-violet-300 bg-white p-3 shadow-[0_2px_12px_rgb(124_58_237/0.12)]"
    >
      <div className="flex items-center gap-2 text-[13.5px] font-semibold text-foreground">
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="flex-none text-violet-600"
        >
          <rect x="4" y="11" width="16" height="9" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
        The agent needs an access code
      </div>
      <p className="m-0 text-[12.5px] leading-normal text-muted-foreground">
        The chart editor on the left works without one. To have the agent build charts for you, ask the author of
        this demo for a code.
      </p>
      <label htmlFor="agent-access" className="sr-only">
        Access code
      </label>
      <div className="flex gap-2">
        <input
          id="agent-access"
          type="password"
          autoComplete="off"
          value={code}
          onChange={event => {
            setCode(event.target.value);
            setState('idle');
          }}
          placeholder="Access code"
          className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-[13.5px] outline-none focus:border-violet-500 focus:shadow-[0_0_0_3px_rgb(139_92_246/0.2)]"
        />
        <button
          type="submit"
          disabled={code.trim() === '' || state === 'checking'}
          className="cursor-pointer rounded-lg bg-violet-600 px-3 py-1.5 text-[12.5px] font-medium text-white transition-colors hover:bg-violet-700 disabled:cursor-default disabled:bg-violet-300"
        >
          {state === 'checking' ? 'Checking…' : 'Unlock'}
        </button>
      </div>
      {state === 'refused' && (
        <p role="alert" className="m-0 text-[12px] text-red-700">
          That code was not accepted.
        </p>
      )}
    </form>
  );
}
