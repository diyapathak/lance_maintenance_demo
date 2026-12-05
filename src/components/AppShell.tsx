import { NavLink, Outlet } from 'react-router';
import { useMember } from '../auth/SessionProvider';
import { UserSwitcher } from './UserSwitcher';
import { GridIcon, ListIcon, PlusCircleIcon } from './Icons';

export function AppShell() {
  const { role, propertyName } = useMember();

  // Everyone can browse the queue and registry; editing rights are enforced by the database.
  // Front desk creates tickets with the + on Requests, so they don't need a separate tab.
  const registry = { to: '/registry', label: 'Registry', icon: <GridIcon size={22} /> };
  const tabs =
    role === 'maintenance'
      ? [
          { to: '/today', label: 'My work', icon: <ListIcon size={22} /> },
          { to: '/requests/new', label: 'New request', icon: <PlusCircleIcon size={22} /> },
          registry,
        ]
      : [{ to: '/requests', label: 'Requests', icon: <ListIcon size={22} />, end: true }, registry];

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-header__property">
          <span className="property-mark" aria-hidden>
            {propertyName.charAt(0)}
          </span>
          <span>{propertyName}</span>
        </div>
        <UserSwitcher />
      </header>

      <main className="app-main">
        <Outlet />
      </main>

      <nav className="tabbar" aria-label="Main">
        {tabs.map((t) => (
          <NavLink key={t.to} to={t.to} end={'end' in t} className={({ isActive }) => `tabbar__item${isActive ? ' is-active' : ''}`}>
            {t.icon}
            <span>{t.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
