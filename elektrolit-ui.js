"use strict";

(() => {
  const { names, references, mmol, f, calculate } = Electrolytes;
  const byId = id => document.getElementById("el-" + id);
  const keys = Object.keys(names);
  const form = byId("form");
  const context = byId("context");
  let state = {};
  let shown = "";
  let explicitFocus = false;
  const pending = ["unknown", "Belum dinilai"];
  const consent = [pending, ["no", "Tidak"], ["yes", "Ya"]];
  const select = (key, label, options) => ({ key, label, options });
  const number = (key, label, placeholder, min, max) => ({ key, label, placeholder, min, max });
  const symptom = (key, label, severe) => select(key, label, [pending, ["none", "Tidak ada"], ["severe", severe]]);
  const oral = select("oral", "Bisa minum obat/air dengan aman?", consent);
  const renal = select("renal", "Fungsi ginjal dan urine", [pending,
    ["stable", "Aman: fungsi ginjal stabil, diuresis adekuat"], ["risk", "AKI / CKD / oliguria / dialisis"]]);
  const glucose = number("glucose", "GDS (mg/dL)", "Opsional", 1, 2500);
  const weight = number("weight", "Berat badan (kg)", "Opsional", 20, 300);
  const calciumType = select("caType", "Jenis kalsium", [["total", "Total"], ["ionized", "Ionisasi"]]);
  const access = select("access", "Akses vena untuk KCl", [["peripheral", "Perifer / belum ada sentral"], ["central", "Sentral terkonfirmasi"]]);

  function parse(value) {
    const raw = value.trim();
    if (!raw) return null;
    return /^\d+(?:[.,]\d+)?$/.test(raw) ? Number(raw.replace(",", ".")) : NaN;
  }

  function unit(key) {
    return ["na", "k"].includes(key) ? "mEq/L" : byId(key + "-unit").value;
  }

  function fields(key) {
    const raw = parse(byId(key).value);
    const value = raw === null || !Number.isFinite(raw) ? null : mmol(key, raw, unit(key));
    if (key === "na") {
      const low = value === null || value < 135;
      const euvolemia = state.volume === "normal";
      return [glucose, weight,
        select("naSymptoms", "Gejala terkait Na", [pending, ["none", "Tidak ada"],
          ["moderate", "Sedang: mual tanpa muntah, bingung, nyeri kepala"],
          ["severe", "Berat: kejang, koma, somnolen berat, muntah atau distres kardiorespirasi"]]),
        select("volume", "Status volume", [pending, ["low", "Hipovolemia tanpa syok"], ["normal", "Euvolemia"],
          ["high", "Hipervolemia"], ["shock", "Syok / hipoperfusi"]]),
        ...(low ? [number("serumOsm", "Osmolalitas serum (mOsm/kg)", "Opsional", 150, 500)] : []),
        ...(low && euvolemia ? [select("naCause", "Konteks euvolemia", [pending, ["siad", "SIADH diketahui / dicurigai"],
          ["oral", "NaCl oral sudah diindikasikan / diresepkan"]])] : []),
        ...(low && euvolemia && state.naCause === "oral" ? [
          select("saltCaps", "NaCl 500 mg · kapsul per dosis", [["0", "Pilih"], ["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"]]),
          select("saltTimes", "Frekuensi per hari", [["0", "Pilih"], ["1", "1 kali"], ["2", "2 kali"], ["3", "3 kali"], ["4", "4 kali"]])] : []),
        ...(value !== null && value > 145 ? [select("duration", "Durasi hipernatremia", [pending, ["acute", "<48 jam"], ["chronic", "≥48 jam"]]), renal] : []),
        select("tbw", "Faktor total air tubuh", [["none", "Belum dipilih"], ["0.6", "0,60 · laki-laki dewasa"],
          ["0.5", "0,50 · perempuan dewasa / laki-laki lansia atau deplesi air"],
          ["0.45", "0,45 · perempuan lansia"], ["0.4", "0,40 · perempuan dengan deplesi air"]])];
    }
    if (key === "k") {
      const ecg = select("ecg", "EKG", [pending, ["normal", "Tanpa perubahan terkait K"], ["abnormal", "Ada perubahan yang sesuai gangguan K"]]);
      if (value !== null && value >= 5.5) return [ecg, glucose, renal];
      return [symptom("kSymptoms", "Gejala hipokalemia", "Aritmia, paralisis, atau kelemahan berat"), ecg, oral, renal,
        select("kDose", "Sediaan / dosis IV KCl", [["auto", "Otomatis: oral bila sesuai, IV mulai 25 mEq"], ["25", "KCl 25 mEq"], ["50", "KCl 50 mEq"]]),
        number("kVolume", "Volume akhir NaCl 0,9% (mL)", "500", 100, 3000),
        select("kRate", "Laju KCl yang dinilai", [["10", "10 mEq/jam"], ["5", "5 mEq/jam"], ["20", "20 mEq/jam"]]), access,
        select("kPermits80", "Batas konsentrasi perifer", [["no", "40 mEq/L · batas konservatif"], ["yes", "80 mEq/L · protokol RS mengizinkan"]])];
    }
    if (key === "ca") return [calciumType, number("albumin", "Albumin (g/dL) untuk Ca total", "Opsional", 0.1, 10),
      symptom("caSymptoms", "Gejala gangguan kalsium", "Tetani, kejang, aritmia, laringospasme atau penurunan kesadaran"),
      select("caCritical", "Kritis / pH berubah bermakna?", [["no", "Tidak"], ["yes", "Ya · utamakan Ca ionisasi"]]), renal,
      ...(value !== null && value >= 2.5 ? [select("caVolume", "Status volume untuk hiperkalsemia", [pending,
        ["depleted", "Deplesi volume tanpa risiko overload"], ["other", "Euvolemia / risiko overload"]])] : [])];
    if (key === "mg") return [symptom("mgSymptoms", "Gejala gangguan magnesium", "Aritmia, kejang, tetani, hiporefleksia atau depresi napas"), oral, renal];
    return [symptom("pSymptoms", "Gejala hipofosfatemia", "Kelemahan berat, gagal napas, atau disfungsi jantung"), oral, renal, calciumType,
      select("pProduct", "Natrium gliserofosfat IV tersedia?", [["no", "Belum dikonfirmasi"], ["yes", "Ya, sediaan dan protokol terverifikasi"]])];
  }

  function node(tag, text) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    return element;
  }

  function drawContext() {
    const config = fields(byId("focus").value);
    const signature = config.map(item => item.key).join(" ");
    if (signature === shown) return;
    shown = signature;
    context.replaceChildren();
    for (const item of config) {
      const field = node("div");
      field.className = "field";
      const input = node(item.options ? "select" : "input");
      input.id = "ctx-" + item.key;
      const label = node("label", item.label);
      label.htmlFor = input.id;
      if (item.options) {
        for (const [value, title] of item.options) input.add(new Option(title, value));
      } else {
        input.inputMode = "decimal";
        input.placeholder = item.placeholder;
      }
      if (item.key in state) input.value = state[item.key];
      input.addEventListener("input", () => { state[item.key] = input.value; });
      field.append(label, input);
      context.append(field);
    }
  }

  function clear() {
    byId("error").hidden = true;
    byId("content").hidden = true;
    byId("empty").hidden = false;
    form.querySelectorAll("[aria-invalid]").forEach(element => element.removeAttribute("aria-invalid"));
  }

  function invalid(input, message) {
    byId("error").textContent = message;
    byId("error").hidden = false;
    input.setAttribute("aria-invalid", "true");
    const panel = input.closest("details");
    if (panel) panel.open = true;
    input.focus();
  }

  function render(r, data) {
    byId("empty").hidden = true;
    byId("content").hidden = false;
    byId("diagnosis").textContent = r.title;
    byId("alert").textContent = r.alert || "";
    byId("alert").hidden = !r.alert;
    const plan = byId("plan");
    plan.replaceChildren();
    for (const [label, content] of [["Dosis dan cairan", r.dose], ["Laju", r.rate], ["Akses", r.access], ["Evaluasi ulang", r.check]]) {
      if (!content) continue;
      const entry = node("div");
      entry.append(node("dt", label), node("dd", content));
      plan.append(entry);
    }
    const calculation = byId("calculation");
    calculation.open = false;
    calculation.hidden = !r.formulas?.length;
    byId("formulas").replaceChildren(...(r.formulas || []).map(text => node("p", text)));
    const notes = [...(r.notes || [])];
    const kidney = [["Ureum", data.urea, "mg/dL"], ["Cr", data.cr, "mg/dL"], ["eGFR", data.egfr, "mL/menit/1,73 m²"]]
      .filter(entry => entry[1] !== null).map(([label, value, unit]) => label + " " + f(value) + " " + unit);
    if (kidney.length) notes.push("Data ginjal: " + kidney.join(" · "));
    byId("notes").replaceChildren(...notes.map(text => node("p", text)));
    const source = byId("source");
    source.replaceChildren();
    r.refs.forEach((ref, index) => {
      if (index) source.append(" · ");
      const [name, url] = references[ref];
      const link = node("a", name);
      link.href = url;
      source.append(link);
    });
    byId("result-title").focus();
  }

  form.addEventListener("input", event => {
    clear();
    const field = event.target.id.replace("el-", "");
    if (field === "focus") explicitFocus = true;
    if (keys.includes(field) && !explicitFocus && !byId(byId("focus").value).value.trim()) byId("focus").value = field;
    drawContext();
  });

  form.addEventListener("reset", () => {
    state = {};
    shown = "";
    explicitFocus = false;
    clear();
    queueMicrotask(drawContext);
  });

  form.addEventListener("submit", event => {
    event.preventDefault();
    clear();
    const key = byId("focus").value;
    const data = { glucose: null, weight: null, tbw: null, renal: "unknown", caType: "total", albumin: null,
      naSymptoms: "unknown", serumOsm: null, duration: "unknown", oral: "unknown", ecg: "unknown",
      kDose: "auto", kVolume: null, kRate: 10, kPermits80: false, access: "peripheral" };
    const labBounds = { na: [80, 225], k: [0.5, 15], ca: [0.1, 10], mg: [0.05, 12], p: [0.05, 15] };
    for (const lab of keys) {
      const input = byId(lab);
      const value = parse(input.value);
      data[lab] = value;
      data[lab + "Unit"] = unit(lab);
      if (value === null && lab !== key) continue;
      const converted = mmol(lab, value, unit(lab));
      const [min, max] = labBounds[lab];
      if (value === null || !Number.isFinite(converted) || converted < min || converted > max) {
        return invalid(input, "Periksa angka dan satuan " + names[lab].toLowerCase() + ".");
      }
    }
    for (const [field, max] of [["urea", 1500], ["cr", 50], ["egfr", 250]]) {
      const input = byId(field);
      const value = parse(input.value);
      if (value !== null && (!Number.isFinite(value) || value <= 0 || value > max)) {
        return invalid(input, "Periksa angka dan satuan pada data ginjal.");
      }
      data[field] = value;
    }
    for (const field of fields(key)) {
      const input = document.getElementById("ctx-" + field.key);
      const value = field.options ? input.value : parse(input.value);
      if (!field.options && value !== null && (!Number.isFinite(value) || value < field.min || value > field.max)) {
        return invalid(input, "Periksa nilai " + field.label + ".");
      }
      data[field.key] = value;
    }
    data.kRate = Number(data.kRate);
    data.saltCaps = Number(data.saltCaps || 0);
    data.saltTimes = Number(data.saltTimes || 0);
    if (data.tbw === "none") data.tbw = null;
    else if (data.tbw !== null) data.tbw = Number(data.tbw);
    for (const flag of ["kPermits80", "caCritical", "pProduct"]) data[flag] = data[flag] === "yes";
    render(calculate(key, data), data);
  });

  drawContext();
})();
