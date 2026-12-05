import { useState } from 'react';
import { useSession } from '../auth/SessionProvider';
import { DEMO_USERS } from '../auth/demoUsers';

export function SignIn() {
  const { signInAs } = useSession();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pick(email: string) {
    setPending(email);
    setError(null);
    try {
      await signInAs(email);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed');
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="signin">
      <h1>Harborview Maintenance</h1>
      <p className="muted">Demo with fictional staff and rooms. Choose who you are.</p>
      <ul className="list">
        {DEMO_USERS.map((u) => (
          <li key={u.email}>
            <button className="list-row list-row--button" onClick={() => pick(u.email)} disabled={!!pending}>
              <span className="list-row__title">{u.name}</span>
              <span className="list-row__meta">{pending === u.email ? 'Signing in…' : u.blurb}</span>
            </button>
          </li>
        ))}
      </ul>
      {error && <p className="error-text" role="alert">{error}</p>}
    </div>
  );
}
