"use client";

import { CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  NotaConfidencialVisibleDto,
  PersonaListaItemDto,
  UsuarioActivoItemDto
} from "../../shared/contracts";
import { useAuth } from "../auth/AuthContext";
import { NotaConfidencialCard } from "./NotaConfidencialCard";
import { NuevaNotaConfidencialModal } from "./NuevaNotaConfidencialModal";

export function ConsejeriaView() {
  const { usuario } = useAuth();
  const puedeCrear = Boolean(usuario?.esAncianoOPastor);

  // Notas desencriptadas viven SOLO en memoria React; nunca se persisten en storage
  const [misNotas, setMisNotas] = useState<NotaConfidencialVisibleDto[]>([]);
  const [compartidasConmigo, setCompartidasConmigo] = useState<
    NotaConfidencialVisibleDto[]
  >([]);
  const [personas, setPersonas] = useState<PersonaListaItemDto[]>([]);
  const [usuariosActivos, setUsuariosActivos] = useState<
    UsuarioActivoItemDto[]
  >([]);

  const [tabActiva, setTabActiva] = useState<"mias" | "compartidas">(
    puedeCrear ? "mias" : "compartidas"
  );
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);
  const [modalNuevaAbierto, setModalNuevaAbierto] = useState(false);

  const cargarBoveda = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [resNotas, resPersonas, resUsuarios] = await Promise.all([
        samiWebApi.listarMisNotasConfidenciales(),
        samiWebApi.listarPersonas(),
        samiWebApi.listarUsuariosActivos()
      ]);
      setMisNotas(resNotas.misNotas);
      setCompartidasConmigo(resNotas.compartidasConmigo);
      setPersonas(resPersonas.items);
      setUsuariosActivos(resUsuarios);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar las notas confidenciales en este momento."
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargarBoveda();

    // Limpiar notas descifradas de la memoria al salir de la vista
    return () => {
      setMisNotas([]);
      setCompartidasConmigo([]);
    };
  }, [cargarBoveda]);

  const listaActual = tabActiva === "mias" ? misNotas : compartidasConmigo;

  return (
    <div className="space-y-5">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
            Consejería Confidencial (RN-06)
          </h1>
          <p className="mt-0.5 text-[15px] text-[#6E6B63] dark:text-[#9E9B93]">
            Bóveda de secreto pastoral con control de acceso individual
            revocable y auditoría ciega.
          </p>
        </div>

        {puedeCrear ? (
          <button
            type="button"
            onClick={() => setModalNuevaAbierto(true)}
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#005A70] px-5 text-base font-semibold text-white transition hover:bg-[#004657]"
          >
            <Lock aria-hidden="true" className="h-4 w-4" />
            <span>Nueva Nota Confidencial</span>
          </button>
        ) : null}
      </header>

      {/* Indicador visual permanente de cifrado */}
      <div
        role="note"
        className="flex items-center gap-3 rounded-2xl border border-[#B7DDE3] bg-[#E6F2F4] px-4 py-3.5 text-sm font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
      >
        <ShieldCheck aria-hidden="true" className="h-5 w-5 shrink-0" />
        <span>
          Cifrado de extremo a reposo activo (Solo vos y tus autorizados pueden
          leer esto)
        </span>
      </div>

      {confirmacion ? (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border border-[#B7DDE3] bg-[#E6F2F4] p-4 text-base font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
        >
          <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0" />
          <span>{confirmacion}</span>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-[#F3C6C6] bg-[#FDECEC] p-4 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
        >
          {error}
        </div>
      ) : null}

      {/* Vista dividida: Mis Notas Cifradas vs Compartidas Conmigo */}
      <div className="inline-flex flex-wrap gap-2 rounded-2xl border border-[#E6E3DC] bg-white p-1.5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <button
          type="button"
          onClick={() => setTabActiva("mias")}
          className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold transition ${
            tabActiva === "mias"
              ? "bg-[#005A70] text-white"
              : "text-[#57534E] hover:bg-[#F5F3EE] dark:text-[#C8C4BC] dark:hover:bg-[#242725]"
          }`}
        >
          Mis Notas Cifradas ({misNotas.length})
        </button>

        <button
          type="button"
          onClick={() => setTabActiva("compartidas")}
          className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold transition ${
            tabActiva === "compartidas"
              ? "bg-[#005A70] text-white"
              : "text-[#57534E] hover:bg-[#F5F3EE] dark:text-[#C8C4BC] dark:hover:bg-[#242725]"
          }`}
        >
          Compartidas Conmigo ({compartidasConmigo.length})
        </button>
      </div>

      {cargando ? (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-base font-medium text-[#6E6B63] shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#9E9B93]">
          Descifrando tus notas autorizadas...
        </div>
      ) : listaActual.length === 0 ? (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-10 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <p className="text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            {tabActiva === "mias"
              ? "Aún no creaste notas confidenciales"
              : "No tenés notas compartidas activas en este momento"}
          </p>
          <p className="mt-1.5 text-base text-[#6E6B63] dark:text-[#9E9B93]">
            {tabActiva === "mias"
              ? puedeCrear
                ? "Usá el botón «Nueva Nota Confidencial» para registrar un acompañamiento privado."
                : "Solo los usuarios con habilitación de Pastor o Anciano pueden crear notas confidenciales."
              : "Cuando un pastor o anciano comparta una nota contigo, aparecerá aquí en modo solo lectura."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {listaActual.map((nota) => (
            <NotaConfidencialCard
              key={nota.notaId}
              nota={nota}
              usuariosActivos={usuariosActivos}
              mostrarNombrePersona
              onActualizada={(msg) => {
                setConfirmacion(msg);
                void cargarBoveda();
              }}
            />
          ))}
        </div>
      )}

      <NuevaNotaConfidencialModal
        abierto={modalNuevaAbierto}
        personas={personas}
        onCerrar={() => setModalNuevaAbierto(false)}
        onCreada={(msg) => {
          setModalNuevaAbierto(false);
          setConfirmacion(msg);
          setTabActiva("mias");
          void cargarBoveda();
        }}
      />
    </div>
  );
}
