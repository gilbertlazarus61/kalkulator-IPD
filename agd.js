"use strict";

const Agd = (() => {
  const normal = { ph: [7.35, 7.45], paco2: [35, 45], hco3: [22, 28] };
  const baseline = { paco2: 40, hco3: 24 };
  const tolerance = 2;
  const rules = {
    ma: { name: "Asidosis metabolik", tone: "acid", primary: "hco3", variants: [{ slope: 1.25 }] },
    mk: { name: "Alkalosis metabolik", tone: "alkali", primary: "hco3", variants: [{ slope: 0.75 }] },
    ra: { name: "Asidosis respiratorik", tone: "acid", primary: "paco2",
      variants: [{ course: "acute", slope: 0.1 }, { course: "chronic", slope: 0.35 }] },
    rk: { name: "Alkalosis respiratorik", tone: "alkali", primary: "paco2",
      variants: [{ course: "acute", slope: 0.2 }, { course: "chronic", slope: 0.4 }] }
  };

  function parseDecimal(value) {
    const raw = value.trim();
    if (raw === "") return null;
    return /^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(raw) ? Number(raw.replace(",", ".")) : NaN;
  }

  function arterialPh(paco2, hco3) {
    return 6.1 + Math.log10(hco3 / (0.03 * paco2));
  }

  function compare(value, low, high) {
    const epsilon = 1e-9;
    return value < low - epsilon ? -1 : value > high + epsilon ? 1 : 0;
  }

  function prediction(code, values, variant) {
    const { primary } = rules[code];
    const target = primary === "hco3" ? "paco2" : "hco3";
    const delta = values[primary] - baseline[primary];
    const expected = baseline[target] + variant.slope * delta;
    const difference = values[target] - expected;
    const lower = expected - tolerance;
    const upper = expected + tolerance;
    let status = compare(values[target], lower, upper);

    // In isolated metabolic alkalosis, PaCO₂ usually does not exceed ~55 mmHg.
    if (code === "mk" && values.paco2 > 55) status = 1;
    const additional = status === 0 ? null :
      target === "paco2" ? (status > 0 ? "ra" : "rk") : (status > 0 ? "mk" : "ma");

    return { ...variant, primary, target, delta, expected, difference, lower, upper, status, additional };
  }

  function assess(code, values) {
    const { variants } = rules[code];
    const predictions = variants.map(variant => prediction(code, values, variant));
    const active = values.course === "acute" || values.course === "chronic" ?
      predictions.filter(row => !row.course || row.course === values.course) : predictions;
    const extra = new Set(active.map(row => row.additional));
    const fits = active.some(row => row.status === 0);
    const fitsAll = active.every(row => row.status === 0);
    return { code, predictions, fits, fitsAll, extra: extra.size === 1 ? [...extra][0] : null };
  }

  function pattern(values) {
    const phSide = compare(values.ph, ...normal.ph);
    const co2Side = compare(values.paco2, ...normal.paco2);
    const bicarbonateSide = compare(values.hco3, ...normal.hco3);
    const states = { ph: phSide, paco2: co2Side, hco3: bicarbonateSide };
    const calculatedPh = arterialPh(values.paco2, values.hco3);
    const inconsistent = Math.abs(values.ph - calculatedPh) > 0.05 + 1e-9;
    const result = { states, calculatedPh, inconsistent, candidates: [], mode: "normal", codes: [] };

    if (inconsistent) return { ...result, mode: "inconsistent" };

    if (bicarbonateSide && co2Side === -bicarbonateSide) {
      const codes = bicarbonateSide < 0 ? ["ma", "ra"] : ["mk", "rk"];
      return { ...result, mode: "direct-mixed", codes, candidates: codes.map(code => assess(code, values)) };
    }

    const acid = [
      { code: "ma", outside: bicarbonateSide < 0, direction: values.hco3 < baseline.hco3 },
      { code: "ra", outside: co2Side > 0, direction: values.paco2 > baseline.paco2 }
    ];
    const alkali = [
      { code: "mk", outside: bicarbonateSide > 0, direction: values.hco3 > baseline.hco3 },
      { code: "rk", outside: co2Side < 0, direction: values.paco2 < baseline.paco2 }
    ];

    if (!phSide) {
      const candidates = [...acid, ...alkali].filter(item => item.outside).map(item => assess(item.code, values));
      if (!candidates.length) return result;
      return { ...result, mode: "normal-ph", codes: candidates.map(item => item.code), candidates };
    }

    const possible = phSide < 0 ? acid : alkali;
    const outside = possible.filter(item => item.outside);
    const candidates = (outside.length ? outside : possible.filter(item => item.direction))
      .map(item => assess(item.code, values));
    const mode = !candidates.length ? "undetermined" : !outside.length ? "near-limit" : "primary";
    return { ...result, mode, codes: candidates.map(item => item.code), candidates };
  }

  function anionGap(values) {
    if (values.na === null || values.cl === null) return null;
    const bicarbonate = values.serum ?? values.hco3;
    const raw = values.na - (values.cl + bicarbonate);
    const correction = values.albumin === null ? null : 2.5 * (4 - values.albumin);
    const adjusted = correction === null ? null : raw + correction;
    const effective = adjusted ?? raw;
    const status = compare(effective, values.agLow, values.agHigh);
    // Use the chosen upper limit as a conservative baseline for the excess gap.
    const delta = status === 1 && bicarbonate < baseline.hco3 ? effective - values.agHigh : null;
    return { raw, correction, adjusted, effective, status, bicarbonate, delta,
      correctedBicarbonate: delta === null ? null : bicarbonate + delta };
  }

  return { normal, baseline, rules, tolerance, parseDecimal, arterialPh, prediction, pattern, anionGap, compare };
})();

if (typeof module !== "undefined") module.exports = Agd;
