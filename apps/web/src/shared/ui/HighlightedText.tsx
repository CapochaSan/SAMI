"use client";

import { Fragment } from "react";

function normalizarConMapa(texto: string): {
  norm: string;
  indicesOriginales: number[];
} {
  let norm = "";
  const indicesOriginales: number[] = [];

  for (let i = 0; i < texto.length; i++) {
    const base = texto[i]!
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    for (let j = 0; j < base.length; j++) {
      norm += base[j];
      indicesOriginales.push(i);
    }
  }
  return { norm, indicesOriginales };
}

export function coincideTextoNormalizado(
  texto: string,
  consulta: string
): boolean {
  const q = consulta
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (!q) return false;
  const base = texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return base.includes(q);
}

export function HighlightedText({
  text,
  query
}: {
  text: string;
  query: string;
}) {
  const qNorm = query
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  if (!qNorm || !text) {
    return <>{text}</>;
  }

  const { norm, indicesOriginales } = normalizarConMapa(text);
  const rangos: Array<[number, number]> = [];
  let cursor = 0;

  while (cursor < norm.length) {
    const idx = norm.indexOf(qNorm, cursor);
    if (idx === -1) break;
    const origInicio = indicesOriginales[idx]!;
    const origFin = indicesOriginales[idx + qNorm.length - 1]! + 1;
    rangos.push([origInicio, origFin]);
    cursor = idx + qNorm.length;
  }

  if (rangos.length === 0) {
    return <>{text}</>;
  }

  const fragmentos: Array<{ texto: string; resaltado: boolean }> = [];
  let pos = 0;
  for (const [inicio, fin] of rangos) {
    if (inicio > pos) {
      fragmentos.push({ texto: text.slice(pos, inicio), resaltado: false });
    }
    fragmentos.push({ texto: text.slice(inicio, fin), resaltado: true });
    pos = fin;
  }
  if (pos < text.length) {
    fragmentos.push({ texto: text.slice(pos), resaltado: false });
  }

  return (
    <>
      {fragmentos.map((frag, idx) =>
        frag.resaltado ? (
          <mark
            key={idx}
            className="rounded bg-[#FEF3C7] px-0.5 font-semibold text-[#92400E] dark:bg-amber-500/30 dark:text-amber-200"
          >
            {frag.texto}
          </mark>
        ) : (
          <Fragment key={idx}>{frag.texto}</Fragment>
        )
      )}
    </>
  );
}
