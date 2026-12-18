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
  logoUrl?: string | null;
  colorAcento?: string | null;
  backHref?: string;
  ocultarFabMobile?: boolean;
  switcherItems?: MobileHeaderSwitcherItem[];
}

interface MobileHeaderContextValue {
  override: MobileHeaderBrandOverride | null;
  setOverride: (val: MobileHeaderBrandOverride | null) => void;
}

const MobileHeaderContext = createContext<MobileHeaderContextValue>({
  override: null,
  setOverride: () => {}
});

export function MobileHeaderProvider({ children }: { children: ReactNode }) {
  const [override, setOverride] = useState<MobileHeaderBrandOverride | null>(
    null
  );
  return (
    <MobileHeaderContext.Provider value={{ override, setOverride }}>
      {children}
    </MobileHeaderContext.Provider>
  );
}

export function useMobileHeader() {
  return useContext(MobileHeaderContext);
}
