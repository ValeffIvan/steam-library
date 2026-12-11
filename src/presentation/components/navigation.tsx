'use client';
/**
 * Shared client state for URL-driven navigation: pending transitions (so the
 * results dim while the server renders) and the mobile filter drawer.
 */
import { useRouter } from 'next/navigation';
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState, useTransition } from 'react';

interface Nav {
  go: (href: string) => void;
  refresh: () => void;
  pending: boolean;
  filtersOpen: boolean;
  setFiltersOpen: (open: boolean) => void;
}

const NavContext = createContext<Nav | null>(null);

export function NavProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const go = useCallback((href: string) => {
    startTransition(() => router.replace(href, { scroll: false }));
  }, [router]);
  const refresh = useCallback(() => startTransition(() => router.refresh()), [router]);
  const value = useMemo(() => ({ go, refresh, pending, filtersOpen, setFiltersOpen }), [go, refresh, pending, filtersOpen]);
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

export function useNav(): Nav {
  const ctx = useContext(NavContext);
  if (!ctx) throw new Error('useNav fuera de NavProvider');
  return ctx;
}

export function Results({ children }: { children: ReactNode }) {
  const { pending } = useNav();
  return (
    <div className="results" aria-busy={pending} data-pending={pending || undefined}>
      {children}
    </div>
  );
}
