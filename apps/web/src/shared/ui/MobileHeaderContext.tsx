"use client";

import { createContext, ReactNode, useContext, useState } from "react";

export interface MobileHeaderSwitcherItem {
  id: string;
  label: string;
  href: string;
  logoUrl?: string | null;
  colorAcento?: string | null;
  activo?: boolean;
}

export interface MobileHeaderBrandOverride {
  title: string;
  badgeCount?: number | string | null;
  logoUrl?: string | null;
  colorAcento?: string | null;
  backHref?: string;
  ocultarFabMobile?: boolean;
  switcherItems?: MobileHeaderSwitcherItem[];
}

interface MobileHeaderContextValue {
  override: MobileHeaderBrandOverride | null;
  setOverride: (val: MobileHeaderBrandOverride | null) => void;
  pagerModeMobile: boolean;
  setPagerModeMobile: (active: boolean) => void;
}

const MobileHeaderContext = createContext<MobileHeaderContextValue>({
  override: null,
  setOverride: () => {},
  pagerModeMobile: false,
  setPagerModeMobile: () => {}
});

export function MobileHeaderProvider({ children }: { children: ReactNode }) {
  const [override, setOverride] = useState<MobileHeaderBrandOverride | null>(
    null
  );
  const [pagerModeMobile, setPagerModeMobile] = useState(false);
  return (
    <MobileHeaderContext.Provider
      value={{ override, setOverride, pagerModeMobile, setPagerModeMobile }}
    >
      {children}
    </MobileHeaderContext.Provider>
  );
}

export function useMobileHeader() {
  return useContext(MobileHeaderContext);
}
