import { DomainError } from "../../errors/domain-errors";
import { generarIdDominio } from "../../shared/id-generator";
import { ItemHorarioCronograma } from "../strategies/politica-solapamiento.strategy";
import { RangoHorario } from "../value-objects/rango-horario.vo";
import { Campamento } from "./campamento.entity";

const FECHA_ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface ActividadCronogramaCampamentoProps {
  id?: string;
  campamentoId: string;
  categoriaId?: string | null;
  titulo: string;
  descripcion?: string;
  lugar?: string;
  fecha: string;
  rangoHorario: RangoHorario;
  responsable?: string | null;
  legacySaacId?: number | null;
}

export class ActividadCronogramaCampamento {
  public readonly id: string;
  public readonly campamentoId: string;
  public readonly categoriaId: string | null;
  public readonly titulo: string;
  public readonly descripcion: string;
  public readonly lugar: string;
  public readonly fecha: string;
  public readonly rangoHorario: RangoHorario;
  public readonly responsable: string | null;
  public readonly legacySaacId: number | null;

  constructor(props: ActividadCronogramaCampamentoProps) {
    if (!props.campamentoId?.trim()) {
      throw new DomainError(
        "CAMPAMENTO_INVALIDO",
        "La actividad debe estar asociada a un campamento válido."
      );
    }
    const titulo = props.titulo?.trim();
    if (!titulo || titulo.length < 2) {
      throw new DomainError(
        "CAMPAMENTO_INVALIDO",
        "Ingresá un título para la actividad (al menos 2 caracteres)."
      );
    }
    const fecha = (props.fecha ?? "").trim();
    if (!FECHA_ISO_RE.test(fecha)) {
      throw new DomainError(
        "ACTIVIDAD_FUERA_DE_RANGO",
        "La fecha de la actividad debe tener formato YYYY-MM-DD."
      );
    }

    this.id = props.id?.trim() || generarIdDominio();
    this.campamentoId = props.campamentoId.trim();
    this.categoriaId = props.categoriaId?.trim() || null;
    this.titulo = titulo;
    this.descripcion = (props.descripcion ?? "").trim();
    this.lugar = (props.lugar ?? "").trim();
    this.fecha = fecha;
    this.rangoHorario = props.rangoHorario;
    this.responsable = props.responsable?.trim() || null;
    this.legacySaacId = props.legacySaacId ?? null;
  }

  public comoItemHorario(): ItemHorarioCronograma {
    return {
      id: this.id,
      titulo: this.titulo,
      fecha: this.fecha,
      rango: this.rangoHorario
    };
  }

  public validarParaCampamento(
    campamento: Campamento,
    actividadesExistentes: ReadonlyArray<ActividadCronogramaCampamento>
  ): void {
    campamento.asegurarModificable();

    if (!campamento.contieneFecha(this.fecha)) {
      throw new DomainError(
        "ACTIVIDAD_FUERA_DE_RANGO",
        `La fecha ${this.fecha} está fuera del rango del campamento (${campamento.fechaInicio} al ${campamento.fechaFin}).`,
        {
          fecha: this.fecha,
          fechaInicioCampamento: campamento.fechaInicio,
          fechaFinCampamento: campamento.fechaFin
        }
      );
    }

    const politica = campamento.obtenerPoliticaSolapamiento();
    politica.validar(
      this.comoItemHorario(),
      actividadesExistentes.map((a) => a.comoItemHorario())
    );
  }
}
