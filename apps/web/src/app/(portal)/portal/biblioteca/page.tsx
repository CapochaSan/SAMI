import { Suspense } from "react";
import { BibliotecaPortalView } from "../../../../features/biblioteca/BibliotecaPortalView";

export default function PortalBibliotecaPage() {
  return (
    <Suspense fallback={null}>
      <BibliotecaPortalView soloLecturaMiembro />
    </Suspense>
  );
}
