#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Unificador one-shot local del Cancionero SAMI (Holyrics JSON + CANCIONES.pdf).

Compatible con Python 3.8+ (sin sintaxis PEP 604 ni str.removeprefix).
Usa PyMuPDF (fitz) con reconstrucción por coordenadas (x0, y0) para preservar
la alineación horizontal exacta de los acordes sobre cada sílaba.

Uso:
  python scripts/unificar_cancionero.py \
    --holyrics tmp-cancionero/2026-12-31_16-36-35.json \
    --pdf tmp-cancionero/CANCIONES.pdf \
    --out-json tmp-cancionero/cancionero-unificado-sami.json \
    --out-report tmp-cancionero/reporte-cruce.md
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass, field
from datetime import datetime, timezone
from difflib import SequenceMatcher
import json
from pathlib import Path
import re
import sys
from typing import Any, Dict, List, Optional, Set, Tuple
import unicodedata

import fitz  # PyMuPDF


# ============================================================================
# Constantes y expresiones regulares
# ============================================================================

SALMO_HEADER_RE = re.compile(
    r"(alaba,\s*alma\s*m[ií]a|alabe\s*todo\s*mi\s*ser|salmos?\s*103\s*[-–]?\s*1?1?)",
    re.IGNORECASE,
)

YOUTUBE_URL_RE = re.compile(
    r"https?://(?:www\.|m\.)?(?:youtube\.com/\S+|youtu\.be/\S+)",
    re.IGNORECASE,
)

COMPAS_RE = re.compile(r"\b(12/8|6/8|4/4|3/4|2/4)\b")
COMPAS_UNICODE_MAP = {"¾": "3/4", "¼": "1/4", "½": "1/2"}

BPM_PATTERNS = [
    re.compile(r"\bBPM\s*[:=\-]?\s*(\d{2,3})\b", re.IGNORECASE),
    re.compile(r"\b(\d{2,3})\s*BPM\b", re.IGNORECASE),
    re.compile(r"\bTIEMPO\s*[:=\-]?\s*(\d{2,3})\b", re.IGNORECASE),
    re.compile(r"(?:^|\s)T\s*[:=]\s*(\d{2,3})\b", re.IGNORECASE),
    re.compile(r"(?:^|\s)T\s*(\d{2,3})\b"),
]

# Acorde americano válido (admite bajos, tensiones, disminuidos, °/º, sus, add, maj, min, aug)
CHORD_CORE_RE = re.compile(
    r"^[A-G](?:#|b)?(?:maj|min|m|dim|aug|sus|add|M|º|°|ø|\+|-)?"
    r"(?:2|4|5|6|7|9|11|13|6/9|7M|M7|maj7|maj9|m7|m9|m11|add9|add2|sus2|sus4|dim7|b5|#5|#9|b9|b13)*"
    r"(?:/[A-G](?:#|b)?)?$"
)

# Nota tonal aislada válida como tonalidad base de una canción
KEY_TOKEN_RE = re.compile(r"^[A-G](?:#|b)?m?$")

CHORD_DECORATION_TOKENS = {
    "|", "│", "||", "/", "//", "%", "-", "–", "—", "·", "•", "^", "*", "→", "<-", "->",
    "(", ")", "[", "]", "{", "}", ":", ".", ",", ";", "x2", "x3", "x4", "x5", "x6", "x8",
    "2x", "3x", "4x", "bis", "BIS", "rep", "REP", "N.C.", "NC", "o", "O",
}

SECTION_LABEL_RE = re.compile(
    r"^\s*(intro(?:ducci[oó]n)?|verso(?:\s*(?:i{1,3}|iv|v|\d+))?|estrofa(?:\s*(?:i{1,3}|iv|v|\d+))?|"
    r"verse(?:\s*\d+)?|pre[- ]?coro(?:\s*\d+)?|pre[- ]?chorus(?:\s*\d+)?|coro(?:\s*(?:i{1,3}|iv|\d+))?|"
    r"chorus(?:\s*\d+)?|puente(?:\s*(?:i{1,3}|iv|\d+))?|bridge(?:\s*\d+)?|final|outro|"
    r"instrumental|interludio|inter|solo|tag|coda|estribillo|refr[aá]n|subida|vamp|espont[aá]neo|"
    r"verso/coro|coro/puente)\b",
    re.IGNORECASE,
)

# Líneas de referencia técnica (teclado/sonido/parches)
TECH_NOTE_RE = re.compile(
    r"\b(sonido\s*:?|prog(?:ram)?\s+[A-G]\s*\d*|comb(?:i)?\s+[A-G]\s*\d*|mod\b.*|bot[oó]n\s*\d|capo\s*\d+|cejilla\s*\d+|transport(?:ar|e)?\s*[+\-]?\d+)",
    re.IGNORECASE,
)

KNOWN_ARTISTS_NORMALIZED = [
    "marcos witt", "marco barrientos", "hillsong", "la ibi", "danilo montero",
    "un corazon", "j.a.r.", "jar", "jesus adrian romero", "majo y dan",
    "sovereign grace", "living", "twice", "elevation worship", "bethel",
    "marcela gandara", "jaime murrell", "miel san marcos", "christine d'clario",
    "christine dclario", "alex campos", "barak", "redimi2", "generacion 12",
    "ingrid rosario", "julissa", "rojo", "planetshakers", "kari jobe",
    "cody carnes", "church of the city", "rey de reyes", "vertical",
    "roberto orellana", "alvaro lopez", "resqband", "coalo zamorano",
    "evan craft", "lilly goodman", "nancy amancio", "danny berrios",
    "juan carlos alvarado", "marcos brunet", "lucas conslie", "toma tu lugar",
    "su presencia", "icm", "ibn", "la casa de dios", "casa de dios",
    "new wine", "vino nuevo", "montesanto", "oasis ministry", "gateway",
    "maverick city", "passion", "chris tomlin", "matt redman", "phil wickham",
    "paul baloche", "don moen", "michael w smith", "michael w. smith",
    "paul wilbur", "fernando ortega", "en espiritu y en verdad",
    "kike pavon", "sarai rivera", "belen lopez", "julio melgar",
    "israel houghton", "kari jobe", "upperroom", "jesus culture",
    "all sons & daughters", "casting crowns", "mercyme", "third day",
    "newsboys", "delirious", "tim hughes", "martin smith", "ben fielding",
    "brooke ligertwood", "ruben morgan", "reuben morgan", "cody carnes",
    "jonathan david", "melissa helser", "steffany gretzinger",
    "amanda cook", "brian johnson", "jenn johnson", "sean feucht",
    "joshua aaron", "miel san marcos", "edward rivera", "erick porta",
    "job gonzalez", "alberto motessi", "abel zavala", "abel zabala", "samuel hernandez",
    "esperanza de vida", "marcos wit", "twcis", "christ tomlin", "noches de su gracia", "noche de su gracia",
    "rene gonzalez", "gady", "fernel monroy", "marco vidal",
    "bajo el agua", "dios no esta muerto", "por amor", "gracia sublime",
    "santiago benavides", "conquistando fronteras", "fuego de dios",
    "ministerio internacional", "avivamiento", "ibsj", "palabra de vida",
    "iglesia de la ciudad", "semilla de mostaza", "mision vida", "emmanuel espinoza",
    "daniels", "jairo torres", "annette moreno", "rabito", "juan luis guerra",
    "yuri", "pablo olivares", "karen espinoza", "gabriela soto",
    "marcela gandara", "jesus adrian", "danny berrios", "alberto",
    "g.a.v", "emmanuel", "ivan molina", "hector sotelo", "omar rodriguez",
    "miguel cassina", "jose luis reyes", "roberto prado", "tony perez",
    "david quinlan", "nivea soares", "fernandinho", "diante do trono",
    "aline barros", "gabriela rocha", "kemuel", "morada", "isaias saad",
    "thalles roberto", "alex zurdo", "funky", "vico c", "twi", "warc",
    "lorenzo", "pablo", "p.m.", "c.c.i", "a.m.v", "kairo", "airo",
    "m.w.", "m. witt", "m witt", "d. montero", "m. barrientos",
    "j.a.r", "j a r", "c. tomlin", "h. united", "hillsong united",
    "hillsong worship", "elevation", "bethel music", "sovereign",
    "grace music", "getty", "keith getty", "stuart townend", "redención",
    "ciudad de refugio", "la red", "centro cristiano", "rio de vida",
]

