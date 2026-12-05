import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { useMembership } from '../data/hooks';
import type { Membership } from '../data/api';
import { DEMO_PASSWORD } from './demoUsers';

type SessionState = {
  /** undefined while the stored session is being restored */
  session: Session | null | undefined;
  membership: Membership | null | undefined;
  membershipError: Error | null;
  signInAs: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const membershipQuery = useMembership(session?.user.id);

  async function signInAs(email: string) {
    if (!DEMO_PASSWORD) throw new Error('VITE_DEMO_PASSWORD is not set.');
    await supabase.auth.signOut();
    queryClient.clear(); // never show the previous user's cached data
    const { error } = await supabase.auth.signInWithPassword({ email, password: DEMO_PASSWORD });
    if (error) throw error;
  }

  async function signOut() {
    await supabase.auth.signOut();
    queryClient.clear();
  }

  return (
    <SessionContext.Provider
      value={{
        session,
        membership: session ? membershipQuery.data : null,
        membershipError: membershipQuery.error,
        signInAs,
        signOut,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}

/** For screens rendered behind the auth gate, where membership is guaranteed. */
export function useMember(): Membership & { userId: string } {
  const { session, membership } = useSession();
  if (!session || !membership) throw new Error('useMember used outside the signed-in app');
  return { ...membership, userId: session.user.id };
}
