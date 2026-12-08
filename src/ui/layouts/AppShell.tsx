import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { shouldAutoExitFocusMode } from '@/domain/focus';
import { calculateStreak } from '@/domain/stats';
import { db } from '@/infrastructure/db';
import {
  applyAtmosphereToDocument,
  useAtmosphereStore,
} from '@/state/useAtmosphereStore';
import { useFocusModeStore } from '@/state/useFocusModeStore';
import { useTimerStore } from '@/state/useTimerStore';

const NAV_ITEMS = [
  { to: '/', label: 'Temporizador', mobileLabel: 'Timer', icon: 'timer' },
  { to: '/library', label: 'Biblioteca', mobileLabel: 'Biblioteca', icon: 'library_books' },
  { to: '/stats', label: 'Estadísticas', mobileLabel: 'Stats', icon: 'bar_chart' },
  { to: '/settings', label: 'Ajustes', mobileLabel: 'Ajustes', icon: 'settings' },
] as const;

export function AppShell() {
  const atmosphere = useAtmosphereStore((s) => s.atmosphere);
  const timerStatus = useTimerStore((s) => s.snapshot.status);
  const sessions = useLiveQuery(() => db.sessions.toArray(), [], []);
  const streak = calculateStreak(sessions);
  const location = useLocation();
  const focusMode = useFocusModeStore((s) => s.focusMode);
  const exitFocusMode = useFocusModeStore((s) => s.exitFocusMode);
  const previousStatusRef = useRef(timerStatus);

  useEffect(() => {
    applyAtmosphereToDocument(atmosphere);
  }, [atmosphere]);

  useEffect(() => {
    const previousStatus = previousStatusRef.current;
    previousStatusRef.current = timerStatus;
    if (focusMode && shouldAutoExitFocusMode(previousStatus, timerStatus)) {
      exitFocusMode();
    }
  }, [timerStatus, focusMode, exitFocusMode]);

  useEffect(() => {
    if (focusMode && location.pathname !== '/') {
      exitFocusMode();
    }
  }, [location.pathname, focusMode, exitFocusMode]);

  return (
    <div className="flex h-dvh overflow-hidden bg-surface text-on-surface">
      {/* Desktop persistent left rail (Stitch: 256px) */}
      <aside
        className={
          focusMode
            ? 'hidden'
            : 'hidden h-full w-64 shrink-0 flex-col justify-between border-r border-outline-variant bg-surface-container-low p-6 lg:flex'
        }
      >
        <div className="flex flex-col gap-8">
          <div className="flex items-center gap-2.5">
            <span
              className="material-symbols-outlined text-2xl text-primary"
              aria-hidden="true"
            >
              menu_book
            </span>
            <div className="flex flex-col">
              <span className="font-headline text-xl font-semibold leading-tight text-on-surface">
                BookTime
              </span>
              <span className="text-xs font-medium text-on-surface-variant">
                Lectura local-first
              </span>
            </div>
          </div>

          <nav aria-label="Navegación principal" className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-full px-4 py-2.5 text-sm font-medium transition-colors duration-150 ${
                    isActive
                      ? 'bg-secondary-container text-on-secondary-container'
                      : 'text-on-surface-variant hover:bg-surface-container'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="flex items-center gap-3.5">
                      <span
                        className="material-symbols-outlined text-xl"
                        style={
                          isActive
                            ? { fontVariationSettings: "'FILL' 1" }
                            : undefined
                        }
                        aria-hidden="true"
                      >
                        {item.icon}
                      </span>
                      <span>{item.label}</span>
                    </span>
                    {item.to === '/' && timerStatus === 'running' && (
                      <span
                        className="h-2 w-2 rounded-full bg-primary"
                        aria-label="Temporizador en curso"
                      />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <Link
            to="/add"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-medium text-on-primary transition-colors duration-150 hover:bg-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span className="material-symbols-outlined text-xl" aria-hidden="true">
              add
            </span>
            <span>Añadir libro</span>
          </Link>
        </div>

        {/* Streak card footer */}
        <div className="flex items-center justify-between rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
          <div className="flex flex-col">
            <span className="text-xs font-medium text-on-surface-variant">
              Racha actual
            </span>
            <span className="font-headline text-base font-semibold tabular-nums text-tertiary">
              {streak} {streak === 1 ? 'día' : 'días'}
            </span>
          </div>
          <span
            className="material-symbols-outlined text-2xl text-tertiary"
            aria-hidden="true"
          >
            local_fire_department
          </span>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header
          className={
            focusMode
              ? 'hidden'
              : 'flex items-center justify-between border-b border-outline-variant bg-surface-container-low px-4 py-3 lg:hidden'
          }
        >
          <div className="flex items-center gap-2">
            <span
              className="material-symbols-outlined text-xl text-primary"
              aria-hidden="true"
            >
              menu_book
            </span>
            <span className="font-headline text-lg font-semibold text-on-surface">
              BookTime
            </span>
          </div>
          <Link
            to="/add"
            className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-on-primary"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              add
            </span>
            <span>Añadir</span>
          </Link>
        </header>

        <main
          className={
            focusMode
              ? 'mx-auto w-full max-w-2xl flex-1 overflow-y-auto px-4 pt-6 pb-10'
              : 'mx-auto w-full max-w-5xl flex-1 overflow-y-auto px-4 pt-6 pb-8 lg:px-8 lg:py-8'
          }
        >
          <Outlet />
        </main>

        {/* Mobile bottom navigation bar: docks below the content instead of
            floating over it, so no control can end up underneath. */}
        <nav
          aria-label="Navegación móvil"
          className={
            focusMode
              ? 'hidden'
              : 'z-20 flex shrink-0 items-center justify-around border-t border-outline-variant bg-surface-container-low px-2 py-2 lg:hidden'
          }
        >
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              `relative flex flex-col items-center gap-0.5 rounded-full px-4 py-1 text-xs font-medium transition-colors duration-150 ${
                isActive
                  ? 'bg-secondary-container text-on-secondary-container'
                  : 'text-on-surface-variant'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className="material-symbols-outlined text-xl"
                  style={
                    isActive
                      ? { fontVariationSettings: "'FILL' 1" }
                      : undefined
                  }
                  aria-hidden="true"
                >
                  {item.icon}
                </span>
                <span>{item.mobileLabel}</span>
                {item.to === '/' && timerStatus === 'running' && (
                  <span className="absolute top-1 right-2.5 h-2 w-2 rounded-full bg-primary" />
                )}
              </>
            )}
          </NavLink>
        ))}
        </nav>
      </div>
    </div>
  );
}
