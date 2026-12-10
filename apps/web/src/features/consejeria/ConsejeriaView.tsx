"use client";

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
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A] sm:text-3xl">
            Consejería Confidencial (RN-06)
          </h1>
          <p className="mt-1 text-base text-slate-600">
            Bóveda de secreto pastoral con control de acceso individual
            revocable.
          </p>
        </div>

        {puedeCrear ? (
          <button
            type="button"
            onClick={() => setModalNuevaAbierto(true)}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand-petrol px-5 text-base font-bold text-white transition hover:bg-brand-petrol-dark"
          >
            <span aria-hidden="true">🔒</span>
            <span>Nueva Nota Confidencial</span>
          </button>
        ) : null}
      </header>

      {/* Indicador visual permanente de cifrado */}
      <div
        role="note"
        className="flex items-center gap-3 rounded-2xl border border-brand-petrol/30 bg-brand-petrol/10 px-5 py-4 text-base font-bold text-brand-petrol"
      >
        <span aria-hidden="true" className="text-xl">
          🛡️
        </span>
        <span>
          Cifrado de extremo a reposo activo (Solo vos y tus autorizados pueden
          leer esto)
        </span>
      </div>

      {confirmacion ? (
        <div
          role="status"
          className="rounded-2xl border-2 border-emerald-600 bg-emerald-50 p-5 text-lg font-bold text-emerald-900"
        >
          ✓ {confirmacion}
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-5 text-base font-semibold text-red-900"
        >
          {error}
        </div>
      ) : null}

      {/* Vista dividida: Mis Notas Cifradas vs Compartidas Conmigo */}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => setTabActiva("mias")}
          className={`min-h-[48px] rounded-xl border-[1.5px] px-5 text-base font-bold transition ${
            tabActiva === "mias"
              ? "border-brand-petrol bg-brand-petrol text-white"
              : "border-slate-300 bg-white text-slate-800 hover:border-brand-petrol"
          }`}
        >
          Mis Notas Cifradas ({misNotas.length})
        </button>

        <button
          type="button"
          onClick={() => setTabActiva("compartidas")}
          className={`min-h-[48px] rounded-xl border-[1.5px] px-5 text-base font-bold transition ${
            tabActiva === "compartidas"
              ? "border-brand-petrol bg-brand-petrol text-white"
              : "border-slate-300 bg-white text-slate-800 hover:border-brand-petrol"
          }`}
        >
          Compartidas Conmigo ({compartidasConmigo.length})
        </button>
      </div>

      {cargando ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-lg font-semibold text-slate-600">
          Descifrando tus notas autorizadas...
        </div>
      ) : listaActual.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
          <p className="text-xl font-bold text-[#0F172A]">
            {tabActiva === "mias"
              ? "Aún no creaste notas confidenciales"
              : "No tenés notas compartidas activas en este momento"}
          </p>
          <p className="mt-2 text-base text-slate-600">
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
