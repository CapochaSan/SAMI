"use client";

import { FormEvent, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  ActualizarPersonaSchema,
  EstadoCivilDto,
  PersonaDetalleDto,
  SexoDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";

export interface EditarPersonaModalProps {
  abierto: boolean;
  persona: PersonaDetalleDto;
  onCerrar: () => void;
  onGuardado: (mensaje: string) => void;
}

function isoAInputDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export function EditarPersonaModal({
  abierto,
  persona,
  onCerrar,
  onGuardado
}: EditarPersonaModalProps) {
  const [nombre, setNombre] = useState(persona.nombre);
  const [apellido, setApellido] = useState(persona.apellido);
  const [telefono, setTelefono] = useState(persona.telefono ?? "");
  const [email, setEmail] = useState(persona.email ?? "");
  const [fechaNacimiento, setFechaNacimiento] = useState(
    isoAInputDate(persona.fechaNacimiento)
  );
  const [fechaVisita, setFechaVisita] = useState(
    isoAInputDate(persona.fechaVisita)
  );
  const [fechaBautismo, setFechaBautismo] = useState(
    isoAInputDate(persona.fechaBautismo)
  );
  const [iglesiaOrigen, setIglesiaOrigen] = useState(
    persona.iglesiaOrigen ?? ""
  );
  const [sexo, setSexo] = useState<SexoDto | "">(persona.sexo ?? "");
  const [estadoCivil, setEstadoCivil] = useState<EstadoCivilDto | "">(
    persona.estadoCivil ?? ""
  );
  const [barrioZona, setBarrioZona] = useState(persona.barrioZona ?? "");
  const [nota, setNota] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (abierto) {
      setNombre(persona.nombre);
      setApellido(persona.apellido);
      setTelefono(persona.telefono ?? "");
      setEmail(persona.email ?? "");
      setFechaNacimiento(isoAInputDate(persona.fechaNacimiento));
      setFechaVisita(isoAInputDate(persona.fechaVisita));
      setFechaBautismo(isoAInputDate(persona.fechaBautismo));
      setIglesiaOrigen(persona.iglesiaOrigen ?? "");
      setSexo(persona.sexo ?? "");
      setEstadoCivil(persona.estadoCivil ?? "");
      setBarrioZona(persona.barrioZona ?? "");
      setNota("");
      setError(null);
    }
  }, [abierto, persona]);

  async function manejarSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const payloadCrudo = {
      nombre: nombre.trim(),
      apellido: apellido.trim(),
      telefono: telefono.trim().length > 0 ? telefono.trim() : null,
      email: email.trim().length > 0 ? email.trim() : null,
      fechaNacimiento: fechaNacimiento
        ? new Date(`${fechaNacimiento}T12:00:00.000Z`)
        : null,
      fechaVisita: fechaVisita
        ? new Date(`${fechaVisita}T12:00:00.000Z`)
        : null,
      fechaBautismo: fechaBautismo
        ? new Date(`${fechaBautismo}T12:00:00.000Z`)
        : null,
      iglesiaOrigen:
        iglesiaOrigen.trim().length > 0 ? iglesiaOrigen.trim() : null,
      sexo: sexo || null,
      estadoCivil: estadoCivil || null,
      barrioZona: barrioZona.trim().length > 0 ? barrioZona.trim() : null,
      nota: nota.trim().length > 0 ? nota.trim() : undefined
    };

    const validacion = ActualizarPersonaSchema.safeParse(payloadCrudo);
    if (!validacion.success) {
      setError(
        validacion.error.issues[0]?.message ??
          "Revisá los datos ingresados antes de guardar."
      );
      return;
    }

    setGuardando(true);
    try {
      const res = await samiWebApi.actualizarPersona(
        persona.id,
        validacion.data
      );
      onGuardado(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar los datos en este momento."
      );
    } finally {
      setGuardando(false);
    }
  }

  return (
    <BottomSheet
      open={abierto}
      title="Editar datos personales"
      subtitle={`Actualizá los datos de ${persona.nombreCompleto}.`}
      onClose={onCerrar}
      closeOnBackdropClick={false}
    >
      {error ? (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
        >
          {error}
        </div>
      ) : null}

      <form onSubmit={(e) => void manejarSubmit(e)} className="space-y-4">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="edit-nombre"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Nombre *
            </label>
            <input
              id="edit-nombre"
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
            />
          </div>

          <div>
            <label
              htmlFor="edit-apellido"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Apellido *
            </label>
            <input
              id="edit-apellido"
              type="text"
              required
              value={apellido}
              onChange={(e) => setApellido(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="edit-telefono"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Teléfono (opcional)
            </label>
            <input
              id="edit-telefono"
              type="tel"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              placeholder="Ej. +54 9 351 555-1234 (vacío si no tiene)"
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
            />
          </div>

          <div>
            <label
              htmlFor="edit-email"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Correo electrónico
            </label>
            <input
              id="edit-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="persona@ejemplo.com"
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div>
            <label
              htmlFor="edit-fecha-nac"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Fecha de nacimiento
            </label>
            <input
              id="edit-fecha-nac"
              type="date"
              value={fechaNacimiento}
              onChange={(e) => setFechaNacimiento(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
            />
          </div>

          <div>
            <label
              htmlFor="edit-sexo"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Sexo
            </label>
            <select
              id="edit-sexo"
              value={sexo}
              onChange={(e) => setSexo(e.target.value as SexoDto | "")}
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
            >
              <option value="">Sin especificar</option>
              <option value="MASCULINO">Masculino</option>
              <option value="FEMENINO">Femenino</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="edit-estado-civil"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Estado Civil
            </label>
            <select
              id="edit-estado-civil"
              value={estadoCivil}
              onChange={(e) =>
                setEstadoCivil(e.target.value as EstadoCivilDto | "")
              }
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
            >
              <option value="">Sin especificar</option>
              <option value="SOLTERO">Soltero/a</option>
              <option value="CASADO">Casado/a</option>
              <option value="UNION_DE_HECHO">Unión de hecho</option>
              <option value="DIVORCIADO">Divorciado/a</option>
              <option value="VIUDO">Viudo/a</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="edit-fecha-visita"
                className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Primera visita (opcional)
              </label>
              {fechaVisita ? (
                <button
                  type="button"
                  onClick={() => setFechaVisita("")}
                  className="text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
                >
                  Dejar vacía
                </button>
              ) : null}
            </div>
            <input
              id="edit-fecha-visita"
              type="date"
              value={fechaVisita}
              onChange={(e) => setFechaVisita(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
            />
            <p className="mt-1 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
              Podés dejarla vacía para miembros antiguos sin fecha registrada.
            </p>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="edit-fecha-bautismo"
                className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Fecha de bautismo (opcional)
              </label>
              {fechaBautismo ? (
                <button
                  type="button"
                  onClick={() => setFechaBautismo("")}
                  className="text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
                >
                  Dejar vacía
                </button>
              ) : null}
            </div>
            <input
              id="edit-fecha-bautismo"
              type="date"
              value={fechaBautismo}
              onChange={(e) => setFechaBautismo(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="edit-barrio-zona"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Barrio / Zona (opcional)
            </label>
            <input
              id="edit-barrio-zona"
              type="text"
              value={barrioZona}
              onChange={(e) => setBarrioZona(e.target.value)}
              placeholder="Ej. Centro, Barrio Norte, Pilar"
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
            />
          </div>

          <div>
            <label
              htmlFor="edit-iglesia-origen"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Iglesia de bautismo / origen (opcional)
            </label>
            <input
              id="edit-iglesia-origen"
              type="text"
              value={iglesiaOrigen}
              onChange={(e) => setIglesiaOrigen(e.target.value)}
              placeholder="Ej. Iglesia Cristiana Evangélica Río de Vida"
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="edit-nota"
            className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            Nota breve de actualización (opcional)
          </label>
          <input
            id="edit-nota"
            type="text"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Ej. Actualizó teléfono y fecha de cumpleaños"
            className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
          />
        </div>

        <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCerrar}
            disabled={guardando}
            className="min-h-[48px] rounded-xl bg-[#F5F3EE] px-5 text-base font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando}
            className="min-h-[48px] rounded-xl bg-[#005A70] px-6 text-base font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
          >
            {guardando ? "Guardando cambios..." : "Guardar Cambios"}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
