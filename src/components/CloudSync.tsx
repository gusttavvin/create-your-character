import { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from '../lib/auth';
import { accountOf, pushChanged, syncAtLogin, type Kind, type Store } from '../lib/cloud';

/**
 * Keeps what a teacher makes in her account while she is logged in (lib/cloud.ts does the work;
 * this runs it): once when she logs in or opens the site, then a look every second and a half
 * for something changed. Nothing runs for a student, a guest, or with no server.
 *
 *  off     nobody to keep anything for
 *  saving  something is on its way to the account
 *  saved   the account has everything
 *  failed  the account could not be reached: what she makes is on this computer only, for now
 */
export type CloudState = 'off' | 'saving' | 'saved' | 'failed';

const CloudContext = createContext<CloudState>('off');

/** Where what a teacher types is kept, to tell her so under what she types. */
export function useSavedWhere() {
  const state = useContext(CloudContext);
  return state === 'saved' || state === 'saving' ? 'in your account' : 'on this computer';
}

export const CloudProvider = CloudContext.Provider;

/** The computer's storage, which a browser may block: then nothing is kept at all. */
const store: Store = {
  getItem: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  setItem: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* full or blocked: the account still has it */
    }
  },
  removeItem: (k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      /* blocked */
    }
  },
};

/**
 * `version` goes up when what the account keeps has just come down to this computer: the page
 * on the screen read the storage before that, and is started again to read it now.
 */
export function useCloudSync(): { state: CloudState; version: number } {
  const { role, user, ready } = useAuth();
  const [state, setState] = useState<CloudState>('off');
  const [version, setVersion] = useState(0);
  const id = ready && role === 'teacher' ? user?.id : undefined;

  useEffect(() => {
    const account = id ? accountOf(id) : null;
    if (!id || !account) {
      setState('off');
      return;
    }
    let stopped = false;
    let busy = false;
    let matched = false;
    /** After the account could not be reached: not tried again before this (it was asked every look). */
    let notBefore = 0;
    const waiting = new Map<Kind, string>();

    const look = async (now = false) => {
      if (busy || stopped || Date.now() < notBefore) return;
      busy = true;
      try {
        if (!matched) {
          // not yet the same as the account (or it could not be reached: tried again)
          const r = await syncAtLogin(id, store, account);
          if (stopped) return;
          if (!r.reached) {
            notBefore = Date.now() + 30000;
            setState('failed');
            return;
          }
          matched = true;
          if (r.changed) setVersion((v) => v + 1);
          setState(r.ok ? 'saved' : 'failed');
          return;
        }
        let r = await pushChanged(store, account, waiting);
        // (leaving the page: what was just typed goes now, not at the next look)
        if (now && r === 'waiting') r = await pushChanged(store, account, waiting);
        if (stopped) return;
        if (r === 'failed') notBefore = Date.now() + 10000;
        if (r === 'waiting') setState('saving');
        else if (r !== 'same') setState(r);
      } finally {
        busy = false;
      }
    };

    setState('saving');
    void look();
    const timer = window.setInterval(() => void look(), 1500);
    const leaving = () => {
      if (document.visibilityState === 'hidden') void look(true);
    };
    document.addEventListener('visibilitychange', leaving);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', leaving);
    };
  }, [id]);

  return { state, version };
}

const NOTES: Record<Exclude<CloudState, 'off'>, string> = {
  saving: 'Saving what you made in your account…',
  saved: 'Everything you made is saved in your account',
  failed: 'Not saved in your account yet: it is on this computer only. It is tried again by itself.',
};

/** A little cloud beside the teacher's name: what she made is in her account, on its way, or not. */
export function CloudBadge({ state }: { state: CloudState }) {
  if (state === 'off') return null;
  return (
    <span className={`cloud-badge is-${state}`} title={NOTES[state]} role="status" aria-label={NOTES[state]}>
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="M7 18.5h10a4 4 0 0 0 .6-7.96A5.5 5.5 0 0 0 7.1 9.2 4.7 4.7 0 0 0 7 18.5z" />
        {state === 'saved' && <path className="cloud-tick" d="M9.3 13.6l2 2 3.6-4" />}
        {state === 'failed' && <path className="cloud-tick" d="M12 10.5v3.3M12 16v.2" />}
      </svg>
      {state === 'failed' && <span>Not saved</span>}
    </span>
  );
}
