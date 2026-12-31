"use client";

import { BookOpen, Music2 } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { SwipeableTabPager } from "../../components/mobile/SwipeableTabPager";
import { CancioneroExplorerView } from "../cancionero/CancioneroExplorerView";
import { BibliotecaExplorerView } from "./BibliotecaExplorerView";

type TabBiblioteca = "materiales" | "cancionero";

export function BibliotecaPortalView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabParam =
    searchParams.get("tab") === "cancionero" ? "cancionero" : "materiales";
  const [activeTab, setActiveTab] = useState<TabBiblioteca>(tabParam);

  useEffect(() => {
    setActiveTab(tabParam);
  }, [tabParam]);

  const handleTabChange = useCallback(
    (nextId: string) => {
      const next: TabBiblioteca =
        nextId === "cancionero" ? "cancionero" : "materiales";
      setActiveTab(next);
      const params = new URLSearchParams(searchParams.toString());
      if (next === "cancionero") {
        params.set("tab", "cancionero");
      } else {
        params.delete("tab");
      }
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  return (
    <div className="space-y-4">
      <SwipeableTabPager
        ariaLabel="Secciones de Biblioteca"
        activeTabId={activeTab}
        onTabChange={handleTabChange}
        tabs={[
          {
            id: "materiales",
            label: "Materiales",
            icon: <BookOpen className="h-4 w-4" aria-hidden="true" />,
            render: () => <BibliotecaExplorerView contexto="general" />
          },
          {
            id: "cancionero",
            label: "Cancionero",
            icon: <Music2 className="h-4 w-4" aria-hidden="true" />,
            render: () => <CancioneroExplorerView />
          }
        ]}
      />
    </div>
  );
}
