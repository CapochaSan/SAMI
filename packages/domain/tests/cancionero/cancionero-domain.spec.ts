import { describe, expect, it } from "vitest";
import {
  HolyricsJsonImportStrategy,
  SamiUnificadoJsonImportStrategy,
  TranspositorAcordesService,
  detectarYParsearImportCanciones,
  esLineaDeAcordes,
  extraerSoloLetra,
  normalizarTituloCancion,
  sanitizarUrlCancion
} from "../../src/cancionero";

describe("Cancionero — Import Strategies", () => {
  it("parsea exportaciones Holyrics sanitizando NBSP, bpm<=0, paragraphs y detectando himnos", () => {
    const rawHolyrics = [
      {
        id: 1715556121659,
        title: "6\u00A0Grato es decir la historia",
        artist: "",
        author: "  ",
        key: "F",
        bpm: 0.0,
        time_sig: "3/4",
        note: "Teclado\u00A0suave",
        lyrics: {
          full_text: "",
          paragraphs: [
            { number: 1, text: "Grato es decir la\u00A0historia\nDel celestial favor" },
            { number: 2, text: "Me agrada referirla" }
          ]
        },
        streaming: {
          audio: {
            youtube: "https://youtu.be/abc123",
            spotify: "javascript:alert(1)"
          }
        }
      },
      {
        id: 2,
        title: "Sin letra",
        lyrics: { full_text: "   ", paragraphs: [] }
      }
    ];

    const strategy = new HolyricsJsonImportStrategy();
    expect(strategy.puedeParsear(rawHolyrics)).toBe(true);

    const res = detectarYParsearImportCanciones(rawHolyrics);
    expect(res.formato).toBe("HOLYRICS");
    expect(res.canciones).toHaveLength(1);
    expect(res.omitidasPorValidacion).toBe(1);
    expect(res.himnosDetectados).toBe(1);

    const item = res.canciones[0]!;
    expect(item.origenExternoId).toBe("1715556121659");
    expect(item.titulo).toBe("6 Grato es decir la historia");
    expect(item.bpm).toBeNull();
    expect(item.artista).toBeNull();
    expect(item.autor).toBeNull();
    expect(item.notas).toBe("Teclado suave");
    expect(item.letraLimpia).toBe(
      "Grato es decir la historia\nDel celestial favor\n\nMe agrada referirla"
    );
    expect(item.letraConAcordes).toBeNull();
    expect(item.etiquetas).toContain("Himno");
    expect(item.urlYoutube).toBe("https://youtu.be/abc123");
    expect(item.urlSpotify).toBeNull();
  });

  it("permite desactivar el auto-etiquetado de himnos numerados", () => {
    const res = detectarYParsearImportCanciones(
      [
        {
          id: 99,
          title: "12 Sublime gracia",
          lyrics: { full_text: "Sublime gracia del Señor" }
        }
      ],
      { etiquetarHimnosNumerados: false }
    );
    expect(res.himnosDetectados).toBe(1);
    expect(res.canciones[0]!.etiquetas).toEqual([]);
  });

  it("parsea esquema unificado sami-cancionero-v1 preservando acordes, notas y tonalidad", () => {
    const rawSami = {
      schemaVersion: "sami-cancionero-v1",
      canciones: [
        {
          origenExternoId: "1697407434665",
          titulo: "A aquel que nos amó",
          artista: "Danilo Montero",
          tonalidadBase: "F",
          bpm: -5,
          letraLimpia: "A AQUEL QUE NOS AMÓ",
          letraConAcordes: "Intro: | F | Dm | Bb | C |\n    F\nAquel que nos amó",
          formatoAcordes: "LINEAS",
          urlYoutube: "https://www.youtube.com/watch?v=test",
          urlSpotify: "data:text/html,bad",
          notas: "Prog A 41",
          etiquetas: ["Adoración", "adoracion"]
        },
        {
          titulo: "ChordPro demo",
          letraLimpia: "Grande es tu amor",
          letraConAcordes: "[G]Grande es tu [D/F#]amor",
          formatoAcordes: "AUTO"
        }
      ]
    };

    const strategy = new SamiUnificadoJsonImportStrategy();
    expect(strategy.puedeParsear(rawSami)).toBe(true);

    const res = detectarYParsearImportCanciones(rawSami);
    expect(res.formato).toBe("SAMI_UNIFICADO");
    expect(res.conAcordes).toBe(2);
    expect(res.canciones[0]!.bpm).toBeNull();
    expect(res.canciones[0]!.tonalidadBase).toBe("F");
    expect(res.canciones[0]!.notas).toBe("Prog A 41");
    expect(res.canciones[0]!.urlSpotify).toBeNull();
    expect(res.canciones[0]!.etiquetas).toEqual(["Adoración"]);
    expect(res.canciones[1]!.formatoAcordes).toBe("CHORDPRO");
  });

  it("normaliza títulos y rechaza URLs no http/https", () => {
    expect(normalizarTituloCancion("  ¿A\u00A0Quién Iré?  ")).toBe("a quien ire");
    expect(sanitizarUrlCancion("javascript:alert(1)")).toBeNull();
    expect(sanitizarUrlCancion("https://open.spotify.com/track/1")).toBe(
      "https://open.spotify.com/track/1"
    );
  });
});

