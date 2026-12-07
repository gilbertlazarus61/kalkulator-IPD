"use strict";

(() => {
  const { normal, baseline, rules, tolerance, parseDecimal, arterialPh, prediction, pattern, anionGap, compare } = Agd;
  const el = id => document.getElementById(id);
  const form = el("agd-form");
  const results = el("agd-results");
  const number = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 3, useGrouping: false });
  const fmt = value => number.format(Math.abs(value) < 1e-9 ? 0 : value).replace("-", "−");
  const signed = value => (value >= 1e-9 ? "+" : "") + fmt(value);
  const term = value => value < 0 ? "− " + fmt(-value) : "+ " + fmt(value);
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

  function listPatterns(parent, codes, lead) {
    if (!codes.length) return;
    const entry = node("p", lead + " ");
    codes.forEach((code, index) => {
      if (index) entry.append(" + ");
      entry.append(named(code));
    });
    entry.append(".");
    parent.append(entry);
  }

  function renderPattern(data, result) {
    const panel = el("step-pattern");
    panel.replaceChildren();
    const statuses = { "-1": "di bawah acuan", 0: "dalam acuan", 1: "di atas acuan" };
    const canRead = { "-1": "asidemia", 0: "dalam rentang acuan", 1: "alkalemia" };
    const list = node("ul");
    for (const key of ["ph", "paco2", "hco3"]) {
      const range = normal[key].map(fmt).join("–");
      const status = key === "ph" ? canRead[result.states[key]] : statuses[result.states[key]];
      list.append(node("li", labels[key] + " " + fmt(data[key]) + units[key] + " · " + status + " (acuan " + range + ")."));
    }
    panel.append(list);
    line(panel, "Cek konsistensi: pH hitung = 6,10 + log₁₀[" + fmt(data.hco3) + " ÷ (0,03 × " +
      fmt(data.paco2) + ")] = " + fmt(result.calculatedPh) + ". Selisih absolut dengan pH terukur " +
      fmt(Math.abs(data.ph - result.calculatedPh)) + ".", "agd-equation");

    const explanations = {
      "direct-mixed": result.states.hco3 < 0 ?
        "HCO₃⁻ rendah dan PaCO₂ tinggi sama-sama menurunkan pH. Kompensasi terhadap salah satunya akan bergerak ke arah sebaliknya." :
        "HCO₃⁻ tinggi dan PaCO₂ rendah sama-sama menaikkan pH. Kompensasi terhadap salah satunya akan bergerak ke arah sebaliknya.",
      "normal-ph": "pH berada dalam rentang acuan. Perubahan PaCO₂ atau HCO₃⁻ masih dapat mencerminkan kompensasi atau gangguan campuran.",
      "near-limit": "Arah perubahan terhadap titik acuan sesuai dengan pH, tetapi parameter penentu masih dalam rentang acuan. Pola ini perlu konfirmasi.",
      normal: "Ketiga parameter berada dalam rentang acuan yang digunakan.",
      undetermined: "Arah parameter terhadap titik acuan belum cukup untuk menetapkan proses primer."
    };

    if (result.inconsistent) {
      line(panel, "Selisih pH >0,05. Verifikasi satuan, sampel, dan HCO₃⁻ aktual, lalu ulangi analisis. Interpretasi pola dan kompensasi ditahan.", "agd-warning");
      return;
    }
    if (explanations[result.mode]) line(panel, explanations[result.mode]);
    if (result.mode === "normal-ph" && result.codes.length > 1) {
      const entry = node("p", "Pola yang dibandingkan ");
      entry.append(named(result.codes[0]), " atau ", named(result.codes[1]), ".");
      panel.append(entry);
    } else {
      const lead = { "direct-mixed": "Pola campuran", primary: "Pola primer", "near-limit": "Kemungkinan pola", "normal-ph": "Pola yang diuji" };
      listPatterns(panel, result.codes, lead[result.mode]);
    }
  }

  function renderCompensation(data, result) {
    const panel = el("step-compensation");
    panel.replaceChildren();
    if (!result.candidates.length) {
      line(panel, result.inconsistent ? "Tersedia setelah data AGD diverifikasi." : "Belum ada proses primer teridentifikasi untuk diuji.");
      return;
    }
    line(panel, "Titik acuan Δ adalah HCO₃⁻ 24 mmol/L dan PaCO₂ 40 mmHg. Δ = nilai terukur − titik acuan. Delta negatif menurunkan nilai prediksi.");
    for (const candidate of result.candidates) {
      const heading = node("p");
      heading.append(named(candidate.code));
      panel.append(heading);
      for (const row of candidate.predictions) {
        const { target, primary, course, slope, delta, expected, lower, upper, status, additional, difference } = row;
        const targetLabel = labels[target];
        const selected = !course || data.course === "unknown" || data.course === course;
        if (course) {
          const label = node("p");
          const context = data.course === "unknown" ? "" : selected ? " · pilihan klinis" : " · pembanding";
          label.append(node("strong", courseLabels[course] + context));
          panel.append(label);
        }
        line(panel, "Δ" + labels[primary] + " = " + fmt(data[primary]) + " − " + fmt(baseline[primary]) +
          " = " + signed(delta) + units[primary] + ".", "agd-equation");
        line(panel, targetLabel + " prediksi = " + fmt(baseline[target]) + " + " + fmt(slope) +
          " × (" + signed(delta) + ") = " + fmt(expected) + units[target] + ".", "agd-equation");
        line(panel, targetLabel + " terukur " + fmt(data[target]) + units[target] + " · selisih terukur − prediksi " +
          signed(difference) + units[target] + " · rentang praktis " + fmt(lower) + "–" + fmt(upper) +
          units[target] + " (±" + tolerance + ").");
        if (candidate.code === "mk" && data.paco2 > 55) {
          line(panel, "PaCO₂ >55 mmHg juga melebihi nilai yang biasanya dicapai oleh kompensasi alkalosis metabolik saja.");
        }
        const detail = node("p");
        if (!status) {
          detail.append("Sesuai kisaran kompensasi yang diperkirakan.");
        } else {
          const limited = candidate.code === "mk" && data.paco2 > 55;
          const prefix = limited ? "PaCO₂ melampaui batas kompensasi yang lazim. Pertimbangkan " :
            "Di " + (status > 0 ? "atas" : "bawah") + " kisaran yang diharapkan. Pertimbangkan ";
          detail.append(prefix, named(additional), " tambahan.");
        }
        panel.append(detail);
      }
      if (candidate.predictions.length > 1 && data.course === "unknown") {
        line(panel, "Perbandingan akut dan kronik membantu membaca pola. Durasi ditetapkan dari riwayat atau pemeriksaan terdahulu.");
      }
    }
  }

  function renderGap(data, gap) {
    const panel = el("step-gap");
    panel.replaceChildren();
    if (!gap) {
      line(panel, "Masukkan natrium dan klorida untuk menghitung anion gap (AG).");
      return;
    }
    const source = data.serum === null ? "HCO₃⁻ AGD" : "total CO₂ serum";
    line(panel, "AG tanpa kalium = Na⁺ − (Cl⁻ + " + source + ") = " +
      fmt(data.na) + " − (" + fmt(data.cl) + " + " + fmt(gap.bicarbonate) + ") = " + fmt(gap.raw) + " mmol/L.", "agd-equation");
    if (gap.adjusted === null) {
      line(panel, "Albumin belum diisi. Hipoalbuminemia dapat menyamarkan kenaikan AG.");
    } else {
      line(panel, "AG terkoreksi = AG + 2,5 × (4,0 − albumin) = " + fmt(gap.raw) + " + 2,5 × (4,0 − " +
        fmt(data.albumin) + ") = " + fmt(gap.raw) + " " + term(gap.correction) + " = " +
        fmt(gap.adjusted) + " mmol/L.", "agd-equation");
    }
    const status = { "-1": "di bawah", 0: "dalam", 1: "di atas" };
    line(panel, "AG " + (gap.adjusted === null ? "terukur" : "terkoreksi") + " " + status[gap.status] + " acuan " +
      fmt(data.agLow) + "–" + fmt(data.agHigh) + " mmol/L.");
    if (data.serum === null) line(panel, "Jika elektrolit dan AGD diambil berbeda waktu, interpretasikan AG dengan hati-hati.", "agd-note");
    if (gap.delta !== null) {
      line(panel, "ΔAG = AG yang digunakan − batas atas AG = " + fmt(gap.effective) + " − " +
        fmt(data.agHigh) + " = " + signed(gap.delta) + " mmol/L.", "agd-equation");
      line(panel, source + " + ΔAG = " + fmt(gap.bicarbonate) + " + " + fmt(gap.delta) + " = " +
        fmt(gap.correctedBicarbonate) + " mmol/L.", "agd-equation");
      const bicarbonateStatus = compare(gap.correctedBicarbonate, ...normal.hco3);
      const insights = {
        "-1": "Nilai di bawah 22 dapat mendukung asidosis metabolik tambahan dengan AG normal.",
        0: "Nilai berada dalam acuan 22–28.",
        1: "Nilai di atas 28 dapat mencerminkan alkalosis metabolik tambahan atau HCO₃⁻ basal yang meningkat, misalnya pada hiperkapnia kronik."
      };
      line(panel, insights[bicarbonateStatus] + " Perbandingan delta ini bersifat perkiraan.");
    }
  }

  function renderSummary(data, result, gap) {
    const panel = el("step-summary");
    panel.replaceChildren();
    let codes = [];
    if (result.mode === "direct-mixed") {
      codes = result.codes;
      listPatterns(panel, codes, "Pola campuran");
    } else if (result.mode === "primary") {
      const [candidate] = result.candidates;
      codes = candidate.extra ? [candidate.code, candidate.extra] : [candidate.code];
      if (candidate.extra) listPatterns(panel, codes, "Pola mengarah ke gangguan campuran");
      else {
        const lead = candidate.fitsAll ? "Sesuai dengan kompensasi yang diperkirakan pada" :
          candidate.fits ? "Sesuai dengan salah satu skenario kompensasi pada" : "Kompensasi belum dapat dipastikan pada";
        listPatterns(panel, codes, lead);
      }
    } else if (result.mode === "normal-ph") {
      const matching = result.candidates.filter(candidate => candidate.fits);
      if (matching.length === 1) {
        codes = [matching[0].code];
        listPatterns(panel, codes, "Dengan pH dalam acuan, pola dapat sesuai dengan kompensasi pada");
      } else if (result.candidates.length === 1 && result.candidates[0].extra) {
        const [{ code, extra }] = result.candidates;
        codes = [code, extra];
        listPatterns(panel, codes, "Dengan pH dalam acuan, selisih dari prediksi mengarah ke kemungkinan gangguan campuran");
      } else {
        line(panel, "Dengan pH dalam acuan, pola dapat mencerminkan gangguan yang terkompensasi atau dua proses bersamaan. Tentukan proses primer dari riwayat dan AGD serial.");
      }
    } else if (result.mode === "near-limit") {
      codes = result.codes;
      line(panel, "Arah perubahan terhadap titik acuan memberi petunjuk awal. Nilainya dekat batas, sehingga klasifikasi perlu dikonfirmasi sebelum disimpulkan.");
    } else if (result.mode === "normal") {
      line(panel, "pH, PaCO₂, dan HCO₃⁻ dalam rentang acuan yang digunakan.");
    } else {
      line(panel, "Pola asam–basa belum dapat disimpulkan dari data ini.");
    }

    if (gap?.status === 1 && !codes.includes("ma")) {
      line(panel, "AG meningkat. Pertimbangkan akumulasi anion tak terukur atau asidosis metabolik yang tersamar oleh proses lain. Korelasikan dengan laktat, keton, fungsi ginjal, dan konteks klinis.");
    }

    const causes = {
      ma: gap?.status === 1 ?
        "Asidosis laktat (misalnya hipoperfusi/sepsis), ketoasidosis, gagal ginjal, atau pajanan salisilat, metanol, dan etilen glikol." :
        gap?.status === 0 ?
          "Diare atau kehilangan bikarbonat gastrointestinal, asidosis tubulus ginjal, atau pemberian NaCl 0,9% dalam jumlah besar. AG dalam acuan masih dapat ditemukan pada hiperlaktatemia." :
          "Kehilangan bikarbonat, peningkatan produksi asam, penurunan ekskresi asam ginjal, atau toksin. Gunakan AG serta konteks klinis untuk mempersempit kemungkinan.",
      mk: "Muntah atau aspirasi lambung, diuretik, defisit klorida atau kalium, kelebihan mineralokortikoid, atau keadaan pascahiperkapnia.",
      ra: "Hipoventilasi karena eksaserbasi PPOK, opioid atau sedatif, gangguan neuromuskular, atau sindrom hipoventilasi obesitas.",
      rk: "Hiperventilasi karena hipoksemia, emboli paru, sepsis, nyeri, kehamilan, salisilat, atau ventilasi mekanik berlebih."
    };
    if (codes.length) {
      line(panel, "Kemungkinan penyebab berdasarkan pola");
      const list = node("ul");
      for (const code of codes) {
        const item = node("li");
        item.append(named(code), " · " + causes[code]);
        list.append(item);
      }
      panel.append(list);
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

  function drawChart(data = null, inconsistent = false) {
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
      if (inconsistent) caption.append(node("p", "Titik memakai pH dan HCO₃⁻ yang dimasukkan. Cek konsistensi dengan PaCO₂ terukur.", "agd-warning"));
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
    renderSummary(data, result, gap);
    drawChart(data, result.inconsistent);
    el("agd-empty").hidden = true;
    results.hidden = false;
    el("agd-result-title").focus();
  });

  drawChart();
})();
