import { NavLink, Outlet } from 'react-router';
import { useMember } from '../auth/SessionProvider';
import { UserSwitcher } from './UserSwitcher';
import { GridIcon, ListIcon, PlusCircleIcon } from './Icons';

export function AppShell() {
  const { role, propertyName } = useMember();

  // Everyone can browse the queue and registry; editing rights are enforced by the database.
  const work = { to: '/today', label: role === 'maintenance' ? 'My work' : 'Requests', icon: <ListIcon size={22} /> };
  const create = { to: '/requests/new', label: 'New request', icon: <PlusCircleIcon size={22} /> };
  const registry = { to: '/registry', label: 'Registry', icon: <GridIcon size={22} /> };
  const tabs = role === 'maintenance' ? [work, create, registry] : [create, work, registry];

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
          <NavLink key={t.to} to={t.to} className={({ isActive }) => `tabbar__item${isActive ? ' is-active' : ''}`}>
            {t.icon}
            <span>{t.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