describe("Cancionero — TranspositorAcordesService", () => {
  it("transpone formato ChordPro respetando etiquetas de sección", () => {
    const entrada = "[Verso 1]\n[G]Grande es tu [D/F#]fidelidad\n[Em7]Por siempre [C]eres Rey";
    const res = TranspositorAcordesService.transponerTexto(entrada, 2, {
      formato: "CHORDPRO",
      tonalidadBase: "G"
    });
    expect(res).toBe(
      "[Verso 1]\n[A]Grande es tu [E/G#]fidelidad\n[F#m7]Por siempre [D]eres Rey"
    );
  });

  it("transpone progresiones con barras ASCII, Unicode y guiones largos", () => {
    expect(
      TranspositorAcordesService.transponerTexto("Intro: | G | D/F# | Em7 | C |", 2, {
        formato: "LINEAS",
        tonalidadBase: "G"
      })
    ).toBe("Intro: | A | E/G# | F#m7 | D |");

    expect(
      TranspositorAcordesService.transponerTexto("Intro: │C│F│Am G│ F│", 2, {
        formato: "LINEAS",
        tonalidadBase: "C"
      })
    ).toBe("Intro: │D│G│Bm A│ G│");

    expect(
      TranspositorAcordesService.transponerTexto(
        "FINAL (Piano)  Dm – C – G/B",
        1,
        { formato: "LINEAS", tonalidadBase: "C" }
      )
    ).toBe("FINAL (Piano)  Ebm – Db – Ab/C");
  });

  it("compensa el espaciado horizontal al pasar de G a Ab (+1) sobre la letra", () => {
    const lineaAcordes = "    G       D/F#    Em      C";
    const lineaLetra = "    Grande  eres    tú      Señor";
    const texto = `${lineaAcordes}\n${lineaLetra}`;
    const res = TranspositorAcordesService.transponerTexto(texto, 1, {
      formato: "LINEAS",
      tonalidadBase: "G"
    });
    const [acordesTranspuestos, letraOut] = res.split("\n");
    expect(letraOut).toBe(lineaLetra);
    expect(acordesTranspuestos).toBe("    Ab      Eb/G    Fm      Db");
    // Em / Fm y C / Db mantienen la misma columna horizontal
    expect(acordesTranspuestos!.indexOf("Fm")).toBe(lineaAcordes.indexOf("Em"));
    expect(acordesTranspuestos!.indexOf("Db")).toBe(lineaAcordes.indexOf("C"));
  });

  it("nunca corrompe palabras en español como A, E o De dentro de la letra", () => {
    const estrofa = [
      "        A Dios sea la gloria, al mundo Él dio",
      "        E hizo maravillas en todo lugar",
      "        De todo corazón te adoramos",
      "        A quien iré en necesidad"
    ].join("\n");

    for (const linea of estrofa.split("\n")) {
      expect(esLineaDeAcordes(linea)).toBe(false);
    }

    const transpuesta = TranspositorAcordesService.transponerTexto(estrofa, 3, {
      formato: "LINEAS",
      tonalidadBase: "C"
    });
    expect(transpuesta).toBe(estrofa);
  });

  it("extrae solo la letra limpia tanto en ChordPro como en acordes sobre línea", () => {
    expect(extraerSoloLetra("[Verso]\n[G]Santo [D/F#]es el Señor", "CHORDPRO")).toBe(
      "[Verso]\nSanto es el Señor"
    );

    const sobreLinea =
      "Intro: | G | C |\n    G       C\nSanto es el Señor\n    D\nDigno de honor";
    expect(extraerSoloLetra(sobreLinea, "LINEAS")).toBe(
      "Santo es el Señor\nDigno de honor"
    );
  });

  it("usa bemoles automáticamente al transponer hacia tonalidades con bemoles (ej. F, Bb)", () => {
    const res = TranspositorAcordesService.transponerTexto("[G]Hoy [C]te [D]alabo", 0, {
      formato: "CHORDPRO",
      tonalidadBase: "G",
      tonalidadDestino: "F"
    });
    expect(res).toBe("[F]Hoy [Bb]te [C]alabo");
  });

  it("regresión Fase 18: transpone líneas con %, metadata técnica y delimitadores pegados", () => {
    const lineaIntro = "Intro | C | % | C/F | % | C | % | C/F | % |   T: 136";
    expect(esLineaDeAcordes(lineaIntro)).toBe(true);
    expect(
      TranspositorAcordesService.transponerTexto(lineaIntro, 0, {
        formato: "LINEAS",
        tonalidadBase: "C",
        tonalidadDestino: "A"
      })
    ).toBe("Intro | A | % | A/D | % | A | % | A/D | % |   T: 136");

    const lineaDelimitadores = "| C - G/B- | Am";
    expect(esLineaDeAcordes(lineaDelimitadores)).toBe(true);
    expect(
      TranspositorAcordesService.transponerTexto(lineaDelimitadores, 0, {
        formato: "LINEAS",
        tonalidadBase: "C",
        tonalidadDestino: "A"
      })
    ).toBe("| A - E/G#- | F#m");

    const lineaConParentesis = "Puente: (A/C#) | D - G/B | x2  BPM: 84  6/8";
    expect(esLineaDeAcordes(lineaConParentesis)).toBe(true);
    expect(
      TranspositorAcordesService.transponerTexto(lineaConParentesis, 2, {
        formato: "LINEAS",
        tonalidadBase: "D"
      })
    ).toBe("Puente: (B/D#) | E - A/C# | x2  BPM: 84  6/8");

    const versoEspanol = "La vida en Mi Señor Si siempre De corazón A Él";
    expect(esLineaDeAcordes(versoEspanol)).toBe(false);
    expect(
      TranspositorAcordesService.transponerTexto(versoEspanol, 3, {
        formato: "LINEAS",
        tonalidadBase: "C"
      })
    ).toBe(versoEspanol);
  });

  it("calcularDeltaSemitonos maneja enarmónicos y tonalidades menores", () => {
    expect(TranspositorAcordesService.calcularDeltaSemitonos("Bb", "A#")).toBe(0);
    expect(TranspositorAcordesService.calcularDeltaSemitonos("Eb", "D#")).toBe(0);
    expect(TranspositorAcordesService.calcularDeltaSemitonos("F#", "Gb")).toBe(0);
    expect(TranspositorAcordesService.calcularDeltaSemitonos("Am", "F#m")).toBe(9);
    expect(TranspositorAcordesService.calcularDeltaSemitonos("Em", "Dm")).toBe(10);
  });
});
