import React, { useMemo, useState, useEffect } from "react";

/**
 * Calculadora de Saponificación y Costos
 * - Ingredientes por PESO (g)
 * - Agua por Concentración (%)
 * - NaOH / KOH / Mezcla (con pureza para KOH)
 * - Yodo / INS y pronóstico de mezcla
 * - Botón "Limpiar todo"
 *
 * Nota: Yodo/INS dependen solo de los aceites/grasas (ingredientes con SAP>0).
 */

// KOH = NaOH × 1.403  ⇒  NaOH = KOH × 0.713
const KOH_FACTOR = 1.403;

// ------------------ Catálogo ------------------
const OILS = [
  { key: "olive",       name: "Oliva Virgen, aceite de",        sapNaoh: 0.134, fa: { lauric:0,  myristic:0,  palmitic:12, stearic:3,  ricinoleic:0,  oleic:72, linoleic:10, linolenic:1 } },
  { key: "coconut76",   name: "Coco, aceite de (76°)",          sapNaoh: 0.183, fa: { lauric:48, myristic:19, palmitic:9,  stearic:3,  ricinoleic:0,  oleic:8,  linoleic:2,  linolenic:0 } },
  { key: "palm",        name: "Palma, aceite de (sólido)",      sapNaoh: 0.142, fa: { lauric:0.2,myristic:1,  palmitic:44, stearic:5,  ricinoleic:0,  oleic:39, linoleic:10, linolenic:0.2 } },
  { key: "soy",         name: "Soya, aceite (nuevo)",           sapNaoh: 0.136, fa: { lauric:0,  myristic:0,  palmitic:10, stearic:4,  ricinoleic:0,  oleic:23, linoleic:53, linolenic:7 } },
  { key: "soyUsed",     name: "Soya, aceite (usado)",           sapNaoh: 0.136, fa: { lauric:0,  myristic:0,  palmitic:11, stearic:5,  ricinoleic:0,  oleic:26, linoleic:48, linolenic:4 } },
  { key: "stearic",     name: "Ácido esteárico",                sapNaoh: 0.212, fa: { lauric:0,  myristic:0,  palmitic:0,  stearic:95, ricinoleic:0,  oleic:5,  linoleic:0,  linolenic:0 } },
  { key: "lard",        name: "Manteca de cerdo",               sapNaoh: 0.141, fa: { lauric:0,  myristic:1,  palmitic:27, stearic:14, ricinoleic:0,  oleic:44, linoleic:10, linolenic:1 } },
  { key: "beeswax",     name: "Cera de abeja",                  sapNaoh: 0.069, fa: { lauric:0,  myristic:1,  palmitic:45, stearic:45, ricinoleic:0,  oleic:7,  linoleic:2,  linolenic:0 } },
  { key: "castor",      name: "Ricino, aceite de",              sapNaoh: 0.128, fa: { lauric:0,  myristic:0,  palmitic:2,  stearic:1,  ricinoleic:90, oleic:4,  linoleic:3,  linolenic:0 } },
  { key: "shea",        name: "Karité, manteca de",             sapNaoh: 0.128, fa: { lauric:0,  myristic:0,  palmitic:4,  stearic:42, ricinoleic:0,  oleic:45, linoleic:6,  linolenic:0 } },
  { key: "cocoaButter", name: "Cacao, manteca de",              sapNaoh: 0.137, fa: { lauric:0,  myristic:0,  palmitic:25, stearic:35, ricinoleic:0,  oleic:35, linoleic:3,  linolenic:0 } },
  { key: "sunflowerHO", name: "Girasol alto oleico",            sapNaoh: 0.136, fa: { lauric:0,  myristic:0,  palmitic:5,  stearic:4,  ricinoleic:0,  oleic:82, linoleic:8,  linolenic:1 } },
  // Palmiste corregido: clave, SAP en NaOH y FA coherentes
  { key: "palmiste",    name: "Aceite de palmiste",             sapNaoh: 0.183, fa: { lauric:48, myristic:18, palmitic:8,  stearic:2,  ricinoleic:0,  oleic:16, linoleic:3,  linolenic:0 } }
];

// Otros componentes SIN SAP (no consumen álcali; solo suman peso de fórmula)
const OTHERS = [
  { key: "fragrance",   name: "Aromas o esencias (fragancia)",  sapNaoh: 0, fa: null },
  { key: "tio2",        name: "Óxido de titanio (TiO₂)",        sapNaoh: 0, fa: null },
  { key: "glycerin",    name: "Glicerina",                      sapNaoh: 0, fa: null },
  { key: "sodiumLactate", name: "Lactato de sodio",             sapNaoh: 0, fa: null },
  { key: "lacticAcid",  name: "Ácido láctico",                  sapNaoh: 0, fa: null },
  { key: "alcohol",     name: "Alcohol",                        sapNaoh: 0, fa: null },
];

const ALL_GROUPS = [
  { group: "Aceites/Grasas", items: OILS },
  { group: "Otros (sin SAP)", items: OTHERS },
];

