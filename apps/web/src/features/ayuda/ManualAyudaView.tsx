"use client";

import {
  BookOpen,
  HelpCircle,
  Image as ImageIcon,
  Lock,
  ShieldCheck,
  Users
} from "lucide-react";
import { useState } from "react";
import { SwipeableTabPager } from "../../components/mobile/SwipeableTabPager";

type TabManual = "servidores" | "encargados" | "pastores";

interface SeccionGuia {
  titulo: string;
  resumen: string;
  imagenArchivo: string;
  imagenAlt: string;
  pasos: string[];
}

const CONTENIDO_MANUAL: Record<TabManual, SeccionGuia[]> = {
  servidores: [
    {
      titulo: "1. Registro rápido de visitantes en recepción",
      resumen:
        "Cargá los datos esenciales de quien visita por primera vez en menos de 30 segundos.",
      imagenArchivo: "/manual/servidor-recepcion.png",
      imagenAlt: "Pantalla de alta rápida de visitante en SAMI",
      pasos: [
        "Ingresá a Personas desde el menú principal y tocá «+ Nuevo visitante».",
        "Completá nombre, apellido, teléfono de contacto y fecha de visita.",
        "Guardá el registro: la persona quedará en estado Visitante lista para seguimiento."
      ]
    },
    {
      titulo: "2. Consulta básica del directorio",
      resumen:
        "Buscá personas por nombre o teléfono y consultá su información de contacto autorizada.",
      imagenArchivo: "/manual/servidor-directorio.png",
      imagenAlt: "Buscador del directorio de personas",
      pasos: [
        "Usá el buscador superior en Personas para filtrar por nombre o apellido.",
        "Tocá la ficha para ver teléfono, estado y ministerios o células donde participa.",
        "Por privacidad, los datos confidenciales de Consejería nunca aparecen en esta vista."
      ]
    },
    {
      titulo: "3. Cambio de tema visual e instalación de la PWA",
      resumen:
        "Personalizá la apariencia de SAMI e instalala como aplicación en tu celular o computadora.",
      imagenArchivo: "/manual/servidor-tema-pwa.png",
      imagenAlt: "Selector de tema y opción instalar aplicación",
      pasos: [
        "Entrá a Configuración (Ajustes) desde el menú lateral o el menú «Más» en móvil.",
        "Elegí el tema visual que prefieras (Marfil clásico, Turquesa, Petróleo noche u Oscuro).",
        "Para instalar la app (PWA), tocá «Agregar a pantalla de inicio» en Safari/Chrome o el ícono de instalación en la barra del navegador."
      ]
    }
  ],
  encargados: [
    {
      titulo: "1. Gestión de integrantes en Ministerios y Células",
      resumen:
        "Sumá participantes, asigná roles internos y mantené actualizada la lista de tu equipo.",
      imagenArchivo: "/manual/encargado-integrantes.png",
      imagenAlt: "Gestión de integrantes en ministerio y célula",
      pasos: [
        "Abrí tu Ministerio o Célula asignada desde el menú principal.",
        "En la pestaña Integrantes, usá «Sumar» para buscar personas de la congregación y agregarlas.",
        "Si sos Encargado del ministerio o de la célula, podés cambiar roles internos o quitar participantes."
      ]
    },
    {
      titulo: "2. Agenda, Espacios Comunes y Períodos de Receso",
      resumen:
        "Programá horarios fijos, eventos especiales y verificá disponibilidad de salones sin superposiciones.",
      imagenArchivo: "/manual/encargado-agenda.png",
      imagenAlt: "Calendario de Agenda con espacios comunes",
      pasos: [
        "Ingresá a Agenda (o a la pestaña Agenda dentro de tu Ministerio).",
        "Al crear un horario fijo o reunión, elegí un Espacio Común (el sistema evita choques horarios) o «Otro (lugar libre)».",
        "Para reuniones internas de equipo, seleccioná visibilidad «Solo este ministerio». También podés cargar Recesos para pausar horarios fijos en vacaciones."
      ]
    },
    {
      titulo: "3. Tareas del Ministerio y Encuentros de Célula",
      resumen:
        "Organizá responsables por fecha, cambiá estados en 1 clic y tomá asistencia en encuentros.",
      imagenArchivo: "/manual/encargado-tareas-encuentros.png",
      imagenAlt: "Tablero de tareas y asistencia de encuentros",
      pasos: [
        "En la pestaña Tareas de tu Ministerio, asigná responsabilidades y cambiá el estado («Pendiente», «En curso», «Completada», «Cancelada») en 1 clic desde la píldora.",
        "En Células (Encargado de célula o del ministerio padre), usá la pestaña Encuentros para crear la reunión y marcar presentes.",
        "Las notas generales del encuentro se guardan en «Notas» de la célula."
      ]
    },
    {
      titulo: "4. Acceso a Notas Confidenciales compartidas",
      resumen:
        "Consultá en modo solo lectura las notas que un Pastor o Anciano te haya compartido.",
      imagenArchivo: "/manual/encargado-consejeria-compartida.png",
      imagenAlt: "Bandeja de notas compartidas con compromiso RN-06",
      pasos: [
        "Cuando recibas una nota compartida, verás el acceso «Consejería» en tu menú.",
        "Antes de leer por primera vez, aceptá el compromiso de secreto pastoral (queda registrado en auditoría ciega).",
        "Las notas compartidas son de solo lectura y no pueden re-compartirse ni guardarse offline."
      ]
    }
  ],
  pastores: [
    {
      titulo: "1. Ciclo de vida de 7 estados y Disciplina Pastoral",
      resumen:
        "Acompañá el recorrido espiritual de cada persona desde su primera visita hasta el liderazgo.",
      imagenArchivo: "/manual/pastor-ciclo-disciplina.png",
      imagenAlt: "Flujo de estados y panel de disciplina pastoral",
      pasos: [
        "En la ficha de cada persona, consultá su estado actual y avanzá etapas con trazabilidad automática.",
        "En la sección de Disciplina Pastoral (oculta para roles técnicos), podés activar o levantar una medida pastoral.",
        "Al activar disciplina, podés suspender automáticamente asignaciones activas en ministerios y células."
      ]
    },
    {
      titulo: "2. Consejería Confidencial (RN-06) y Procesos Pastorales",
      resumen:
        "Registrá acompañamientos cifrados con AES-256-GCM y agrupá casos individuales, de noviazgo o matrimonio.",
      imagenArchivo: "/manual/pastor-consejeria-procesos.png",
      imagenAlt: "Bóveda de Consejería Confidencial y Procesos Pastorales",
      pasos: [
        "En Consejería, usá «Inicio» para ver KPIs y procesos recientes, «Seguimiento» para tu lista prioritaria y «Procesos» para abrir la vista completa de cada proceso.",
        "Al crear una nota dentro de un Proceso Pastoral, se asocia automáticamente a todos los participantes del proceso.",
        "El contenido de las notas permanece oculto hasta tocar «Ver contenido», y todas las acciones se gestionan desde «Gestionar ▾»."
      ]
    },
    {
      titulo: "3. Reportes, Usuarios y Códigos de Unión Temporal",
      resumen:
        "Exportá métricas pastorales, separá roles técnicos/pastorales y habilitá ingresos masivos para talleres.",
      imagenArchivo: "/manual/pastor-usuarios-codigos.png",
      imagenAlt: "Gestión de usuarios y código de unión temporal",
      pasos: [
        "En Reportes, filtrá por período o ministerio y exportá en PDF o CSV.",
        "En Usuarios, diferenciá entre «Pastor / Anciano» (acceso pastoral y RN-06) y «Administrador de Sistema» (gestión técnica sin acceso a Consejería ni Disciplina).",
        "En «Código de Unión Temporal (Talleres)», generá un código corto con vigencia (2h, 24h o 7d) para que nuevos servidores se vinculen rápidamente."
      ]
    }
  ]
};