# Stopwords españolas muy comunes para mejorar el fingerprinting de letra
SPANISH_STOPWORDS = {
    "que", "los", "las", "del", "con", "por", "para", "una", "uno", "unos",
    "unas", "como", "pero", "mas", "más", "sus", "les", "nos", "mis", "tus",
    "este", "esta", "estos", "estas", "ese", "esa", "esos", "esas", "todo",
    "toda", "todos", "todas", "hoy", "muy", "sin", "sobre", "entre", "hay",
    "son", "fue", "era", "soy", "eres", "somos", "esta", "estan", "tengo",
    "tienes", "tiene", "ser", "ver", "dar", "mis", "tus", "mio", "mia",
    "tuyo", "tuya", "suyo", "suya", "aqui", "alli", "alla", "donde",
    "cuando", "quien", "cual", "porque", "solo", "nada", "algo", "aun",
    "otra", "otro", "otros", "otras", "cada", "tan", "tanto", "sino",
}

HIMNO_HASH_RE = re.compile(r"(?:\bhimno\s*)?#\s*(\d{1,4})\b", re.IGNORECASE)
HIMNO_WORD_RE = re.compile(r"\bhimno\s+(\d{1,4})\b", re.IGNORECASE)
HOLYRICS_NUM_PREFIX_RE = re.compile(r"^(\d{1,4})\s+(.*)$")


# ============================================================================
# Estructuras de datos
# ============================================================================

@dataclass
class PaginaPdfExtraida:
    numero_pagina: int
    estado: str  # CON_TEXTO | SIN_CAPA_TEXTO_IMAGEN | VACIA
    lineas: List[str] = field(default_factory=list)
    chars_utiles: int = 0
    num_imagenes: int = 0


@dataclass
class FichaPdf:
    paginas: List[int]
    titulo_crudo: str
    titulo: str
    numero_himno: Optional[str]
    artista: Optional[str]
    tonalidad_base: Optional[str]
    bpm: Optional[int]
    compas: Optional[str]
    url_youtube: Optional[str]
    notas: Optional[str]
    letra_con_acordes: str
    letra_limpia: str
    es_variante_tono: bool = False
    titulo_base_variante: Optional[str] = None
    etiquetas: List[str] = field(default_factory=list)
    aliases: Set[str] = field(default_factory=set)
    tokens_letra: List[str] = field(default_factory=list)


@dataclass
class CancionHolyrics:
    origen_externo_id: str
    titulo_crudo: str
    titulo: str
    numero_himno: Optional[str]
    artista: Optional[str]
    autor: Optional[str]
    tonalidad_base: Optional[str]
    bpm: Optional[int]
    compas: Optional[str]
    notas: Optional[str]
    letra_limpia: str
    etiquetas: List[str] = field(default_factory=list)
    aliases: Set[str] = field(default_factory=set)
    tokens_letra: List[str] = field(default_factory=list)


# ============================================================================
# Utilidades de texto y detección de acordes
# ============================================================================

def sanitize_str(val: Any) -> Optional[str]:
    if val is None:
        return None
    s = str(val).replace("\u00A0", " ").strip()
    if not s:
        return None
    return s


def strip_accents(s: str) -> str:
    nfd = unicodedata.normalize("NFD", s)
    return "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")


def normalizar_texto(s: str) -> str:
    base = strip_accents(s.lower())
    base = re.sub(r"[^a-z0-9\s]", " ", base)
    base = re.sub(r"\s+", " ", base).strip()
    return base


def tokenizar_letra(s: str) -> List[str]:
    norm = normalizar_texto(s)
    tokens = []
    for tok in norm.split():
        if len(tok) >= 3 and tok not in SPANISH_STOPWORDS and not tok.isdigit():
            tokens.append(tok)
    return tokens


def generar_aliases_titulo(titulo: str, numero_himno: Optional[str] = None) -> Set[str]:
    """Divide títulos por '/', '-', '–', y paréntesis '(...)' para cruce Nivel 1."""
    aliases: Set[str] = set()
    if not titulo:
        return aliases

    limpio = titulo.replace("\u00A0", " ").strip()
    if numero_himno:
        limpio = re.sub(r"^\s*" + re.escape(numero_himno) + r"\s+", "", limpio)
        limpio = re.sub(r"\s*(?:himno\s*)?#\s*" + re.escape(numero_himno) + r"\b", "", limpio, flags=re.I)

    # Alias completo sin paréntesis
    sin_paren = re.sub(r"\([^)]*\)", " ", limpio)
    norm_full = normalizar_texto(limpio)
    norm_sin_paren = normalizar_texto(sin_paren)
    if len(norm_full) >= 3:
        aliases.add(norm_full)
    if len(norm_sin_paren) >= 3:
        aliases.add(norm_sin_paren)

    # Contenido dentro de paréntesis
    for m in re.finditer(r"\(([^)]+)\)", limpio):
        dentro = m.group(1)
        for parte in re.split(r"[/|–—]", dentro):
            p = normalizar_texto(parte)
            if len(p) >= 3:
                aliases.add(p)

    # Partes separadas por '/', '–', '—', ' - '
    for parte in re.split(r"[/|–—]|\s+-\s+", sin_paren):
        p = normalizar_texto(parte)
        if len(p) >= 3:
            aliases.add(p)

    # Quitar tono suelto al final de un alias (ej. "credo e" -> "credo")
    extras = set()
    for a in aliases:
        tokens = a.split()
        if len(tokens) >= 2 and re.match(r"^[a-g](?:#|b)?m?$", tokens[-1]) and len(tokens[-1]) <= 2:
            if tokens[-1] not in {"a", "e", "o", "y"} or len(tokens) >= 3:
                cand = " ".join(tokens[:-1]).strip()
                if len(cand) >= 4:
                    extras.add(cand)
    aliases.update(extras)
    return aliases


def limpiar_token_acorde(tok: str) -> str:
    return tok.strip("│|[](){},.;:*^~\"'´`→←–—-")


def es_token_acorde(raw: str) -> bool:
    t = raw.strip()
    if not t:
        return False
    if t in CHORD_DECORATION_TOKENS:
        return True
    if re.match(r"^x\d+$", t, re.IGNORECASE) or re.match(r"^\d+x$", t, re.IGNORECASE):
        return True
    if re.match(r"^[│|\-–—/%^*•·~()\[\]{}:.,;]+$", t):
        return True
    # Manejar patrones pegados como "C│F│Am" o "G/B—D"
    subpartes = re.split(r"[│|/]+", t)
    if len(subpartes) > 1 and "/" not in t:
        non_empty = [s for s in subpartes if s]
        if non_empty and all(es_token_acorde(s) for s in non_empty):
            return True
    limpio = limpiar_token_acorde(t)
    if not limpio:
        return True
    return bool(CHORD_CORE_RE.match(limpio))


def es_linea_acordes(linea: str) -> bool:
    """Devuelve True si la línea es mayormente cifrado americano/barras/símbolos musicales."""
    s = linea.replace("\u00A0", " ").strip()
    if not s:
        return False

    # Si empieza con etiqueta de sección (ej. "Intro: |C|F|"), evaluar el resto
    m_sec = SECTION_LABEL_RE.match(s)
    if m_sec:
        resto = s[m_sec.end():].lstrip(" :.-–—\t")
        if not resto:
            return False
        # Si el resto solo son acordes o indicadores de tiempo, es línea de acordes
        s = resto
        # Quitar compás o tiempo al final si están en la misma línea de Intro
        s = re.sub(r"\b(T\s*[:=]?\s*\d{2,3}|BPM\s*[:=]?\s*\d{2,3}|12/8|6/8|4/4|3/4|2/4|¾)\b", " ", s, flags=re.I)

    # Separar barras verticales pegadas a acordes para tokenizar bien
    s_tok = re.sub(r"([│|])", r" \1 ", s)
    tokens = [t for t in s_tok.split() if t]
    if not tokens:
        return False

    acordes_reales = 0
    validos = 0
    for tok in tokens:
        if tok in CHORD_DECORATION_TOKENS or re.match(r"^[│|\-–—/%^*•·~()\[\]{}:.,;]+$", tok):
            validos += 1
        elif re.match(r"^(?:x\d+|\d+x|bis|rep)$", tok, re.I):
            validos += 1
        else:
            limpio = limpiar_token_acorde(tok)
            if limpio and CHORD_CORE_RE.match(limpio):
                acordes_reales += 1
                validos += 1

    if acordes_reales == 0:
        return False

    # Descartar líneas en español cortas que solo contienen vocales tipo "A" o "E" como palabra
    if acordes_reales == 1 and len(tokens) == 1:
        # Un solo acorde en su propia línea (ej. "Am", "C", "G7", "Fmaj7")
        solo = limpiar_token_acorde(tokens[0])
        if solo in {"A", "E"} and len(s) == 1:
            return True  # en líneas solas casi siempre es el acorde La / Mi
        return True

    ratio = validos / float(len(tokens))
    # Si hay palabras comunes en minúscula además del acorde, ser estricto
    palabras_no_acorde = [
        t for t in tokens
        if not es_token_acorde(t)
    ]
    if len(palabras_no_acorde) == 0:
        return True
    if ratio >= 0.75 and len(palabras_no_acorde) <= 1:
        return True
    return False