// Rangos orientativos
const RANGES = {
  iodine: [41, 70],
  ins: [136, 165],
  conditioned: [40, 60],
  cleansing: [15, 25],
  bubbly: [20, 40],
  creamy: [20, 40],
  hardness: [30, 50],
};
// Promedios objetivo
const TARGETS = {
  conditioned: 50,
  cleansing:   20,
  bubbly:      30,
  creamy:      30,
  hardness:    40,
};

// ------------------ Utils ------------------
const round = (x, n = 2) => {
  const p = Math.pow(10, n);
  return Math.round((Number.isFinite(x) ? x : 0) * p) / p;
};
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const inRange = (v, [lo, hi]) => v >= lo && v <= hi;
const numOrEmpty = (v) => (v === 0 || !Number.isFinite(Number(v)) ? '' : String(v));

// ------------------ App ------------------
export default function App() {
  // Parámetros
  const [superfat, setSuperfat] = useState(8);      // %
  const [useConcentration, setUseConcentration] = useState(true);
  const [concentration, setConcentration] = useState(30); // %
  const [lyeMode, setLyeMode] = useState("NaOH");   // NaOH | KOH | Blend
  const [naohPercent, setNaohPercent] = useState(100); // % en mezcla
  const [kohPurity, setKohPurity] = useState(90);   // % pureza del KOH

  // Tabla única
  const [rows, setRows] = useState([]); // { id, key, grams }

  // === COSTOS: estado y helpers ===
  const [showCosts, setShowCosts] = useState(false);
  const [costPerGram, setCostPerGram] = useState(() => {
    try { return JSON.parse(localStorage.getItem('costPerGram') || '{}'); }
    catch { return {}; }
  });
  useEffect(() => {
    localStorage.setItem('costPerGram', JSON.stringify(costPerGram));
  }, [costPerGram]);
  const [barWeight, setBarWeight] = useState(120);
  const fmt = (n) =>
    (Number.isFinite(n) ? n : 0).toLocaleString('es-ES', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    });
  const [priceModePerKg, setPriceModePerKg] = useState(false);
  const getDisplayPrice = (key) => {
    const perG = Number(costPerGram[key] ?? 0);
    return priceModePerKg ? perG * 1000 : perG;
  };
  const parseInputPrice = (raw) => {
    const v = Number(raw) || 0;
    return priceModePerKg ? v / 1000 : v; // si dan precio por kg, se guarda por g
  };
  const priceUnitLabel = priceModePerKg ? 'por kg' : 'por g';
  const pricePlaceholder = priceModePerKg
    ? 'Ej: 18000 si tu precio es por kg'
    : 'Ej: 18 si tu precio es por g';

  const catalogs = useMemo(() => [...OILS, ...OTHERS], []);

  // Totales de aceites y de fórmula (sin agua/álcali)
  const totalOils = useMemo(
    () =>
      rows.reduce((s, r) => {
        const def = catalogs.find((x) => x.key === r.key);
        const g = Number(r.grams) || 0;
        return s + ((def?.sapNaoh || 0) > 0 ? g : 0);
      }, 0),
    [rows, catalogs]
  );
  const totalFormula = useMemo(
    () => rows.reduce((s, r) => s + (Number(r.grams) || 0), 0),
    [rows]
  );

  // Acumuladores de FA y álcalis
  let faTot = {
    lauric: 0, myristic: 0, palmitic: 0, stearic: 0,
    ricinoleic: 0, oleic: 0, linoleic: 0, linolenic: 0,
  };
  let totalNaohPure = 0; // g antes de SF
  let totalKohPure = 0;  // g antes de SF

  const sfFactor = clamp(1 - Number(superfat) / 100, 0, 1);

  // Filas derivadas
  const data = rows.map((r) => {
    const def = catalogs.find((x) => x.key === r.key);
    const grams = Number(r.grams) || 0;
    const sapNa = def?.sapNaoh || 0;
    const sapKo = sapNa * KOH_FACTOR;

    const naPure = grams * sapNa;     // NaOH puro para esa fila
    const koPure = grams * sapKo;     // KOH puro para esa fila

    if (sapNa > 0) {
      totalNaohPure += naPure;
      totalKohPure += koPure;
      if (totalOils > 0) {
        const w = grams / totalOils;  // ponderación sobre aceites
        const fa = def.fa || {};
        Object.keys(faTot).forEach((k) => {
          faTot[k] += (fa[k] || 0) * w;
        });
      }
    }

    // % sobre aceites
    const fatsPct = sapNa > 0 && totalOils > 0 ? (grams / totalOils) * 100 : 0;

    return {
      id: r.id,
      key: r.key,
      name: def?.name || "—",
      grams,
      sapNa,
      sapKoh: sapKo,
      naPure, koPure,
      fatsPct,
    };
  });

  // Totales de álcalis con SF y pureza/mezcla
  const naohAfterSF = totalNaohPure * sfFactor;   // NaOH puro a pesar
  const kohAfterSF  = totalKohPure  * sfFactor;   // KOH puro (antes de pureza)

  let naohFinal = 0, kohFinal = 0; // cantidades a pesar realmente
  if (lyeMode === "NaOH") {
    naohFinal = naohAfterSF;
  } else if (lyeMode === "KOH") {
    kohFinal = (Number(kohPurity) > 0) ? (kohAfterSF / (Number(kohPurity) / 100)) : 0;
  } else { // Blend
    const fNa = Number(naohPercent) / 100;
    const fKo = 1 - fNa;
    naohFinal = naohAfterSF * fNa;
    kohFinal  = (Number(kohPurity) > 0) ? ((kohAfterSF * fKo) / (Number(kohPurity) / 100)) : 0;
  }

  // Agua por concentración
  const alkaliSum = naohFinal + kohFinal; // g a pesar (suma)
  const conc = clamp(Number(concentration) / 100, 0.01, 0.99);
  const water = useConcentration ? (alkaliSum * (1 - conc) / conc) : 0;

  // Lote total (para % de fórmula por fila)
  const batchTotal = totalFormula + water + alkaliSum;

  // Completar % fórmula por fila (sobre el lote completo)
  const dataWithFormulaPct = data.map(d => ({
    ...d,
    formulaPct: batchTotal > 0 ? (d.grams / batchTotal * 100) : 0
  }));

  // ==== MÉTRICAS y VALORES DERIVADOS (antes del return) ====
  const pctFA = (k) => clamp(faTot[k] || 0, 0, 100);
  const conditioned = pctFA("oleic") + pctFA("linoleic") + pctFA("linolenic") + pctFA("ricinoleic");
  const cleansing   = pctFA("lauric") + pctFA("myristic");
  const bubbly      = pctFA("lauric") + pctFA("myristic") + pctFA("ricinoleic");
  const creamy      = pctFA("palmitic") + pctFA("stearic") + pctFA("ricinoleic");
  const hardness    = pctFA("lauric") + pctFA("myristic") + pctFA("palmitic") + pctFA("stearic");

  // Yodo / INS (aprox)
  const sapNaAvg = rows.reduce((s, r) => {
    const def = catalogs.find((x) => x.key === r.key);
    if (!def || def.sapNaoh <= 0) return s;
    const part = totalOils > 0 ? (Number(r.grams) || 0) / totalOils : 0;
    return s + def.sapNaoh * part;
  }, 0);
  const iodine = totalOils > 0 ? (0.95 * pctFA("oleic") + 1.30 * pctFA("linoleic") + 2.60 * pctFA("linolenic")) : 0;
  const ins    = totalOils > 0 ? (sapNaAvg * KOH_FACTOR * 1000 - iodine) : 0;

  // -------- INCI (lista y glicerina) --------
  const INCI_MAP = {
    olive: 'olea europaea oil',
    coconut76: 'cocos nucifera oil',
    palm: 'elaeis guineensis oil',
    soy: 'glycine soja oil',
    soyUsed: 'glycine soja oil',
    castor: 'ricinus communis oil',
    lard: 'adeps suillus',
    shea: 'butyrospermum parkii butter',
    cocoaButter: 'theobroma cacao seed butter',
    sunflowerHO: 'helianthus annuus oil',
    beeswax: 'bees wax',
    stearic: 'stearic acid',
    fragrance: 'parfum',
    tio2: 'titanium dioxide',
    glycerin: 'glycerin',
    sodiumLactate: 'sodium lactate',
    lacticAcid: 'lactic acid',
    alcohol: 'alcohol'
  };

  const oilsAndOthersINCI = rows.map(r => INCI_MAP[r.key]).filter(Boolean);

  const lyeINCI = lyeMode === 'NaOH'
    ? ['sodium hydroxide']
    : (lyeMode === 'KOH'
        ? ['potassium hydroxide']
        : ['sodium hydroxide','potassium hydroxide']);

  const inciString = [...oilsAndOthersINCI, 'aqua', ...lyeINCI].join(', ');

  // Glicerina estimada ≈ 10.3% del peso de aceites
  const glycerinGrams = Math.round(totalOils * 0.103);

  // Promedio SAP (KOH) para la fila "Suma" (solo aceites)
  const sapKohAvg = totalOils > 0 ? (() => {
    const sapNaAvgLocal = rows.reduce((s, r) => {
      const def = catalogs.find(x => x.key === r.key);
      if (!def || def.sapNaoh <= 0) return s;
      const part = (Number(r.grams) || 0) / totalOils;
      return s + def.sapNaoh * part;
    }, 0);
    return sapNaAvgLocal * KOH_FACTOR;
  })() : 0;

  // ------------------ Estilos (texto negro) ------------------
  const txt = { color: "#111" };
  const page  = { ...txt, fontFamily: "system-ui, Segoe UI, Roboto", background: "#e8eef6", minHeight: "100vh" };
  const shell = { maxWidth: 1120, margin: "0 auto", padding: "12px 12px 80px", display: "grid", gap: 12 };
  const card  = { ...txt, background: "#e9f1fb", border: "1px solid #cbd5e1", borderRadius: 12, padding: 12 };
  const box   = { ...txt, background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, overflow: "hidden" };
  const th    = { ...txt, padding: "10px 8px", fontSize: 13, fontWeight: 700, background: "#f1f5f9", borderBottom: "1px solid #e2e8f0" };
  const td    = { ...txt, padding: "8px", fontSize: 13, borderBottom: "1px solid #f1f5f9" };
  const input = { ...txt, width: "100%", boxSizing: "border-box", border: "1px solid #d1d5db", padding: "8px 10px", borderRadius: 8, background: "#fff", color: "#111" };
  const btn   = { ...txt, border: "1px solid #d1d5db", padding: "8px 12px", borderRadius: 10, background: "#fff", cursor: "pointer" };
  const btnPrimary = { color: "#fff", background: "linear-gradient(135deg,#2563eb,#22d3ee)", border: "none" };
  const btnDanger  = { color: "#991b1b", background: "#fee2e2", border: "1px solid #fecaca" };

  // ------------------ Acciones ------------------
  const addRow = () => {
    const nextId = rows.length ? Math.max(...rows.map((r) => r.id)) + 1 : 1;
    setRows((prev) => [...prev, { id: nextId, key: "", grams: 0 }]);
  };
  const removeRow = (id) => setRows((prev) => prev.filter((r) => r.id !== id));
  const clearAll  = () => {
    setRows([]);
    setSuperfat(8);
    setUseConcentration(true);
    setConcentration(30);
    setLyeMode("NaOH");
    setNaohPercent(100);
    setKohPurity(90);
  };

  // Álcali por fila, ajustado al modo actual (para columna “Álcali g”)
  const alkaliPerRow = (row) => {
    if (row.sapNa <= 0) return 0;
    const na = row.naPure * sfFactor;                 // NaOH puro tras SF
    const ko = row.sapKoh * row.grams * sfFactor;     // KOH puro tras SF
    if (lyeMode === "NaOH") return na;
    if (lyeMode === "KOH")  return (Number(kohPurity) > 0) ? ko / (Number(kohPurity) / 100) : 0;
    const fNa = Number(naohPercent) / 100;
    const fKo = 1 - fNa;
    return na * fNa + ((Number(kohPurity) > 0) ? (ko * fKo) / (Number(kohPurity) / 100) : 0);
  };

  return (
    <div style={page}>
      <div style={shell}>
        <header style={{ display:'flex', alignItems:'center', justifyContent:'space-between' }}>
          <div style={{ ...txt, fontSize:20, fontWeight:900 }}>ESENTIA - Calculadora de Saponificación y Costos</div>
          <img src="/logo.png" alt="Logo" style={{ height: 50 }} />
        </header>

        {/* INGREDIENTES */}
        <section style={card}>
          <div style={{ ...txt, fontWeight: 800, margin: "4px 8px 8px" }}>Ingredientes</div>
          <div style={box}>
            <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0 }}>
              <thead>
                <tr>
                  <th style={{ ...th, textAlign: "left"  }}>Ingrediente</th>
                  <th style={{ ...th, textAlign: "right" }}>Peso (g)</th>
                  {/* Encabezado dinámico según base elegida */}
                  <th style={{ ...th, textAlign: "right" }}>
                    {lyeMode === 'KOH' ? 'SAP (KOH)' : 'SAP (NaOH)'}
                  </th>
                  <th style={{ ...th, textAlign: "right" }}>Grasas %</th>
                  <th style={{ ...th, textAlign: "right" }}>Fórmula %</th>
                  <th style={{ ...th, textAlign: "right" }}>Álcali g</th>
                  <th style={{ ...th }}></th>
                </tr>
              </thead>
              <tbody>
                {dataWithFormulaPct.length === 0 && (
                  <tr>
                    <td colSpan={7} style={{ ...td, color: "#64748b" }}>
                      Añade ingredientes con el botón <b>+ Nuevo</b>.
                    </td>
                  </tr>
                )}

                {dataWithFormulaPct.map((r) => (
                  <tr key={r.id}>
                    <td style={td}>
                      <select
                        value={r.key || ""}
                        onChange={(e) => {
                          const v = e.target.value;
                          setRows((prev) =>
                            prev.map((x) => (x.id === r.id ? { ...x, key: v } : x))
                          );
                        }}
                        style={input}
                      >
                        <option value="">— Selecciona —</option>
                        {ALL_GROUPS.map((grp) => (
                          <optgroup key={grp.group} label={grp.group}>
                            {grp.items.map((it) => (
                              <option key={it.key} value={it.key}>
                                {it.name}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </td>

                    <td style={{ ...td, textAlign: "right" }}>
                      <input
                        type="number"
                        value={numOrEmpty(r.grams)}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const val = raw === '' ? 0 : Number(raw);
                          setRows((prev) =>
                            prev.map((x) => (x.id === r.id ? { ...x, grams: val } : x))
                          );
                        }}
                        style={{ ...input, width: 120, textAlign: "right" }}
                      />
                    </td>
                    {/* Mostrar SAP acorde a base seleccionada */}
                    <td style={{ ...td, textAlign: "right" }}>
                      {r.sapNa > 0
                        ? round(lyeMode === 'KOH' ? r.sapKoh : r.sapNa, 3)
                        : "—"}
                    </td>
                    <td style={{ ...td, textAlign: "right" }}>{r.sapNa > 0 ? `${round(r.fatsPct, 1)}%` : "—"}</td>
                    <td style={{ ...td, textAlign: "right" }}>{batchTotal > 0 ? `${round(r.formulaPct, 1)}%` : "—"}</td>
                    <td style={{ ...td, textAlign: "right" }}>{round(alkaliPerRow(r), 2)}</td>
                    <td style={{ ...td, textAlign: "center" }}>
                      <button onClick={() => removeRow(r.id)} style={{ ...btn, ...btnDanger }}>
                        Borrar
                      </button>
                    </td>
                  </tr>
                ))}

                {/* SUMA / Totales */}
                <tr>
                  <td style={{ ...td, fontWeight: 700 }}>Suma</td>
                  <td style={{ ...td, textAlign: "right", fontWeight: 700 }}>{round(totalFormula, 1)} g</td>
                  <td style={{ ...td, textAlign: "right" }}>
                    {/* Promedio SAP mostrado con la misma base del encabezado */}
                    {totalOils > 0
                      ? (lyeMode === 'KOH'
                          ? `m ${round(sapKohAvg, 3)}`
                          : `m ${round(sapKohAvg / KOH_FACTOR, 3)}`)
                      : "—"}
                  </td>
                  <td style={{ ...td, textAlign: "right" }}>{totalOils > 0 ? "100.0%" : "—"}</td>
                  <td style={{ ...td, textAlign: "right" }}>
                    {batchTotal > 0 ? `${round((totalOils / batchTotal) * 100, 1)}%` : "—"}
                  </td>
                  {/* Total álcali mostrado debe coincidir con el modo actual (suma real a pesar) */}
                  <td style={{ ...td, textAlign: "right" }}>{round(alkaliSum, 2)}</td>
                  <td style={td}></td>
                </tr>
              </tbody>
            </table>
          </div>

          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            <button onClick={addRow} style={{ ...btn, ...btnPrimary }}>+ Nuevo</button>
            <button onClick={clearAll} style={{ ...btn, ...btnDanger }}>Limpiar todo</button>
            <button onClick={()=>setShowCosts(true)} style={{ ...btn, ...btnPrimary }}>Costos</button>
          </div>
        </section>
                {/* RESULTADOS */}
        <section style={card}>
          <div style={{ ...txt, fontWeight: 800, margin: "4px 8px 8px" }}>Resultados</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12 }}>
            <div style={{ ...box, padding: 12 }}>
              <div style={{ ...txt }}>
                <b>Yodo:</b> {round(iodine, 0)}{" "}
                <span style={chip(inRange(iodine, RANGES.iodine))}>
                  {inRange(iodine, RANGES.iodine) ? "OK" : "ajustar aceites"}
                </span>
              </div>
              <div style={{ ...txt }}>
                <b>INS:</b> {round(ins, 0)}{" "}
                <span style={chip(inRange(ins, RANGES.ins))}>
                  {inRange(ins, RANGES.ins) ? "OK" : "ajustar aceites"}
                </span>
              </div>
              <div style={{ ...txt, marginTop: 8 }}>
                <b>Peso fórmula (sin agua/álcali):</b> {round(totalFormula, 1)} g
              </div>
              <div style={{ ...txt }}>
                <b>Total lejía (agua + álcali):</b> {round(water + alkaliSum, 1)} g
              </div>
              <div style={{ ...txt }}>
                <b>Total lote:</b> {round(batchTotal, 1)} g
              </div>
            </div>

            <div style={{ ...box, padding: 12 }}>
              <Metric label="Acondicionado" value={conditioned} ok={inRange(conditioned, RANGES.conditioned)} target={TARGETS.conditioned} />
              <Metric label="Limpieza"      value={cleansing}   ok={inRange(cleansing,   RANGES.cleansing)}   target={TARGETS.cleansing} />
              <Metric label="Burbujas"      value={bubbly}      ok={inRange(bubbly,      RANGES.bubbly)}      target={TARGETS.bubbly} />
              <Metric label="Persistencia"  value={creamy}      ok={inRange(creamy,      RANGES.creamy)}      target={TARGETS.creamy} />
              <Metric label="Dureza"        value={hardness}    ok={inRange(hardness,    RANGES.hardness)}    target={TARGETS.hardness} />
            </div>

            <div style={{ ...box, padding: 12 }}>
              <div style={{ ...txt, fontWeight: 800, marginBottom: 6 }}>Etiquetado INCI</div>
              <div style={{ ...txt }}>{inciString || '—'}</div>
              <div style={{ ...txt, marginTop: 8 }}>
                <b>Contenido en glicerina =</b> {glycerinGrams} g
              </div>    
            </div>
          </div>
        </section>

        {/* OPCIONES DE LA LEJÍA */}
        <section style={card}>
          <div style={{ ...txt, fontWeight: 800, margin: "4px 8px 8px" }}>Opciones de la lejía</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 12 }}>
            {/* Agua / concentración */}
            <div style={{ ...box, padding: 12 }}>
              <div style={{ ...txt, fontSize: 13, marginBottom: 6 }}>
                <b>Álcali requerido (puro):</b> NaOH {Math.round(naohFinal)} g · KOH {Math.round(kohFinal)} g
              </div>
              <div style={{ ...txt, fontSize: 13, marginBottom: 6 }}>
                <b>Agua calculada:</b> {Math.round(water)} g
              </div>
              <div style={{ ...txt, fontSize: 13, marginBottom: 6 }}>
                <b>Concentración real:</b> {alkaliSum + water > 0 ? round((alkaliSum / (alkaliSum + water)) * 100, 1) : 0}%
              </div>

              <label style={{ ...txt, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={useConcentration}
                  onChange={(e) => setUseConcentration(e.target.checked)}
                />{" "}
                Usar concentración (%)
              </label>

              {useConcentration && (
                <div style={{ marginTop: 8 }}>
                  <input
                    type="range"
                    min={20}
                    max={50}
                    step={1}
                    value={concentration}
                    onChange={(e) => setConcentration(Number(e.target.value))}
                    style={{ width: "100%" }}
                  />
                  <div style={{ ...txt, fontSize: 12, opacity: 0.8 }}>{concentration}% (recomendado 28–33%)</div>
                </div>
              )}
            </div>

            {/* SF / modo de álcali */}
            <div style={{ ...box, padding: 12 }}>
              <div style={{ ...txt, fontSize: 13, marginBottom: 6 }}>
                <b>Sobreengrasado:</b> {superfat}%
              </div>
              <input
                type="range"
                min={0}
                max={15}
                step={1}
                value={superfat}
                onChange={(e) => setSuperfat(Number(e.target.value))}
                style={{ width: "100%", marginBottom: 8 }}
              />

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {["NaOH", "KOH", "Blend"].map((m) => (
                  <button
                    key={m}
                    onClick={() => setLyeMode(m)}
                    style={{
                      ...btn,
                      ...(lyeMode === m ? { background: "#111", color: "#fff", borderColor: "#111" } : {}),
                    }}
                  >
                    {m}
                  </button>
                ))}

                {lyeMode === "Blend" && (
                  <label style={{ ...txt, fontSize: 13 }}>
                    NaOH en mezcla (%){" "}
                    <input
                      type="number"
                      value={naohPercent}
                      onChange={(e) => setNaohPercent(Number(e.target.value) || 0)}
                      style={{ ...input, width: 110, display: "inline-block", marginLeft: 8 }}
                    />
                  </label>
                )}

                {(lyeMode === "KOH" || lyeMode === "Blend") && (
                  <label style={{ ...txt, fontSize: 13 }}>
                    Pureza KOH (%){" "}
                    <input
                      type="number"
                      value={kohPurity}
                      onChange={(e) => setKohPurity(Number(e.target.value) || 0)}
                      style={{ ...input, width: 110, display: "inline-block", marginLeft: 8 }}
                    />
                  </label>
                )}
              </div>
            </div>
          </div>
        </section>
                {/* === MODAL DE COSTOS === */}
        {showCosts && (
          <div style={{
            position:'fixed', inset:0, background:'rgba(0,0,0,.35)',
            display:'flex', alignItems:'center', justifyContent:'center', zIndex:50
          }}>
            <div style={{
              background:'#fff', borderRadius:12, width:'min(920px, 96vw)',
              maxHeight:'90vh', overflow:'auto', boxShadow:'0 20px 60px rgba(0,0,0,.25)'
            }}>
              {/* Header */}
              <div style={{
                padding:14, borderBottom:'1px solid #e5e7eb',
                display:'flex', justifyContent:'space-between', alignItems:'center'
              }}>
                <div style={{ fontWeight:800, color:'#111' }}>Costos del lote</div>
                <button onClick={()=>setShowCosts(false)} style={{ ...btn }}>Cerrar</button>
              </div>

              {/* Contenido */}
              <div style={{ padding:14 }}>
                {/* Cálculos de costos */}
                {(() => {
                  const costRows = dataWithFormulaPct
                    .filter(r => r.key)
                    .map(r => {
                      const unit = Number(costPerGram[r.key] || 0);   // precio por g
                      const grams = Number(r.grams) || 0;
                      const subtotal = unit * grams;
                      return { id:r.id, key:r.key, name:r.name, grams, unit, subtotal };
                    });

                  const totalCost   = costRows.reduce((s, it) => s + it.subtotal, 0);
                  const costPer100g = batchTotal > 0 ? (totalCost / batchTotal * 100) : 0;
                  const costPerBar  = batchTotal > 0 ? (totalCost / batchTotal * barWeight) : 0;
                  const topCost     = [...costRows].sort((a,b)=> b.subtotal - a.subtotal).slice(0,3);

                  return (
                    <>
                      {/* Resumen */}
                      <div style={{ display:'flex', gap:12, flexWrap:'wrap', marginBottom:12, color:'#111' }}>
                        <div style={{ padding:'8px 12px', background:'#f8fafc', border:'1px solid #e5e7eb', borderRadius:8 }}>
                          <b>Total lote:</b> {round(batchTotal,1)} g
                        </div>
                        <div style={{ padding:'8px 12px', background:'#f8fafc', border:'1px solid #e5e7eb', borderRadius:8 }}>
                          <b>Costo lote:</b> {(Number.isFinite(totalCost)? totalCost:0).toLocaleString('es-ES',{maximumFractionDigits:2})}
                        </div>
                        <div style={{ padding:'8px 12px', background:'#f8fafc', border:'1px solid #e5e7eb', borderRadius:8 }}>
                          <b>Costo / 100 g:</b> {(Number.isFinite(costPer100g)? costPer100g:0).toLocaleString('es-ES',{maximumFractionDigits:2})}
                        </div>
                        <div style={{ padding:'8px 12px', background:'#f8fafc', border:'1px solid #e5e7eb', borderRadius:8 }}>
                          <label><b>Peso por barra (g): </b>
                            <input
                              type="number"
                              value={barWeight}
                              onChange={e=> setBarWeight(Number(e.target.value)||0)}
                              style={{ width:90, textAlign:'right', display:'inline-block', marginLeft:8,
                                border:'1px solid #d1d5db', borderRadius:8, padding:'6px 8px' }}
                            />
                          </label>{' '}
                          <b>→ Costo/barra:</b> {(Number.isFinite(costPerBar)? costPerBar:0).toLocaleString('es-ES',{maximumFractionDigits:2})}
                        </div>
                        {/* Switch kg/g */}
                        <div style={{ padding:'8px 12px', background:'#f8fafc', border:'1px solid #e5e7eb', borderRadius:8 }}>
                          <label style={{ display:'inline-flex', alignItems:'center', gap:8, cursor:'pointer' }}>
                            <input
                              type="checkbox"
                              checked={priceModePerKg}
                              onChange={e=> setPriceModePerKg(e.target.checked)}
                            />
                            Ingresar precios por kg
                          </label>
                        </div>
                      </div>

                      {/* Tabla de costos (compacta) */}
                      <div style={{ border:'1px solid #e5e7eb', borderRadius:10, overflow:'hidden' }}>
                        <div style={{ maxHeight:'50vh', overflow:'auto' }}>
                          <table style={{ width:'100%', borderCollapse:'separate', borderSpacing:0 }}>
                            <thead style={{ position:'sticky', top:0, zIndex:1 }}>
                              <tr>
                                <th style={{...th, padding:'8px 6px', fontSize:12}}>Ingrediente</th>
                                <th style={{...th, padding:'8px 6px', fontSize:12, textAlign:'right'}}>Gramos</th>
                                <th style={{...th, padding:'8px 6px', fontSize:12, textAlign:'right'}}>Precio ({priceUnitLabel})</th>
                                <th style={{...th, padding:'8px 6px', fontSize:12, textAlign:'right'}}>Subtotal</th>
                              </tr>
                            </thead>
                            <tbody>
                              {costRows.length===0 && (
                                <tr>
                                  <td colSpan={4} style={{ ...td, color:'#64748b', padding:'6px', fontSize:12 }}>
                                    No hay ingredientes en la fórmula actual.
                                  </td>
                                </tr>
                              )}

                              {/* Ingredientes de la fórmula */}
                              {costRows.map(row => (
                                <tr key={row.id}>
                                  <td style={{...td, padding:'6px', fontSize:12}}>{row.name}</td>
                                  <td style={{...td, padding:'6px', fontSize:12, textAlign:'right'}}>{round(row.grams,1)}</td>
                                  <td style={{...td, padding:'6px', fontSize:12, textAlign:'right'}}>
                                    <input
                                      type="number"
                                      value={numOrEmpty(getDisplayPrice(row.key))}
                                      onChange={(e) =>
                                        setCostPerGram(prev => ({
                                          ...prev,
                                          [row.key]: (e.target.value === '' ? 0 : parseInputPrice(e.target.value))
                                        }))
                                      }
                                      placeholder={pricePlaceholder}
                                      style={{
                                        ...input,
                                        width: 110,                  // ❰❰ más angosto
                                        padding: '4px 6px',          // ❰❰ más compacto
                                        fontSize: 12,
                                        textAlign: 'right',
                                        background: '#111',
                                        color: '#fff',
                                        WebkitTextFillColor: '#fff',
                                      }}
                                    />
                                  </td>
                                  <td style={{...td, padding:'6px', fontSize:12, textAlign:'right', fontWeight:700}}>
                                    {fmt(row.subtotal)}
                                  </td>
                                </tr>
                              ))}

                              {/* --- Fila extra: NaOH al final --- */}
                              {naohFinal > 0 && (
                                <tr>
                                  <td style={{...td, padding:'6px', fontSize:12}}>Sosa cáustica (NaOH)</td>
                                  <td style={{...td, padding:'6px', fontSize:12, textAlign:'right'}}>{round(naohFinal,1)}</td>
                                  <td style={{...td, padding:'6px', fontSize:12, textAlign:'right'}}>
                                    <input
                                      type="number"
                                      value={numOrEmpty(getDisplayPrice("NaOH"))}
                                      onChange={(e) =>
                                        setCostPerGram(prev => ({
                                          ...prev,
                                          NaOH: (e.target.value === '' ? 0 : parseInputPrice(e.target.value))
                                        }))
                                      }
                                      placeholder={pricePlaceholder}
                                      style={{
                                        ...input,
                                        width: 110,
                                        padding: '4px 6px',
                                        fontSize: 12,
                                        textAlign: 'right',
                                        background: '#111',
                                        color: '#fff',
                                        WebkitTextFillColor: '#fff',
                                      }}
                                    />
                                  </td>
                                  <td style={{...td, padding:'6px', fontSize:12, textAlign:'right', fontWeight:700}}>
                                    {fmt((Number(costPerGram["NaOH"]) || 0) * naohFinal)}
                                  </td>
                                </tr>
                              )}

                              {/* --- Fila extra: KOH al final --- */}
                              {kohFinal > 0 && (
                                <tr>
                                  <td style={{...td, padding:'6px', fontSize:12}}>Hidróxido de potasio (KOH)</td>
                                  <td style={{...td, padding:'6px', fontSize:12, textAlign:'right'}}>{round(kohFinal,1)}</td>
                                  <td style={{...td, padding:'6px', fontSize:12, textAlign:'right'}}>
                                    <input
                                      type="number"
                                      value={numOrEmpty(getDisplayPrice("KOH"))}
                                      onChange={(e) =>
                                        setCostPerGram(prev => ({
                                          ...prev,
                                          KOH: (e.target.value === '' ? 0 : parseInputPrice(e.target.value))
                                        }))
                                      }
                                      placeholder={pricePlaceholder}
                                      style={{
                                        ...input,
                                        width: 110,
                                        padding: '4px 6px',
                                        fontSize: 12,
                                        textAlign: 'right',
                                        background: '#111',
                                        color: '#fff',
                                        WebkitTextFillColor: '#fff',
                                      }}
                                    />
                                  </td>
                                  <td style={{...td, padding:'6px', fontSize:12, textAlign:'right', fontWeight:700}}>
                                    {fmt((Number(costPerGram["KOH"]) || 0) * kohFinal)}
                                  </td>
                                </tr>
                              )}
                            </tbody>

                            {costRows.length>0 && (
                              <tfoot>
                                <tr>
                                  <td style={{...td, padding:'6px', fontSize:12, fontWeight:700}}>Totales</td>
                                  <td style={{...td, padding:'6px'}}></td>
                                  <td style={{...td, padding:'6px'}}></td>
                                  <td style={{...td, padding:'6px', fontSize:12, textAlign:'right', fontWeight:800}}>{fmt(totalCost)}</td>
                                </tr>
                              </tfoot>
                            )}
                          </table>  
                        </div>
                      </div>

                      {/* Top costos */}
                      {topCost.length>0 && (
                        <div style={{
                          marginTop:12, color:'#111', fontSize:13,
                          background:'#f8fafc', border:'1px solid #e5e7eb', borderRadius:8, padding:10
                        }}>
                          <div style={{ fontWeight:700, marginBottom:6 }}>Top costos (impacto en el lote)</div>
                          <ol style={{ paddingLeft:18, margin:0 }}>
                            {topCost.map((t,i)=>(
                              <li key={i} style={{ marginBottom:4 }}>
                                <b>{t.name}</b>: {(Number.isFinite(t.subtotal)? t.subtotal:0).toLocaleString('es-ES',{maximumFractionDigits:2})}
                                {" "}({round((t.subtotal/(totalCost||1))*100,1)}%)
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------ Subcomponentes ------------------
function Metric({ label, value, ok, target }) {
  return (
    <div style={{
      display:'grid',
      gridTemplateColumns:'1fr auto auto',
      alignItems:'center',
      gap:12,
      padding:'6px 0',
      borderBottom:'1px dotted #e2e8f0',
      color:'#111'
    }}>
      <div>{label}</div>

      {/* Valor actual */}
      <div style={{ display:'flex', alignItems:'center', gap:8 }}>
        <b>{round(value, 1)}</b>
        <span style={chip(ok)}>{ok ? 'OK' : 'ajustar'}</span>
      </div>

      {/* Promedio de referencia */}
      <div style={{ minWidth:72, textAlign:'right', opacity:.75 }}>
        <span style={{ fontSize:12 }}>Prom.</span>{' '}
        <b>{round(target, 1)}</b>
      </div>
    </div>
  );
}

function chip(ok) {
  return {
    background: ok ? "#e8fff4" : "#fff4e8",
    color: ok ? "#065f46" : "#7c2d12",
    border: "1px solid",
    borderColor: ok ? "#a7f3d0" : "#ffedd5",
    borderRadius: 8,
    padding: "0 8px",
    display: "inline-block",
  };
}