"use strict";

(() => {
  const { normal, baseline, rules, parseDecimal, arterialPh, prediction, pattern, anionGap, compare } = Agd;
  const el = id => document.getElementById(id);
  const form = el("agd-form");
  const results = el("agd-results");
  const number = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 3, useGrouping: false });
  const fmt = value => number.format(Math.abs(value) < 1e-9 ? 0 : value).replace("-", "−");
  const signed = value => (value >= 1e-9 ? "+" : "") + fmt(value);
  const labels = { ph: "pH", paco2: "PaCO₂", hco3: "HCO₃⁻" };
  const units = { ph: "", paco2: " mmHg", hco3: " mmol/L" };
  const courseLabels = { acute: "akut", chronic: "kronik" };

  function node(tag, value, className) {
    const element = document.createElement(tag);
    if (value) element.textContent = value;
    if (className) element.className = className;
    return element;
  }

  function line(parent, value, className) {
    parent.append(node("p", value, className));
  }

  function named(code) {
    const rule = rules[code];
    return node("strong", rule.name, "agd-" + rule.tone);
  }

  function renderPattern(data, result) {
    const warning = el("agd-ph-warning");
    warning.hidden = !result.inconsistent;
    warning.textContent = result.inconsistent ?
      "pH terukur " + fmt(data.ph) + " berbeda dari pH hitung " + fmt(result.calculatedPh) +
      " (selisih " + fmt(Math.abs(data.ph - result.calculatedPh)) +
      "). Hasil di bawah memakai pH terukur. Verifikasi data sebelum digunakan." : "";

    const phStatus = { "-1": "asidemia", 0: "dalam acuan", 1: "alkalemia" };
    const direction = { "-1": " ↓", 0: "", 1: " ↑" };
    const panel = el("step-pattern");
    panel.textContent = "pH " + fmt(data.ph) + " (" + phStatus[result.states.ph] + ") · PaCO₂ " +
      fmt(data.paco2) + units.paco2 + direction[result.states.paco2] + " · HCO₃⁻ " +
      fmt(data.hco3) + units.hco3 + direction[result.states.hco3];
  }

  function renderCompensation(data, result) {
    const panel = el("step-compensation");
    panel.replaceChildren();
    if (!result.candidates.length) {
      line(panel, "Belum ada proses primer untuk diuji.");
      return;
    }

    for (const candidate of result.candidates) {
      const rows = candidate.predictions.filter(row => !row.course ||
        data.course === "unknown" || row.course === data.course);
      const [{ primary }] = rows;
      const intro = node("p");
      if (result.candidates.length > 1) intro.append(named(candidate.code), " · ");
      intro.append("Δ" + labels[primary] + " = " + fmt(data[primary]) + " − " +
        fmt(baseline[primary]) + " = " + signed(rows[0].delta) + units[primary]);
      panel.append(intro);

      for (const { target, course, slope, delta, expected, lower, upper, status, additional } of rows) {
        const prefix = course ? courseLabels[course][0].toUpperCase() + courseLabels[course].slice(1) + " · " : "";
        line(panel, prefix + labels[target] + " prediksi = " + fmt(baseline[target]) + " + " + fmt(slope) +
          " × (" + signed(delta) + ") = " + fmt(expected) + units[target], "agd-equation");
        const range = fmt(lower) + "–" + fmt(upper);
        const note = node("p", "Terukur " + fmt(data[target]) + units[target] + " · kisaran " + range + units[target]);
        if (!status) {
          note.append(" · sesuai");
        } else {
          const aboveLimit = candidate.code === "mk" && data.paco2 > 55;
          note.append(aboveLimit ? " · PaCO₂ >55, curiga " : " · curiga ", named(additional), " tambahan");
        }
        panel.append(note);
      }
    }
  }

  function renderGap(data, gap) {
    const panel = el("step-gap");
    panel.replaceChildren();
    if (!gap) {
      line(panel, "Perlu Na⁺ dan Cl⁻.");
      return;
    }
    const source = data.serum === null ? "HCO₃⁻ AGD" : "total CO₂ serum";
    line(panel, "AG = Na⁺ − (Cl⁻ + " + source + ") = " +
      fmt(data.na) + " − (" + fmt(data.cl) + " + " + fmt(gap.bicarbonate) + ") = " +
      fmt(gap.raw) + " mmol/L", "agd-equation");
    if (gap.adjusted !== null) {
      const correction = fmt(gap.raw) + " + 2,5 × (4 − " + fmt(data.albumin) + ")";
      line(panel, "AG koreksi albumin = " + correction +
        " = " + fmt(gap.adjusted) + " mmol/L", "agd-equation");
    }
    const status = { "-1": "rendah", 0: "dalam acuan", 1: "tinggi" };
    const context = gap.adjusted === null ? " · albumin belum diisi" : "";
    line(panel, "AG " + status[gap.status] + " (acuan " + fmt(data.agLow) + "–" + fmt(data.agHigh) + " mmol/L)" + context + ".");

    if (gap.delta !== null) {
      const details = node("details");
      details.append(node("summary", "Lihat ΔAG"));
      line(details, "ΔAG = " + fmt(gap.effective) + " − " + fmt(data.agHigh) + " = " + signed(gap.delta) + " mmol/L");
      line(details, source + " + ΔAG = " + fmt(gap.bicarbonate) + " + " + fmt(gap.delta) + " = " +
        fmt(gap.correctedBicarbonate) + " mmol/L", "agd-equation");
      const insight = {
        "-1": "Pertimbangkan asidosis metabolik tambahan dengan AG normal.",
        0: "Dalam acuan HCO₃⁻ 22–28 mmol/L.",
        1: "Pertimbangkan alkalosis metabolik tambahan atau HCO₃⁻ basal tinggi."
      };
      line(details, insight[compare(gap.correctedBicarbonate, ...normal.hco3)]);
      panel.append(details);
    }
  }

  function renderSummary(result, gap) {
    const panel = el("step-summary");
    const causesPanel = el("step-causes");
    panel.replaceChildren();
    causesPanel.replaceChildren();

    let codes = [];
    let lead = "";
    let qualifier = "";
    if (result.mode === "direct-mixed") {
      codes = result.codes;
      lead = "Gangguan campuran";
    } else if (result.mode === "primary") {
      const [candidate] = result.candidates;
      codes = candidate.extra ? [candidate.code, candidate.extra] : [candidate.code];
      if (candidate.extra) lead = "Curiga gangguan campuran";
      else if (candidate.fitsAll) qualifier = "kompensasi sesuai";
      else if (!candidate.fits) qualifier = "kompensasi belum jelas";
      else qualifier = "sesuai salah satu pola kompensasi";
    } else if (result.mode === "normal-ph") {
      const matching = result.candidates.filter(candidate => candidate.fits);
      if (matching.length === 1) {
        codes = [matching[0].code];
        lead = "Kemungkinan";
        qualifier = "pola terkompensasi";
      } else if (result.candidates.length === 1 && result.candidates[0].extra) {
        const [{ code, extra }] = result.candidates;
        codes = [code, extra];
        lead = "Curiga gangguan campuran";
      } else {
        line(panel, "Pola primer belum pasti dengan pH dalam acuan.");
      }
    } else if (result.mode === "near-limit") {
      codes = result.codes;
      lead = "Kemungkinan";
      qualifier = "nilai dekat batas acuan";
    } else {
      line(panel, result.mode === "normal" ? "Ketiga parameter AGD dalam acuan." : "Pola primer belum dapat ditentukan.");
    }

    if (codes.length) {
      const entry = node("p", lead ? lead + " · " : "");
      codes.forEach((code, index) => {
        if (index) entry.append(result.mode === "near-limit" ? " atau " : " + ");
        entry.append(named(code));
      });
      if (qualifier) entry.append(" · " + qualifier);
      panel.append(entry);
    }

    if (gap?.status === 1 && !codes.includes("ma")) {
      line(panel, "AG tinggi · pertimbangkan asidosis metabolik tersamar.");
    }

    const causes = {
      ma: gap?.status === 1 ? "Laktat, ketoasidosis, gagal ginjal, atau toksin." :
        gap?.status === 0 ? "Diare, asidosis tubulus ginjal, atau beban NaCl 0,9%." :
          "Laktat, ketoasidosis, gagal ginjal, atau kehilangan bikarbonat.",
      mk: "Muntah atau aspirasi lambung, diuretik, defisit kalium/klorida, atau kelebihan mineralokortikoid.",
      ra: "Hipoventilasi pada PPOK, efek opioid/sedatif, atau gangguan neuromuskular.",
      rk: "Hipoksemia, emboli paru, sepsis, nyeri, salisilat, atau ventilasi berlebih."
    };
    el("agd-causes").hidden = !codes.length;
    for (const code of codes) {
      const entry = node("p");
      if (codes.length > 1) entry.append(named(code), " · ");
      entry.append(causes[code]);
      causesPanel.append(entry);
    }
  }

  const svgNS = "http://www.w3.org/2000/svg";
  const curves = [
    ["ma", 0, "#a22133", false], ["mk", 0, "#124ba2", false],
    ["ra", 0, "#c24127", false], ["ra", 1, "#a22133", true],
    ["rk", 0, "#087a94", false], ["rk", 1, "#124ba2", true]
  ];

  function svg(parent, tag, attrs, value) {
    const element = document.createElementNS(svgNS, tag);
    for (const [name, attr] of Object.entries(attrs)) element.setAttribute(name, String(attr));
    if (value) element.textContent = value;
    parent.append(element);
    return element;
  }

  function drawChart(data = null) {
    const chart = el("agd-chart");
    chart.replaceChildren();
    const left = 53, right = 480, top = 22, bottom = 313;
    const phMin = data && data.ph < 7 ? Math.floor((data.ph - 0.025) * 10) / 10 : 7;
    const phMax = data && data.ph > 7.8 ? Math.ceil((data.ph + 0.025) * 10) / 10 : 7.8;
    const hcoMax = data && data.hco3 > 59 ? Math.ceil((data.hco3 + 2) / 10) * 10 : 60;
    const x = ph => left + (ph - phMin) / (phMax - phMin) * (right - left);
    const y = hco3 => bottom - hco3 / hcoMax * (bottom - top);
    const defs = svg(chart, "defs", {});
    svg(svg(defs, "clipPath", { id: "agd-clip" }), "rect", { x: left, y: top, width: right - left, height: bottom - top });
    svg(chart, "rect", { x: left, y: top, width: right - left, height: bottom - top, fill: "#f8fbfb" });
    svg(chart, "rect", { x: x(7.35), y: y(28), width: x(7.45) - x(7.35), height: y(22) - y(28),
      fill: "#d8eee7", stroke: "#417c69", "stroke-width": 0.8 });

    const line = (parent, x1, y1, x2, y2, stroke) => svg(parent, "line", { x1, y1, x2, y2, stroke });
    const label = (labelX, labelY, content, anchor = "middle") =>
      svg(chart, "text", { x: labelX, y: labelY, fill: "#253f45", "font-size": 13, "text-anchor": anchor }, content);
    const phStep = phMax - phMin > 1 ? 0.2 : 0.1;
    for (let ph = phMin; ph <= phMax + 1e-9; ph += phStep) {
      line(chart, x(ph), top, x(ph), bottom, "#e2ebeb");
      label(x(ph), bottom + 18, fmt(ph));
    }
    const hcoStep = hcoMax > 65 ? 20 : 10;
    for (let hco = 0; hco <= hcoMax; hco += hcoStep) {
      line(chart, left, y(hco), right, y(hco), "#e2ebeb");
      label(left - 7, y(hco) + 4, fmt(hco), "end");
    }
    const lines = svg(chart, "g", { "clip-path": "url(#agd-clip)" });
    const points = calculate => Array.from({ length: 121 }, (_, index) => calculate(index / 120))
      .filter(point => point.every(Number.isFinite)).map(([ph, hco]) => x(ph).toFixed(2) + "," + y(hco).toFixed(2)).join(" ");
    for (const co2 of [10, 15, 20, 25, 30, 35, 40, 50, 60, 80, 100, 120]) {
      svg(lines, "polyline", { points: points(f => {
        const ph = phMin + f * (phMax - phMin);
        return [ph, 0.03 * co2 * 10 ** (ph - 6.1)];
      }), fill: "none", stroke: co2 === 40 ? "#667e86" : "#adbec3", "stroke-width": co2 === 40 ? 1.6 : 0.75 });
      const atTop = arterialPh(co2, hcoMax);
      const labelX = atTop < phMax ? x(atTop) : right - 2;
      const labelY = atTop < phMax ? top - 4 : y(0.03 * co2 * 10 ** (phMax - 6.1)) - 3;
      if (labelX > left + 8 && labelY < bottom - 8) {
        svg(chart, "text", { x: labelX, y: labelY, fill: "#536a72", "font-size": 9, "text-anchor": "end" }, String(co2));
      }
    }
    for (const [code, index, color, dashed] of curves) {
      const rule = rules[code];
      const variant = rule.variants[index];
      const primary = rule.primary;
      const end = { ma: 3, mk: 45, ra: 120, rk: 12 }[code];
      const pointList = points(f => {
        const value = baseline[primary] + f * (end - baseline[primary]);
        const values = { ...baseline, [primary]: value };
        const target = prediction(code, values, variant);
        values[target.target] = target.expected;
        return [arterialPh(values.paco2, values.hco3), values.hco3];
      });
      const attrs = { points: pointList, stroke: color, "stroke-width": 2.4, fill: "none" };
      if (dashed) attrs["stroke-dasharray"] = "6 4";
      svg(lines, "polyline", attrs);
    }
    line(chart, left, bottom, right, bottom, "#405d63");
    line(chart, left, top, left, bottom, "#405d63");
    label((left + right) / 2, 355, "pH arteri");
    svg(chart, "text", { x: 15, y: (top + bottom) / 2, fill: "#253f45", "font-size": 13, "text-anchor": "middle",
      transform: "rotate(-90 15 " + (top + bottom) / 2 + ")" }, "HCO₃⁻ (mmol/L)");
    chart.setAttribute("aria-label", "Nomogram pH arteri, HCO₃⁻, dan garis iso-PaCO₂" +
      (data ? ". Titik pH " + fmt(data.ph) + ", HCO₃⁻ " + fmt(data.hco3) + " mmol/L." : ""));

    const caption = el("agd-chart-note");
    caption.replaceChildren(node("p", data ? "Titik hasil · pH " + fmt(data.ph) + " · HCO₃⁻ " + fmt(data.hco3) +
      " mmol/L · PaCO₂ terukur " + fmt(data.paco2) + " mmHg." : "Titik hasil akan muncul setelah analisis."));
    if (data) {
      const pointX = x(data.ph);
      const pointY = y(data.hco3);
      svg(chart, "circle", { cx: pointX, cy: pointY, r: 7, fill: "#182e35", stroke: "#fff", "stroke-width": 2.5 });
    }
    const key = node("ul", null, "agd-key");
    for (const [code, index, color, dashed] of curves) {
      const entry = node("li");
      const swatch = node("span", null, dashed ? "dashed" : "");
      swatch.style.color = color;
      swatch.setAttribute("aria-hidden", "true");
      const { course } = rules[code].variants[index];
      entry.append(swatch, rules[code].name + (course ? " " + courseLabels[course] : ""));
      key.append(entry);
    }
    caption.append(key);
  }

  const fields = [
    ["ph", "ph", 6, 9], ["paco2", "paco2", 1, 300], ["hco3", "hco3", 0.1, 100],
    ["na", "na", 50, 250], ["cl", "cl", 20, 200], ["albumin", "albumin", 0.1, 10],
    ["serum", "serum", 0.1, 100], ["ag-low", "agLow", 0, 40], ["ag-high", "agHigh", 0, 40]
  ];

  function setError(input, message) {
    const details = input.closest("details");
    if (details) details.open = true;
    input.setCustomValidity(message);
    input.setAttribute("aria-invalid", "true");
    input.reportValidity();
  }

  function clearResult() {
    if (results.hidden) return;
    el("agd-empty").hidden = false;
    results.hidden = true;
    drawChart();
  }

  form.addEventListener("invalid", event => {
    const details = event.target.closest("details");
    if (details) details.open = true;
  }, true);

  form.addEventListener("input", () => {
    for (const [id] of fields) {
      el(id).setCustomValidity("");
      el(id).removeAttribute("aria-invalid");
    }
    clearResult();
  });

  form.addEventListener("reset", () => {
    for (const [id] of fields) {
      el(id).setCustomValidity("");
      el(id).removeAttribute("aria-invalid");
    }
    clearResult();
  });

  form.addEventListener("submit", event => {
    event.preventDefault();
    const data = { course: el("course").value };
    for (const [id, key, min, max] of fields) {
      const input = el(id);
      const value = parseDecimal(input.value);
      if (value === null ? input.required : !Number.isFinite(value) || value < min || value > max) {
        setError(input, "Masukkan angka " + fmt(min) + "–" + fmt(max) + " sesuai satuannya.");
        return;
      }
      data[key] = value;
    }
    if (data.agLow >= data.agHigh) {
      setError(el("ag-high"), "Batas atas harus lebih besar daripada batas bawah.");
      return;
    }
    const result = pattern(data);
    const gap = anionGap(data);
    renderPattern(data, result);
    renderCompensation(data, result);
    renderGap(data, gap);
    renderSummary(result, gap);
    drawChart(data);
    el("agd-empty").hidden = true;
    results.hidden = false;
    el("agd-result-title").focus();
  });

  drawChart();
})();