def es_solo_etiqueta_seccion(linea: str) -> bool:
    s = linea.strip()
    if not s:
        return False
    m = SECTION_LABEL_RE.match(s)
    if not m:
        return False
    resto = s[m.end():].strip(" :.-–—/0123456789()[]xX")
    return len(resto) == 0


def es_linea_decorativa(linea: str) -> bool:
    s = linea.strip()
    if not s:
        return True
    return bool(re.match(r"^[\s\^v~•·\-–—_=|│*/\\\.]+$", s))


def normalizar_clave_tono(raw: str) -> Optional[str]:
    t = raw.strip()
    if not t:
        return None
    # Unificar mayúscula inicial + posible # o b + posible m
    m = re.match(r"^([A-Ga-g])(#|b)?(m)?$", t)
    if not m:
        return None
    nota = m.group(1).upper()
    alt = m.group(2) or ""
    men = "m" if m.group(3) else ""
    return nota + alt + men


def es_artista_probable(texto: str) -> bool:
    norm = normalizar_texto(texto)
    if not norm or len(norm) < 2:
        return False
    for known in KNOWN_ARTISTS_NORMALIZED:
        kn = normalizar_texto(known)
        if norm == kn or (len(kn) >= 5 and kn in norm):
            return True
    # Heurística de iniciales de artista tipo "J.A.R." o "M. Witt"
    if re.match(r"^[A-Z]\.(?:[A-Z]\.)+", texto.strip()):
        return True
    return False


# ============================================================================
# 1. Extracción fiel del PDF usando coordenadas (x0, y0)
# ============================================================================

def _reconstruir_linea_desde_spans(
    spans: List[Tuple[float, float, float, float, str, float]],
    left_margin: float,
    char_width: float,
) -> str:
    """
    Reconstruye una línea preservando espacios horizontales según x0.
    Si el texto de un span ya trae espacios internos, los conserva fielmente.
    """
    spans_ord = sorted(spans, key=lambda sp: sp[0])
    out_chars: List[str] = []
    cursor_col = 0

    for x0, _y0, x1, _y1, txt, _size in spans_ord:
        if not txt:
            continue
        clean_txt = txt.replace("\u00A0", " ")
        # Si es solo espacios en blanco, saltar (el próximo span marca su x0 real)
        if not clean_txt.strip():
            continue

        # Preservar espacios iniciales si el span arranca con espacios y es el primero
        lead_spaces = len(clean_txt) - len(clean_txt.lstrip(" "))
        stripped = clean_txt.strip(" ")

        # Calcular columna real del primer carácter visible
        eff_x0 = x0
        if lead_spaces > 0 and len(clean_txt) > 0:
            avg_span_cw = (x1 - x0) / float(max(1, len(clean_txt)))
            eff_x0 = x0 + lead_spaces * avg_span_cw

        target_col = int(round(max(0.0, eff_x0 - left_margin) / char_width))

        if not out_chars:
            if target_col > 0:
                out_chars.append(" " * min(target_col, 80))
                cursor_col = min(target_col, 80)
        else:
            gap = target_col - cursor_col
            if gap >= 1:
                out_chars.append(" " * min(gap, 40))
                cursor_col += min(gap, 40)
            elif gap < 0 and not out_chars[-1].endswith(" "):
                # Pequeño solapamiento: separar con 1 espacio salvo puntuación pegada
                if not re.match(r"^[.,;:!?)\]]", stripped):
                    out_chars.append(" ")
                    cursor_col += 1

        out_chars.append(stripped)
        cursor_col += len(stripped)

    return "".join(out_chars).rstrip()


