import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useMember, useSession } from '../auth/SessionProvider';
import { DEMO_USERS } from '../auth/demoUsers';

/** Demo-only: signs in as another fictional user. Access is still enforced by the database. */
export function UserSwitcher() {
  const { displayName, role } = useMember();
  const { session, signInAs } = useSession();
  const current = DEMO_USERS.find((u) => u.email === session?.user.email);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onChange(email: string) {
    setBusy(true);
    setError(null);
    try {
      await signInAs(email);
      navigate('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <label className="switcher">
      <span className="switcher__label">{current?.blurb ?? (role === 'maintenance' ? 'Maintenance' : 'Front desk')}</span>
      <select
        value={session?.user.email ?? ''}
        disabled={busy}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Signed in as"
        title={error ?? undefined}
      >
        {!current && <option value="">{displayName}</option>}
        {DEMO_USERS.map((u) => (
          <option key={u.email} value={u.email}>
            {u.name}
          </option>
        ))}
      </select>
    </label>
  );
}
