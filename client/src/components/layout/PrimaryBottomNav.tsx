import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { PRIMARY_NAV_ITEMS, primaryNavIndex } from '@/lib/primary-nav';
import { playTabSwitch } from '@/lib/sounds';
import { selectionHaptic } from '@/lib/platform/native-runtime';
import { isCelebrationNavLocked, subscribeCelebrationNavLock } from '@/lib/celebration-nav-lock';

export function PrimaryBottomNav() {
  const location = useLocation();
  const [navLocked, setNavLocked] = useState(isCelebrationNavLocked);
  const activeIndex = primaryNavIndex(location.pathname);

  useEffect(() => subscribeCelebrationNavLock(() => setNavLocked(isCelebrationNavLocked())), []);

  return (
    <nav
      className={`ev ev-bottomnav${navLocked ? ' is-locked' : ''}`}
      aria-label="Navegação principal"
      aria-disabled={navLocked || undefined}
    >
      {PRIMARY_NAV_ITEMS.map(({ to, icon: Icon, label, tone }, index) => {
        const active = index === activeIndex;
        return (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            data-tone={tone}
            aria-current={active ? 'page' : undefined}
            className={`ev-bottomnav__item${active ? ' is-active' : ''}`}
            onClick={(event) => {
              if (navLocked) {
                event.preventDefault();
                return;
              }
              if (active) return;
              playTabSwitch();
              void selectionHaptic();
            }}
          >
            <span className="ev-bottomnav__icon" aria-hidden>
              <Icon size={21} strokeWidth={active ? 2.75 : 2.35} />
            </span>
            <span className="ev-bottomnav__label">{label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
