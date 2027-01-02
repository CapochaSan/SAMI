"use client";

import { BookOpen, BookOpenCheck, Music2 } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { SwipeableTabPager } from "../../components/mobile/SwipeableTabPager";
import { CancioneroExplorerView } from "../cancionero/CancioneroExplorerView";
import { PlanLecturaTab } from "../lectura-biblica/PlanLecturaTab";
import { BibliotecaExplorerView } from "./BibliotecaExplorerView";

type TabBiblioteca = "materiales" | "cancionero" | "plan-lectura";

function resolveTabParam(raw: string | null): TabBiblioteca {
  if (raw === "cancionero") return "cancionero";
  if (raw === "plan-lectura") return "plan-lectura";
  return "materiales";
}

export interface BibliotecaPortalViewProps {
  soloLecturaMiembro?: boolean;
}

export function BibliotecaPortalView({
  soloLecturaMiembro = false
}: BibliotecaPortalViewProps = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabParam = resolveTabParam(searchParams.get("tab"));
  const [activeTab, setActiveTab] = useState<TabBiblioteca>(tabParam);

  useEffect(() => {
    setActiveTab(tabParam);
  }, [tabParam]);

  const handleTabChange = useCallback(
    (nextId: string) => {
      const next = resolveTabParam(nextId);
      setActiveTab(next);
      const params = new URLSearchParams(searchParams.toString());
      if (next === "materiales") {
        params.delete("tab");
      } else {
        params.set("tab", next);
      }
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  return (
    <div className="w-full min-w-0 max-w-full space-y-4">
      <SwipeableTabPager
        ariaLabel="Secciones de Biblioteca"
        activeTabId={activeTab}
        onTabChange={handleTabChange}
        tabs={[
          {
            id: "materiales",
            label: "Materiales",
            icon: <BookOpen className="h-4 w-4" aria-hidden="true" />,
            render: () => (
              <BibliotecaExplorerView
                contexto="general"
                soloLecturaMiembro={soloLecturaMiembro}
              />
            )
          },
          {
            id: "cancionero",
            label: "Cancionero",
            icon: <Music2 className="h-4 w-4" aria-hidden="true" />,
            render: () => (
              <CancioneroExplorerView
                soloLecturaMiembro={soloLecturaMiembro}
              />
            )
          },
          {
            id: "plan-lectura",
            label: "Plan de Lectura",
            icon: <BookOpenCheck className="h-4 w-4" aria-hidden="true" />,
            render: () => <PlanLecturaTab />
          }
        ]}
      />
    </div>
  );
}