function ManualScreenshot({
  src,
  alt
}: {
  src: string;
  alt: string;
}) {
  const [errorImg, setErrorImg] = useState(false);

  if (errorImg) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D5D0C5] bg-[#F7F5F0] px-4 py-8 text-center dark:border-[#2B2E2C] dark:bg-[#242725]">
        <ImageIcon
          className="mb-2 h-8 w-8 text-[#9E9B93]"
          aria-hidden="true"
        />
        <p className="text-xs font-semibold text-[#57534E] dark:text-[#C8C4BC]">
          Espacio reservado para captura de pantalla
        </p>
        <p className="mt-0.5 font-mono text-[11px] text-[#78746C] dark:text-[#9E9B93]">
          {src}
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#242725]">
      <img
        src={src}
        alt={alt}
        onError={() => setErrorImg(true)}
        className="h-auto w-full object-cover"
      />
    </div>
  );
}

export function ManualAyudaView() {
  const [tab, setTab] = useState<TabManual>("servidores");

  const renderSecciones = (tabId: TabManual) => (
    <div className="grid gap-4 pb-2 lg:grid-cols-2 lg:gap-5">
      {CONTENIDO_MANUAL[tabId].map((sec) => (
        <article
          key={sec.titulo}
          className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 md:p-5 md:shadow-saac"
        >
          <div className="space-y-3">
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--text)]">
                {sec.titulo}
              </h2>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                {sec.resumen}
              </p>
            </div>

            <ol className="space-y-2 text-sm text-[var(--text)]">
              {sec.pasos.map((paso, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E6F2F4] text-xs font-bold tabular-nums text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                    {idx + 1}
                  </span>
                  <span>{paso}</span>
                </li>
              ))}
            </ol>
          </div>

          <ManualScreenshot src={sec.imagenArchivo} alt={sec.imagenAlt} />
        </article>
      ))}
    </div>
  );

  return (
    <SwipeableTabPager
      ariaLabel="Guías por rol en SAMI"
      activeTabId={tab}
      onTabChange={(id) => setTab(id as TabManual)}
      headerSlot={
        <header className="flex flex-col justify-between gap-2 pb-1 sm:flex-row sm:items-center sm:gap-3 md:pb-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <HelpCircle
                className="h-5 w-5 shrink-0 text-[#005A70] dark:text-[#67C6D4] md:h-6 md:w-6"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h1 className="truncate text-[19px] font-semibold tracking-tight text-[var(--text)] md:text-[22px]">
                Manual de Usuario por Rol
              </h1>
            </div>
            <p className="mt-0.5 hidden text-[15px] text-[var(--text-muted)] md:block">
              Guía práctica paso a paso para aprovechar SAMI según tus permisos en
              Iglesia Río de Vida.
            </p>
          </div>

          <span className="hidden items-center gap-1.5 self-start rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-semibold text-[var(--text-muted)] sm:inline-flex">
            <ShieldCheck
              className="h-3.5 w-3.5 text-[#005A70] dark:text-[#67C6D4]"
              strokeWidth={1.75}
            />
            <span>Guía visual v1.2</span>
          </span>
        </header>
      }
      tabs={[
        {
          id: "servidores",
          label: "Servidores / Recepción",
          icon: <Users className="h-4 w-4 shrink-0" strokeWidth={1.75} />,
          render: () => renderSecciones("servidores")
        },
        {
          id: "encargados",
          label: "Encargados de Ministerio / Células",
          icon: <BookOpen className="h-4 w-4 shrink-0" strokeWidth={1.75} />,
          render: () => renderSecciones("encargados")
        },
        {
          id: "pastores",
          label: "Pastores / Ancianos",
          icon: <Lock className="h-4 w-4 shrink-0" strokeWidth={1.75} />,
          render: () => renderSecciones("pastores")
        }
      ]}
    />
  );
}