def _estimar_char_width_pagina(
    all_spans: List[Tuple[float, float, float, float, str, float]]
) -> float:
    """Estima el ancho promedio de un carácter en la página para alinear acordes."""
    muestras_cw: List[float] = []
    for x0, _y0, x1, _y1, txt, size in all_spans:
        clean = txt.replace("\u00A0", " ")
        # Preferir spans de texto con múltiples caracteres (letras o acordes)
        if len(clean) >= 6 and (x1 - x0) > 10 and size >= 8:
            cw = (x1 - x0) / float(len(clean))
            if 2.0 <= cw <= 14.0:
                muestras_cw.append(cw)
    if muestras_cw:
        muestras_cw.sort()
        return muestras_cw[len(muestras_cw) // 2]
    # Fallback basado en tamaño típico de fuente del cancionero (~12–19pt)
    return 6.0


def extraer_paginas_pdf(pdf_path: Path) -> List[PaginaPdfExtraida]:
    doc = fitz.open(str(pdf_path))
    paginas: List[PaginaPdfExtraida] = []

    for idx in range(len(doc)):
        page = doc[idx]
        pnum = idx + 1
        data = page.get_text("dict")
        raw_spans: List[Tuple[float, float, float, float, str, float]] = []

        for block in data.get("blocks", []):
            if block.get("type") != 0:
                continue
            for line in block.get("lines", []):
                for sp in line.get("spans", []):
                    txt = sp.get("text", "")
                    if not txt or not txt.strip():
                        continue
                    # Descartar encabezado repetitivo del Salmo 103
                    if SALMO_HEADER_RE.search(txt):
                        continue
                    bbox = sp.get("bbox", [0, 0, 0, 0])
                    size = float(sp.get("size", 12.0))
                    raw_spans.append(
                        (float(bbox[0]), float(bbox[1]), float(bbox[2]), float(bbox[3]), txt, size)
                    )

        # Contar imágenes significativas (descartar el logo/banner pequeño repetido en todas las págs)
        imgs_info = page.get_images(full=True)
        imagenes_grandes = 0
        for img in imgs_info:
            xref = img[0]
            try:
                rects = page.get_image_rects(xref)
                for r in rects:
                    # El logo/header suele ser pequeño (< 150x150pt); una página escaneada ocupa gran parte
                    if r.width > 180 and r.height > 180:
                        imagenes_grandes += 1
            except Exception:
                pass

        if not raw_spans:
            estado = "SIN_CAPA_TEXTO_IMAGEN" if (imagenes_grandes > 0 or len(imgs_info) > 1) else "VACIA"
            paginas.append(
                PaginaPdfExtraida(
                    numero_pagina=pnum,
                    estado=estado,
                    lineas=[],
                    chars_utiles=0,
                    num_imagenes=len(imgs_info),
                )
            )
            continue

        # Agrupar spans por línea visual (tolerancia vertical proporcional)
        raw_spans.sort(key=lambda sp: (sp[1], sp[0]))
        filas: List[List[Tuple[float, float, float, float, str, float]]] = []
        for sp in raw_spans:
            y_center = (sp[1] + sp[3]) / 2.0
            if filas:
                prev_y = sum((p[1] + p[3]) / 2.0 for p in filas[-1]) / float(len(filas[-1]))
                tol = max(3.5, min(sp[5], filas[-1][0][5]) * 0.45)
                if abs(y_center - prev_y) <= tol:
                    filas[-1].append(sp)
                    continue
            filas.append([sp])

        # Calcular margen izquierdo de contenido y ancho de carácter
        # Usamos un margen razonable (percentil bajo de x0) sin dejar sangrías absurdas
        x0s_sorted = sorted(sp[0] for sp in raw_spans)
        left_margin = x0s_sorted[0]
        # Si hay una única línea muy a la izquierda (título o margen), igual usar el mínimo real
        char_width = _estimar_char_width_pagina(raw_spans)

        # Detectar líneas separando con línea en blanco si el salto vertical es grande
        lineas_texto: List[str] = []
        prev_y_bottom: Optional[float] = None
        for fila in filas:
            txt_linea = _reconstruir_linea_desde_spans(fila, left_margin, char_width)
            if not txt_linea.strip():
                continue
            # Unificar doble check de encabezado Salmo si quedó repartido
            if SALMO_HEADER_RE.search(txt_linea):
                continue

            y_top = min(sp[1] for sp in fila)
            y_bot = max(sp[3] for sp in fila)
            avg_h = max(8.0, sum(sp[3] - sp[1] for sp in fila) / float(len(fila)))
            if prev_y_bottom is not None and (y_top - prev_y_bottom) > avg_h * 0.75:
                if lineas_texto and lineas_texto[-1] != "":
                    lineas_texto.append("")
            lineas_texto.append(txt_linea)
            prev_y_bottom = y_bot

        # Eliminar líneas vacías al inicio/fin
        while lineas_texto and not lineas_texto[0].strip():
            lineas_texto.pop(0)
        while lineas_texto and not lineas_texto[-1].strip():
            lineas_texto.pop()

        chars_utiles = sum(len(l.strip()) for l in lineas_texto if l.strip())
        if chars_utiles < 30:
            estado = "SIN_CAPA_TEXTO_IMAGEN" if (imagenes_grandes > 0 or len(imgs_info) > 1) else "VACIA"
        else:
            estado = "CON_TEXTO"

        paginas.append(
            PaginaPdfExtraida(
                numero_pagina=pnum,
                estado=estado,
                lineas=lineas_texto,
                chars_utiles=chars_utiles,
                num_imagenes=len(imgs_info),
            )
        )

    doc.close()
    return paginas


# ============================================================================
# 2. Parseo estructurado de fichas del PDF (multi-página + metadatos + acordes)
# ============================================================================

def _extraer_bpm_y_compas(texto: str) -> Tuple[Optional[int], Optional[str]]:
    norm = texto
    for k, v in COMPAS_UNICODE_MAP.items():
        norm = norm.replace(k, v)

    bpm: Optional[int] = None
    for pat in BPM_PATTERNS:
        m = pat.search(norm)
        if m:
            cand = int(m.group(1))
            if 40 <= cand <= 240:
                bpm = cand
                break

    compas: Optional[str] = None
    mc = COMPAS_RE.search(norm)
    if mc:
        compas = mc.group(1)

    return bpm, compas


def _normalizar_nombre_artista(raw: str) -> str:
    s = re.sub(r"\([^)]*\)", " ", raw).strip()
    s = re.sub(r"\s+", " ", s).strip(" -–—")
    low = normalizar_texto(s)
    if low == "marcos wit":
        return "Marcos Witt"
    if low == "twcis":
        return "Twice"
    if low == "christ tomlin":
        return "Chris Tomlin"
    return s


def _parsear_cabecera_pdf(linea_cabecera: str) -> Dict[str, Any]:
    raw = linea_cabecera.replace("\u00A0", " ").strip()
    numero_himno: Optional[str] = None
    tonalidad: Optional[str] = None
    artista: Optional[str] = None
    bpm_cab: Optional[int] = None
    compas_cab: Optional[str] = None
    nota_cab: Optional[str] = None

    # 0. Extraer BPM y compás de la cabecera antes de parsear tono y artista
    for pat in BPM_PATTERNS:
        m = pat.search(raw)
        if m:
            cand = int(m.group(1))
            if 40 <= cand <= 240:
                bpm_cab = cand
                raw = (raw[:m.start()] + " " + raw[m.end():]).strip()
                break
    raw_c = raw
    for k, v in COMPAS_UNICODE_MAP.items():
        raw_c = raw_c.replace(k, v)
    mc = COMPAS_RE.search(raw_c)
    if mc:
        compas_cab = mc.group(1)

    # Extraer anotación de transposición tipo "(D) -5" antes del tono final
    m_trans = re.search(r"\(([A-G](?:#|b)?m?)\)\s*([+\-]\d{1,2})\s+", raw)
    if m_trans:
        nota_cab = f"Capo/Transposición: {m_trans.group(1)} ({m_trans.group(2)})"
        raw = (raw[:m_trans.start()] + " " + raw[m_trans.end():]).strip()

    # 1. Extraer número de himno (#236, # 342, Himno 150, Himno # 470)
    mh = HIMNO_HASH_RE.search(raw)
    if mh:
        numero_himno = mh.group(1)
        raw = (raw[:mh.start()] + " " + raw[mh.end():]).strip()
    else:
        mw = HIMNO_WORD_RE.search(raw)
        if mw:
            numero_himno = mw.group(1)
            raw = (raw[:mw.start()] + " " + raw[mw.end():]).strip()

    # 2. Extraer tonalidad al final de la cabecera (ej. "E", "Bb", "F#m", "E o A")
    raw_limpio = raw.strip(" -–—")
    # Caso especial: "E o A" al final
    m_dos_tonos = re.search(r"\s+([A-G](?:#|b)?m?)\s+o\s+([A-G](?:#|b)?m?)\s*$", raw_limpio)
    if m_dos_tonos:
        tonalidad = normalizar_clave_tono(m_dos_tonos.group(1))
        raw_limpio = raw_limpio[:m_dos_tonos.start()].strip(" -–—")
    else:
        m_tono = re.search(r"(?:^|\s|[-–—])([A-G](?:#|b)?m?)\s*$", raw_limpio)
        if m_tono:
            posible = m_tono.group(1)
            antes = raw_limpio[:m_tono.start()].strip()
            if len(antes) >= 3 and (posible in {"A", "E"} or KEY_TOKEN_RE.match(posible)):
                tonalidad = normalizar_clave_tono(posible)
                raw_limpio = antes.strip(" -–—")

    # 3. Separar por guión / en-dash para detectar artista al final (o en el último segmento)
    partes = [p.strip() for p in re.split(r"\s*[–—]\s*|\s+-\s+", raw_limpio) if p.strip()]
    titulo = raw_limpio
    if len(partes) >= 2:
        ultima = partes[-1]
        # También quitar posible tono residual antes del último segmento (ej. "Esperanza de vida C#m")
        ultima_sin_tono = re.sub(r"\s+([A-G](?:#|b)?m?)$", "", ultima).strip()
        if es_artista_probable(ultima):
            artista = _normalizar_nombre_artista(ultima)
            titulo = " – ".join(partes[:-1]).strip()
        elif ultima_sin_tono and es_artista_probable(ultima_sin_tono):
            if not tonalidad:
                m_res = re.search(r"\s+([A-G](?:#|b)?m?)$", ultima)
                if m_res:
                    tonalidad = normalizar_clave_tono(m_res.group(1))
            artista = _normalizar_nombre_artista(ultima_sin_tono)
            titulo = " – ".join(partes[:-1]).strip()
        elif len(partes) >= 3 and es_artista_probable(partes[-2]):
            artista = _normalizar_nombre_artista(partes[-2])
            titulo = " – ".join(partes[:-2] + [partes[-1]]).strip()

    # Limpiar espacios múltiples y posible tono residual al final del título
    titulo = re.sub(r"\s+", " ", titulo).strip(" -–—")
    return {
        "titulo": titulo or linea_cabecera.strip(),
        "numero_himno": numero_himno,
        "artista": artista,
        "tonalidad": tonalidad,
        "bpm": bpm_cab,
        "compas": compas_cab,
        "nota": nota_cab,
    }


def _es_continuacion_multipagina(pagina: PaginaPdfExtraida) -> bool:
    """Detecta si la página continúa la canción anterior (empieza con Coro/Verso/Puente/Intro o acordes)."""
    primera = next((l.strip() for l in pagina.lineas if l.strip()), "")
    if not primera:
        return False
    if SECTION_LABEL_RE.match(primera):
        # Asegurarse de que no sea el título real de una canción que casualmente empieza por "Intro"
        m = SECTION_LABEL_RE.match(primera)
        resto = primera[m.end():].strip(" :.-–—") if m else ""
        if not resto or es_linea_acordes(resto) or resto.lower() in {"i", "ii", "iii", "iv", "1", "2", "3", "4"}:
            return True
    if es_linea_acordes(primera):
        return True
    return False


def _extraer_letra_limpia_de_lineas_acordes(lineas: List[str]) -> str:
    """Genera letra limpia quitando líneas de acordes, etiquetas de sección y notas técnicas."""
    resultado: List[str] = []
    for l in lineas:
        s = l.strip()
        if not s:
            if resultado and resultado[-1] != "":
                resultado.append("")
            continue
        if es_linea_decorativa(s):
            continue
        if es_solo_etiqueta_seccion(s):
            if resultado and resultado[-1] != "":
                resultado.append("")
            continue
        if es_linea_acordes(s):
            continue
        # Quitar prefijo de sección si la misma línea trae letra (ej. "Verso 1: Quiero cantar")
        m_sec = SECTION_LABEL_RE.match(s)
        if m_sec and s[m_sec.end():].startswith(":"):
            resto = s[m_sec.end() + 1:].strip()
            if not resto or es_linea_acordes(resto):
                continue
            s = resto
        # Quitar indicaciones tipo "T: 130", "BPM: 84"
        if re.match(r"^(?:TONO|BPM|TIEMPO|T\s*[:=]|SONIDO)\b", s, re.I):
            continue
        resultado.append(re.sub(r"\s+", " ", s))

    while resultado and not resultado[0].strip():
        resultado.pop(0)
    while resultado and not resultado[-1].strip():
        resultado.pop()
    # Compactar dobles líneas vacías
    compacto: List[str] = []
    for r in resultado:
        if r == "" and (not compacto or compacto[-1] == ""):
            continue
        compacto.append(r)
    return "\n".join(compacto)


def _construir_ficha_desde_paginas(paginas_grupo: List[PaginaPdfExtraida]) -> FichaPdf:
    nums = [p.numero_pagina for p in paginas_grupo]
    todas_lineas: List[str] = []
    for idx, pag in enumerate(paginas_grupo):
        if idx > 0 and todas_lineas and todas_lineas[-1] != "":
            todas_lineas.append("")
        todas_lineas.extend(pag.lineas)

    # Localizar la primera línea útil como cabecera
    titulo_idx = 0
    for i, l in enumerate(todas_lineas):
        if l.strip():
            titulo_idx = i
            break
    linea_cabecera = todas_lineas[titulo_idx]
    cab = _parsear_cabecera_pdf(linea_cabecera)
    cuerpo_bruto = todas_lineas[titulo_idx + 1:]

    # Extraer URLs de YouTube, notas técnicas, TONO:, BPM y compás
    url_youtube: Optional[str] = None
    notas_list: List[str] = []
    if cab.get("nota"):
        notas_list.append(str(cab["nota"]))
    tonalidad = cab["tonalidad"]
    bpm: Optional[int] = cab.get("bpm")
    compas: Optional[str] = cab.get("compas")
    cuerpo_limpio: List[str] = []

    for l in cuerpo_bruto:
        s = l
        # 1. URL YouTube
        m_yt = YOUTUBE_URL_RE.search(s)
        if m_yt:
            if not url_youtube:
                url_youtube = m_yt.group(0).rstrip(").,;")
            s = YOUTUBE_URL_RE.sub("", s).rstrip()
            if not s.strip():
                continue

        # 2. Línea explícita TONO: X
        m_tono_linea = re.match(r"^\s*TONO\s*[:=\-]?\s*([A-G](?:#|b)?m?)\b", s, re.I)
        if m_tono_linea and not tonalidad:
            tonalidad = normalizar_clave_tono(m_tono_linea.group(1))
            resto_tono = s[m_tono_linea.end():].strip()
            if not resto_tono:
                continue

        # 3. BPM y compás en cualquier línea (no borrar Intro si comparte línea)
        b_cand, c_cand = _extraer_bpm_y_compas(s)
        if b_cand and not bpm:
            bpm = b_cand
        if c_cand and not compas:
            compas = c_cand

        # Si la línea era únicamente BPM / Tiempo / Compás, retirarla del cuerpo
        if re.match(r"^\s*(?:BPM|TIEMPO|T\s*[:=])\s*[:=\-]?\s*\d{2,3}\s*$", s, re.I):
            continue

        # 4. Notas técnicas (Sonido, Prog A 41, Comb D29, etc.)
        if TECH_NOTE_RE.search(s):
            # Si comparte línea con acordes (ej. "Prog A 42    A G#m A B"), conservar acorde en cuerpo y nota en notas
            m_note = re.search(r"(?:Sonido\s*:?.*?(?=\s{4,}[A-G]|$)|Prog(?:ram)?\s+[A-G]\s*\d+[^\n]*?|Comb(?:i)?\s+[A-G]\s*\d+[^\n]*)", s, re.I)
            nota_txt = s.strip()
            if nota_txt and nota_txt.lower() not in {"sonido", "sonido:"}:
                # Limpiar exceso de espacios en nota
                notas_list.append(re.sub(r"\s+", " ", nota_txt))
            # Si además de "Prog A 42" hay acordes separados por espacios largos, conservar la parte de acordes
            sin_prog = re.sub(r"\b(?:Sonido\s*:?|Prog(?:ram)?\s+[A-G]\s*\d*|Comb(?:i)?\s+[A-G]\s*\d*)\b", "", s, flags=re.I)
            if es_linea_acordes(sin_prog) and len(sin_prog.strip()) >= 2:
                cuerpo_limpio.append(sin_prog.rstrip())
            continue

        # 5. Descartar marcas decorativas aisladas de solo carets "^   ^"
        if re.match(r"^\s*[\^v]+\s*$", s):
            continue

        cuerpo_limpio.append(s.rstrip())

    # Quitar líneas vacías de borde en cuerpo_limpio
    while cuerpo_limpio and not cuerpo_limpio[0].strip():
        cuerpo_limpio.pop(0)
    while cuerpo_limpio and not cuerpo_limpio[-1].strip():
        cuerpo_limpio.pop()

    # Normalizar sangría horizontal si todas las líneas tienen espacios de más a la izquierda
    non_empty = [l for l in cuerpo_limpio if l.strip()]
    if non_empty:
        min_indent = min(len(l) - len(l.lstrip(" ")) for l in non_empty)
        if min_indent > 0:
            cuerpo_limpio = [
                (l[min_indent:] if len(l) >= min_indent else "") if l.strip() else ""
                for l in cuerpo_limpio
            ]

    letra_con_acordes = "\n".join(cuerpo_limpio)
    letra_limpia = _extraer_letra_limpia_de_lineas_acordes(cuerpo_limpio)
    titulo = cab["titulo"] or f"Canción página {nums[0]}"
    num_himno = cab["numero_himno"]
    etiquetas: List[str] = []
    if num_himno:
        etiquetas.append("Himno")

    return FichaPdf(
        paginas=nums,
        titulo_crudo=linea_cabecera.strip(),
        titulo=titulo,
        numero_himno=num_himno,
        artista=cab["artista"],
        tonalidad_base=tonalidad,
        bpm=bpm,
        compas=compas,
        url_youtube=url_youtube,
        notas=" | ".join(notas_list) if notas_list else None,
        letra_con_acordes=letra_con_acordes,
        letra_limpia=letra_limpia,
        etiquetas=etiquetas,
        aliases=generar_aliases_titulo(titulo, num_himno),
        tokens_letra=tokenizar_letra(letra_limpia),
    )


def parsear_fichas_pdf(
    paginas: List[PaginaPdfExtraida],
) -> Tuple[List[FichaPdf], List[Dict[str, Any]], List[int], List[int]]:
    paginas_sin_texto: List[int] = []
    paginas_vacias: List[int] = []
    grupos_paginas: List[List[PaginaPdfExtraida]] = []

    for p in paginas:
        if p.estado == "SIN_CAPA_TEXTO_IMAGEN":
            paginas_sin_texto.append(p.numero_pagina)
            continue
        if p.estado == "VACIA":
            paginas_vacias.append(p.numero_pagina)
            continue

        if grupos_paginas and _es_continuacion_multipagina(p):
            # Solo anexar si es consecutiva o saltó una página vacía/imagen inmediata
            ultima_pag = grupos_paginas[-1][-1].numero_pagina
            if p.numero_pagina - ultima_pag <= 2:
                grupos_paginas[-1].append(p)
                continue

        grupos_paginas.append([p])

    fichas = [_construir_ficha_desde_paginas(gr) for gr in grupos_paginas]

    # Detectar variantes de la misma canción en distinto tono dentro del PDF
    vistos: Dict[str, FichaPdf] = {}
    duplicados_tono: List[Dict[str, Any]] = []

    for ficha in fichas:
        clave = normalizar_texto(re.sub(r"\s+", " ", ficha.titulo))
        if not clave:
            continue
        # Para himnos, incluir número para no confundir homónimos
        clave_himno = f"{clave}::{ficha.numero_himno or ''}"
        if clave_himno in vistos:
            principal = vistos[clave_himno]
            if principal.tonalidad_base != ficha.tonalidad_base:
                ficha.es_variante_tono = True
                ficha.titulo_base_variante = principal.titulo
                sufijo = ficha.tonalidad_base or f"pág. {ficha.paginas[0]}"
                ficha.titulo = f"{ficha.titulo} (Versión en {sufijo})"
                ficha.aliases = generar_aliases_titulo(ficha.titulo, ficha.numero_himno)
                duplicados_tono.append({
                    "tituloBase": principal.titulo,
                    "principalPaginas": principal.paginas,
                    "principalTono": principal.tonalidad_base or "No indicado",
                    "varianteTitulo": ficha.titulo,
                    "variantePaginas": ficha.paginas,
                    "varianteTono": ficha.tonalidad_base or "No indicado",
                })
        else:
            vistos[clave_himno] = ficha

    return fichas, duplicados_tono, paginas_sin_texto, paginas_vacias


# ============================================================================
# 3. Parseo y sanitización del JSON de Holyrics
# ============================================================================

def parsear_holyrics_json(json_path: Path) -> List[CancionHolyrics]:
    with open(str(json_path), "r", encoding="utf-8") as f:
        data = json.load(f)

    if not isinstance(data, list):
        raise ValueError("El archivo JSON de Holyrics no contiene una lista raíz de canciones.")

    canciones: List[CancionHolyrics] = []
    for item in data:
        if not isinstance(item, dict):
            continue
        raw_id = item.get("id")
        if raw_id is None:
            continue
        origen_id = str(raw_id)

        raw_title = sanitize_str(item.get("title")) or f"Sin título ({origen_id})"
        numero_himno: Optional[str] = None
        titulo_limpio = raw_title
        etiquetas: List[str] = []

        m_num = HOLYRICS_NUM_PREFIX_RE.match(raw_title)
        if m_num:
            numero_himno = m_num.group(1)
            titulo_limpio = m_num.group(2).strip() or raw_title
            etiquetas.append("Himno")

        # Letra limpia desde lyrics.full_text o fallback paragraphs[]
        lyrics = item.get("lyrics") or {}
        raw_text = sanitize_str(lyrics.get("full_text")) if isinstance(lyrics, dict) else None
        if not raw_text and isinstance(lyrics, dict):
            paras = lyrics.get("paragraphs") or []
            partes = [
                sanitize_str(p.get("text")) or ""
                for p in paras
                if isinstance(p, dict) and sanitize_str(p.get("text"))
            ]
            raw_text = "\n\n".join(partes) if partes else ""
        raw_text = raw_text or ""

        lineas_norm = [
            l.replace("\u00A0", " ").rstrip()
            for l in raw_text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
        ]
        letra_limpia = "\n".join(lineas_norm).strip()

        raw_bpm = item.get("bpm")
        bpm: Optional[int] = None
        try:
            if raw_bpm is not None and float(raw_bpm) > 0:
                bpm = int(round(float(raw_bpm)))
        except (TypeError, ValueError):
            bpm = None

        raw_key = sanitize_str(item.get("key"))
        tonalidad = normalizar_clave_tono(raw_key) if raw_key else None

        aliases = generar_aliases_titulo(raw_title, numero_himno)
        aliases.update(generar_aliases_titulo(titulo_limpio, numero_himno))

        canciones.append(
            CancionHolyrics(
                origen_externo_id=origen_id,
                titulo_crudo=raw_title,
                titulo=titulo_limpio,
                numero_himno=numero_himno,
                artista=sanitize_str(item.get("artist")),
                autor=sanitize_str(item.get("author")),
                tonalidad_base=tonalidad,
                bpm=bpm,
                compas=sanitize_str(item.get("time_sig")),
                notas=sanitize_str(item.get("note")),
                letra_limpia=letra_limpia,
                etiquetas=etiquetas,
                aliases=aliases,
                tokens_letra=tokenizar_letra(letra_limpia),
            )
        )

    return canciones


# ============================================================================
# 4. Motor de cruce en 3 niveles (Holyrics <-> PDF)
# ============================================================================

def _jaccard(a: Set[str], b: Set[str]) -> float:
    if not a or not b:
        return 0.0
    inter = len(a & b)
    union = len(a | b)
    return inter / float(union) if union else 0.0


def _containment(small: Set[str], large: Set[str]) -> float:
    if not small or not large:
        return 0.0
    return len(small & large) / float(min(len(small), len(large)))


def _score_letra(toks_h: List[str], toks_p: List[str]) -> Tuple[float, float, float]:
    """Devuelve (score_combinado, jaccard_global, seq_primeros_60)."""
    if not toks_h or not toks_p:
        return 0.0, 0.0, 0.0
    set_h = set(toks_h)
    set_p = set(toks_p)
    jac = _jaccard(set_h, set_p)
    cont = _containment(set_h, set_p)
    seq_head = SequenceMatcher(None, toks_h[:60], toks_p[:60]).ratio()
    seq_short = SequenceMatcher(None, toks_h[:35], toks_p[:35]).ratio()
    combinado = max(jac * 0.65 + seq_head * 0.35, cont * 0.55 + jac * 0.25 + seq_short * 0.20)
    return combinado, jac, seq_head


def _evaluar_par(
    h: CancionHolyrics, p: FichaPdf
) -> Optional[Tuple[int, float, str]]:
    """
    Evalúa si (Holyrics, PDF) son la misma canción.
    Retorna (nivel, score, motivo) o None si no alcanza el umbral.
    """
    # Nivel 1 — Alias exacto o similitud de título muy alta (>= 0.90)
    if h.aliases & p.aliases:
        # Evitar colisiones por alias genérico muy corto (ej. "santo", "dios")
        inter_max = max(len(a) for a in (h.aliases & p.aliases))
        if inter_max >= 5:
            score_l, jac_l, _ = _score_letra(h.tokens_letra, p.tokens_letra)
            # Si ambos tienen letra suficiente, descartar homónimos completamente distintos
            if len(h.tokens_letra) >= 12 and len(p.tokens_letra) >= 12 and jac_l < 0.06:
                pass
            else:
                return (1, 1.0 + score_l * 0.05, f"Alias exacto ({inter_max} chars, letra={jac_l:.2f})")

    # Similitud difusa alta de título
    best_title_sim = 0.0
    for ah in h.aliases:
        if len(ah) < 5:
            continue
        for ap in p.aliases:
            if len(ap) < 5:
                continue
            sim = SequenceMatcher(None, ah, ap).ratio()
            if sim > best_title_sim:
                best_title_sim = sim

    if best_title_sim >= 0.89:
        score_l, jac_l, _ = _score_letra(h.tokens_letra, p.tokens_letra)
        if len(h.tokens_letra) >= 12 and len(p.tokens_letra) >= 12 and jac_l < 0.10:
            pass
        else:
            return (1, 0.92 + best_title_sim * 0.05, f"Título similar ({best_title_sim:.2f}, letra={jac_l:.2f})")

    # Nivel 2 — Número de himno + validación textual
    if h.numero_himno and p.numero_himno and h.numero_himno == p.numero_himno:
        score_l, jac_l, _ = _score_letra(h.tokens_letra, p.tokens_letra)
        if best_title_sim >= 0.45 or jac_l >= 0.15 or score_l >= 0.25:
            return (
                2,
                0.85 + max(best_title_sim, jac_l) * 0.1,
                f"Himno #{h.numero_himno} (titulo={best_title_sim:.2f}, letra={jac_l:.2f})",
            )

    # Nivel 3 — Fingerprinting de letra (resuelve títulos totalmente distintos)
    if len(h.tokens_letra) >= 10 and len(p.tokens_letra) >= 10:
        combinado, jac, seq_head = _score_letra(h.tokens_letra, p.tokens_letra)
        cont = _containment(set(h.tokens_letra), set(p.tokens_letra))
        # Umbral calibrado para evitar falsos positivos entre cantos de adoración genéricos
        if (
            (jac >= 0.34 and seq_head >= 0.22)
            or (cont >= 0.55 and jac >= 0.25)
            or (seq_head >= 0.45 and jac >= 0.22)
            or (combinado >= 0.52 and jac >= 0.24)
        ):
            score_n3 = min(0.84, 0.40 + combinado * 0.45)
            return (
                3,
                score_n3,
                f"Letra (jac={jac:.2f}, cont={cont:.2f}, seq={seq_head:.2f})",
            )

    return None


def _combinar_etiquetas(a: List[str], b: List[str]) -> List[str]:
    vistas: List[str] = []
    for tag in list(a) + list(b):
        if tag and tag not in vistas:
            vistas.append(tag)
    return vistas


def _construir_registro_fusionado(h: CancionHolyrics, p: FichaPdf) -> Dict[str, Any]:
    return {
        "origenExternoId": h.origen_externo_id,
        "titulo": h.titulo,
        "artista": p.artista or h.artista or None,
        "autor": h.autor or None,
        "tonalidadBase": p.tonalidad_base or h.tonalidad_base or None,
        "bpm": p.bpm or h.bpm or None,
        "compas": p.compas or h.compas or None,
        "letraLimpia": h.letra_limpia if h.letra_limpia else p.letra_limpia,
        "letraConAcordes": p.letra_con_acordes if p.letra_con_acordes else None,
        "formatoAcordes": "LINEAS" if p.letra_con_acordes else None,
        "urlYoutube": p.url_youtube or None,
        "urlSpotify": None,
        "notas": p.notas or h.notas or None,
        "etiquetas": _combinar_etiquetas(h.etiquetas, p.etiquetas),
    }


def _construir_registro_solo_holyrics(h: CancionHolyrics) -> Dict[str, Any]:
    return {
        "origenExternoId": h.origen_externo_id,
        "titulo": h.titulo,
        "artista": h.artista or None,
        "autor": h.autor or None,
        "tonalidadBase": h.tonalidad_base or None,
        "bpm": h.bpm or None,
        "compas": h.compas or None,
        "letraLimpia": h.letra_limpia,
        "letraConAcordes": None,
        "formatoAcordes": None,
        "urlYoutube": None,
        "urlSpotify": None,
        "notas": h.notas or None,
        "etiquetas": list(h.etiquetas),
    }


def _construir_registro_solo_pdf(p: FichaPdf) -> Dict[str, Any]:
    return {
        "origenExternoId": None,
        "titulo": p.titulo,
        "artista": p.artista or None,
        "autor": None,
        "tonalidadBase": p.tonalidad_base or None,
        "bpm": p.bpm or None,
        "compas": p.compas or None,
        "letraLimpia": p.letra_limpia,
        "letraConAcordes": p.letra_con_acordes if p.letra_con_acordes else None,
        "formatoAcordes": "LINEAS" if p.letra_con_acordes else None,
        "urlYoutube": p.url_youtube or None,
        "urlSpotify": None,
        "notas": p.notas or None,
        "etiquetas": list(p.etiquetas),
    }


def cruzar_canciones(
    holyrics: List[CancionHolyrics],
    fichas_pdf: List[FichaPdf],
) -> Dict[str, Any]:
    # Evaluar pares candidatos (las variantes de tono del PDF quedan aparte para no robar el match principal)
    candidatos: List[Tuple[int, float, int, int, str]] = []
    for hi, h in enumerate(holyrics):
        for pi, p in enumerate(fichas_pdf):
            if p.es_variante_tono:
                continue
            eval_res = _evaluar_par(h, p)
            if eval_res is not None:
                nivel, score, motivo = eval_res
                candidatos.append((nivel, score, hi, pi, motivo))

    # Asignación 1-a-1 voraz priorizando nivel (1 -> 2 -> 3) y mayor score
    candidatos.sort(key=lambda x: (x[0], -x[1]))
    matched_h: Set[int] = set()
    matched_p: Set[int] = set()
    matches: List[Dict[str, Any]] = []
    canciones_out: List[Dict[str, Any]] = []

    por_nivel = {1: 0, 2: 0, 3: 0}
    for nivel, score, hi, pi, motivo in candidatos:
        if hi in matched_h or pi in matched_p:
            continue
        matched_h.add(hi)
        matched_p.add(pi)
        por_nivel[nivel] += 1
        h = holyrics[hi]
        p = fichas_pdf[pi]
        reg = _construir_registro_fusionado(h, p)
        canciones_out.append(reg)
        matches.append({
            "nivel": nivel,
            "score": round(score, 3),
            "motivo": motivo,
            "holyricsId": h.origen_externo_id,
            "holyricsTitulo": h.titulo_crudo,
            "pdfTitulo": p.titulo_crudo,
            "pdfPaginas": p.paginas,
            "tonalidad": reg["tonalidadBase"],
            "artista": reg["artista"],
            "registro": reg,
        })

    solo_holyrics_count = 0
    for hi, h in enumerate(holyrics):
        if hi not in matched_h:
            canciones_out.append(_construir_registro_solo_holyrics(h))
            solo_holyrics_count += 1

    solo_pdf_count = 0
    for pi, p in enumerate(fichas_pdf):
        if pi not in matched_p:
            canciones_out.append(_construir_registro_solo_pdf(p))
            solo_pdf_count += 1

    # Orden alfabético limpio por título
    canciones_out.sort(key=lambda c: normalizar_texto(c["titulo"]))

    return {
        "schemaVersion": "sami-cancionero-v1",
        "generadoEn": datetime.now(timezone.utc).isoformat(),
        "resumen": {
            "total": len(canciones_out),
            "fusionadas": len(matches),
            "soloHolyrics": solo_holyrics_count,
            "soloPdf": solo_pdf_count,
        },
        "canciones": canciones_out,
        "_meta": {
            "totalHolyrics": len(holyrics),
            "totalFichasPdf": len(fichas_pdf),
            "fusionadasPorNivel": por_nivel,
            "matches": matches,
        },
    }


# ============================================================================
# 5. Exportación de JSON limpio + Reporte Markdown legible
# ============================================================================

def _elegir_muestra_canciones(matches: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Elige 3 canciones fusionadas representativas con acordes claros para inspección visual."""
    preferidas = []
    vistas: Set[str] = set()
    # Priorizar una con artista+tono+BPM, una de nivel 3 y un himno
    criterios = [
        lambda m: bool(m["registro"]["bpm"]) and bool(m["registro"]["tonalidadBase"]) and bool(m["registro"]["letraConAcordes"]),
        lambda m: m["nivel"] == 3 and bool(m["registro"]["letraConAcordes"]),
        lambda m: "Himno" in m["registro"]["etiquetas"] and bool(m["registro"]["letraConAcordes"]),
    ]
    for crit in criterios:
        for m in matches:
            if m["holyricsId"] in vistas:
                continue
            if crit(m) and len(m["registro"]["letraConAcordes"] or "") >= 180:
                preferidas.append(m)
                vistas.add(m["holyricsId"])
                break
    for m in matches:
        if len(preferidas) >= 3:
            break
        if m["holyricsId"] not in vistas and bool(m["registro"]["letraConAcordes"]):
            preferidas.append(m)
            vistas.add(m["holyricsId"])
    return preferidas


def exportar_salidas(
    resultado: Dict[str, Any],
    total_paginas_pdf: int,
    paginas_sin_texto: List[int],
    paginas_vacias: List[int],
    duplicados_tono: List[Dict[str, Any]],
    out_json: Path,
    out_report: Path,
) -> None:
    out_json.parent.mkdir(parents=True, exist_ok=True)
    out_report.parent.mkdir(parents=True, exist_ok=True)

    payload_json = {
        "schemaVersion": resultado["schemaVersion"],
        "generadoEn": resultado["generadoEn"],
        "resumen": resultado["resumen"],
        "canciones": resultado["canciones"],
    }
    with open(str(out_json), "w", encoding="utf-8") as f:
        json.dump(payload_json, f, ensure_ascii=False, indent=2)

    meta = resultado["_meta"]
    por_nivel = meta["fusionadasPorNivel"]
    matches = meta["matches"]
    resumen = resultado["resumen"]

    lines: List[str] = []
    lines.append("# Reporte de Cruce — Unificación de Cancionero SAMI")
    lines.append("")
    lines.append(f"- **Generado:** `{resultado['generadoEn']}`")
    lines.append(f"- **Esquema JSON:** `{resultado['schemaVersion']}`")
    lines.append(f"- **Salida JSON:** `{out_json.name}`")
    lines.append("")
    lines.append("## 1. Contadores Globales")
    lines.append("")
    lines.append("| Métrica | Cantidad |")
    lines.append("| :--- | :---: |")
    lines.append(f"| Páginas totales en `CANCIONES.pdf` | **{total_paginas_pdf}** |")
    lines.append(f"| Páginas sin capa de texto (imagen/escaneadas) | **{len(paginas_sin_texto)}** |")
    lines.append(f"| Páginas vacías (solo encabezado Salmo) | **{len(paginas_vacias)}** |")
    lines.append(f"| Fichas extraídas del PDF (post multi-página) | **{meta['totalFichasPdf']}** |")
    lines.append(f"| Canciones leídas de Holyrics | **{meta['totalHolyrics']}** |")
    lines.append(f"| **Total unificado (`resumen.total`)** | **{resumen['total']}** |")
    lines.append(f"| Fusionadas (Holyrics + PDF) | **{resumen['fusionadas']}** |")
    lines.append(f"| &nbsp;&nbsp;↳ Nivel 1 (alias/título) | {por_nivel[1]} |")
    lines.append(f"| &nbsp;&nbsp;↳ Nivel 2 (número de himno + texto) | {por_nivel[2]} |")
    lines.append(f"| &nbsp;&nbsp;↳ Nivel 3 (similitud de letra) | {por_nivel[3]} |")
    lines.append(f"| Solo en Holyrics | **{resumen['soloHolyrics']}** |")
    lines.append(f"| Solo en PDF | **{resumen['soloPdf']}** |")
    lines.append(f"| Variantes duplicadas en distinto tono (PDF) | **{len(duplicados_tono)}** |")
    lines.append("")

    # Sección 2: Páginas sin capa de texto y vacías
    lines.append("## 2. Páginas sin Capa de Texto / Vacías")
    lines.append("")
    if paginas_sin_texto:
        lista_str = ", ".join(str(n) for n in paginas_sin_texto)
        lines.append(
            f"- **Páginas con imagen y sin texto seleccionable ({len(paginas_sin_texto)}):** {lista_str}"
        )
        lines.append("  > Evaluar manualmente si contienen acordes escaneados que requieran OCR (no se inventó contenido).")
    else:
        lines.append("- **Páginas sin capa de texto:** Ninguna detectada.")
    if paginas_vacias:
        lines.append(
            f"- **Páginas vacías (solo encabezado Salmo) ({len(paginas_vacias)}):** {', '.join(str(n) for n in paginas_vacias)}"
        )
    else:
        lines.append("- **Páginas vacías (solo Salmo):** Ninguna detectada.")
    lines.append("")

    # Sección 3: Matches Nivel 3 / confianza media para revisión humana
    revision = [m for m in matches if m["nivel"] == 3 or m["score"] < 0.96]
    revision.sort(key=lambda m: (m["nivel"], m["score"]))
    lines.append(f"## 3. Matches por Similitud de Letra / Confianza Media ({len(revision)})")
    lines.append("")
    if not revision:
        lines.append("No se registraron matches de confianza media.")
    else:
        lines.append("| Nivel | Score | Título Holyrics | Título PDF (pág.) | Criterio |")
        lines.append("| :---: | :---: | :--- | :--- | :--- |")
        for m in revision:
            pags = "-".join(str(x) for x in [m["pdfPaginas"][0], m["pdfPaginas"][-1]]) if len(m["pdfPaginas"]) > 1 else str(m["pdfPaginas"][0])
            ht = m["holyricsTitulo"].replace("|", "/")
            pt = m["pdfTitulo"].replace("|", "/")
            lines.append(f"| N{m['nivel']} | `{m['score']:.3f}` | {ht} | {pt} (p.{pags}) | {m['motivo']} |")
    lines.append("")

    # Sección 4: Variantes duplicadas en distinto tono en PDF
    lines.append(f"## 4. Variantes en Distinto Tono Detectadas en el PDF ({len(duplicados_tono)})")
    lines.append("")
    if not duplicados_tono:
        lines.append("No se detectaron variantes de la misma canción en distinto tono.")
    else:
        lines.append("| Título base | Principal (pág. / tono) | Variante guardada (pág. / tono) |")
        lines.append("| :--- | :--- | :--- |")
        for d in duplicados_tono:
            p_pags = ",".join(str(x) for x in d["principalPaginas"])
            v_pags = ",".join(str(x) for x in d["variantePaginas"])
            lines.append(
                f"| {d['tituloBase'].replace('|', '/')} | p.{p_pags} · `{d['principalTono']}` | {d['varianteTitulo'].replace('|', '/')} (p.{v_pags} · `{d['varianteTono']}`) |"
            )
    lines.append("")

    # Sección 5: Muestra visual de 3 canciones fusionadas
    muestras = _elegir_muestra_canciones(matches)
    lines.append("## 5. Muestra de Canciones Fusionadas (Verificación de Acordes)")
    lines.append("")
    for i, m in enumerate(muestras, start=1):
        reg = m["registro"]
        pags = ", ".join(str(x) for x in m["pdfPaginas"])
        lines.append(f"### 5.{i}. {reg['titulo']} (`origenExternoId`: `{reg['origenExternoId']}` · PDF pág. {pags})")
        lines.append("")
        lines.append(
            f"- **Artista:** {reg['artista'] or '—'} · **Tono:** `{reg['tonalidadBase'] or '—'}` · "
            f"**BPM:** `{reg['bpm'] or '—'}` · **Compás:** `{reg['compas'] or '—'}` · "
            f"**Match:** N{m['nivel']} ({m['motivo']})"
        )
        if reg["urlYoutube"]:
            lines.append(f"- **YouTube:** {reg['urlYoutube']}")
        if reg["notas"]:
            lines.append(f"- **Notas:** {reg['notas']}")
        lines.append("")
        lines.append("```text")
        acordes_preview = (reg["letraConAcordes"] or "").splitlines()[:35]
        lines.extend(acordes_preview)
        lines.append("```")
        lines.append("")

    with open(str(out_report), "w", encoding="utf-8") as f:
        f.write("\n".join(lines).rstrip() + "\n")


# ============================================================================
# CLI
# ============================================================================

def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    parser = argparse.ArgumentParser(
        description="Unifica el export JSON de Holyrics con CANCIONES.pdf en formato SAMI."
    )
    parser.add_argument("--holyrics", required=True, help="Ruta al JSON exportado de Holyrics.")
    parser.add_argument("--pdf", required=True, help="Ruta al PDF histórico CANCIONES.pdf.")
    parser.add_argument("--out-json", required=True, help="Ruta de salida del JSON unificado.")
    parser.add_argument("--out-report", required=True, help="Ruta de salida del reporte Markdown.")
    args = parser.parse_args()

    holyrics_path = Path(args.holyrics)
    pdf_path = Path(args.pdf)
    out_json = Path(args.out_json)
    out_report = Path(args.out_report)

    print(f"[1/4] Leyendo Holyrics JSON: {holyrics_path}")
    holyrics = parsear_holyrics_json(holyrics_path)
    print(f"      -> {len(holyrics)} canciones parseadas.")

    print(f"[2/4] Extrayendo páginas del PDF por coordenadas (x, y): {pdf_path}")
    paginas = extraer_paginas_pdf(pdf_path)
    fichas_pdf, duplicados_tono, paginas_sin_texto, paginas_vacias = parsear_fichas_pdf(paginas)
    print(
        f"      -> {len(paginas)} páginas | {len(fichas_pdf)} fichas | "
        f"{len(paginas_sin_texto)} sin texto | {len(paginas_vacias)} vacías | "
        f"{len(duplicados_tono)} variantes de tono."
    )

    print("[3/4] Ejecutando motor de cruce en 3 niveles...")
    resultado = cruzar_canciones(holyrics, fichas_pdf)
    r = resultado["resumen"]
    pn = resultado["_meta"]["fusionadasPorNivel"]
    print(
        f"      -> Total: {r['total']} | Fusionadas: {r['fusionadas']} "
        f"(N1={pn[1]}, N2={pn[2]}, N3={pn[3]}) | "
        f"Solo Holyrics: {r['soloHolyrics']} | Solo PDF: {r['soloPdf']}"
    )

    print(f"[4/4] Exportando salidas -> {out_json} y {out_report}")
    exportar_salidas(
        resultado=resultado,
        total_paginas_pdf=len(paginas),
        paginas_sin_texto=paginas_sin_texto,
        paginas_vacias=paginas_vacias,
        duplicados_tono=duplicados_tono,
        out_json=out_json,
        out_report=out_report,
    )
    print("Listo.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
