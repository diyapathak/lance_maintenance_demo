import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { useMember } from '../auth/SessionProvider';
import { useNewToMe, useQueue } from '../data/hooks';
import { UserSwitcher } from './UserSwitcher';
import { CloseIcon, GaugeIcon, GridIcon, HomeIcon, ListIcon, MenuIcon, PmIcon, SparkleIcon } from './Icons';

/**
 * Layout modeled on Lance's web app: a left sidebar (property, grouped
 * sections, signed-in user) and the page on the right. On phones the sidebar
 * becomes a slide-out menu opened from a top bar.
 *
 * Sections mirror Lance (Home · Operations → To-Dos · Facilities → Asset
 * Registry, PM, Readings) plus the onboarding module as its own group, Learn.
 * Front desk sees only To-Dos and Asset Registry.
 * Hiding links is a convenience; the database enforces what each role can do.
 */
export function AppShell() {
  const { propertyName } = useMember();
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => setMenuOpen(false), [pathname]); // close the phone menu after navigating

  return (
    <div className={`shell${menuOpen ? ' shell--menu-open' : ''}`}>
      <header className="topbar">
        <button className="icon-btn icon-btn--plain" onClick={() => setMenuOpen(true)} aria-label="Open menu">
          <MenuIcon size={22} />
        </button>
        <span className="topbar__title">{propertyName}</span>
      </header>

      <aside className="sidebar" aria-label="Main navigation">
        <div className="sidebar__property">
          <span className="property-mark" aria-hidden>{propertyName.charAt(0)}</span>
          <span className="sidebar__property-name">{propertyName}</span>
          <button className="icon-btn icon-btn--plain sidebar__close" onClick={() => setMenuOpen(false)} aria-label="Close menu">
            <CloseIcon size={20} />
          </button>
        </div>
        <SidebarNav />
        <div className="sidebar__footer">
          <UserSwitcher />
        </div>
      </aside>
      <div className="scrim" onClick={() => setMenuOpen(false)} aria-hidden />

      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}

function SidebarNav() {
  const { role, propertyId } = useMember();
  const isMaintenance = role === 'maintenance';
  const queue = useQueue(propertyId);
  const newToMe = useNewToMe(propertyId, isMaintenance);

  // Counts next to nav items, like Lance's badges.
  const active = (queue.data ?? []).filter((w) => w.status !== 'completed');
  const todoCount = active.filter((w) => w.source !== 'scheduled').length;
  const pmCount = active.filter((w) => w.source === 'scheduled').length;
  const newCount = newToMe.data?.size ?? 0;

  return (
    <nav className="sidenav">
      {isMaintenance && <NavItem to="/home" icon={<HomeIcon />} label="Home" />}

      {isMaintenance && (
        <>
          <p className="sidenav__group">Onboarding</p>
          <NavItem to="/learn" icon={<SparkleIcon />} label="Learn" newCount={newCount} />
        </>
      )}

      <p className="sidenav__group">Operations</p>
      <NavItem to="/todos" icon={<ListIcon />} label="To-Dos" count={todoCount} />

      <p className="sidenav__group">Facilities</p>
      <NavItem to="/registry" icon={<GridIcon />} label="Asset Registry" />
      {isMaintenance && <NavItem to="/pm" icon={<PmIcon />} label="PM" count={pmCount} />}
      {isMaintenance && <NavItem to="/readings" icon={<GaugeIcon />} label="Readings" />}
    </nav>
  );
}

function NavItem({ to, icon, label, count, newCount }: { to: string; icon: ReactNode; label: string; count?: number; newCount?: number }) {
  return (
    <NavLink to={to} className={({ isActive }) => `sidenav__item${isActive ? ' is-active' : ''}`}>
      <span className="sidenav__icon">{icon}</span>
      <span className="sidenav__label">{label}</span>
      {!!newCount && <span className="sidenav__new" title={`${newCount} upcoming jobs on new equipment`}>{newCount} new</span>}
      {!!count && <span className="sidenav__count">{count}</span>}
    </NavLink>
  );
}
