"use strict";

const Electrolytes = (() => {
  const references = {
    naLow: ["Pedoman hiponatremia ESE/ERA/ESICM", "https://academic.oup.com/ejendo/article/170/3/G1/6668028"],
    naUpdate: ["Hyponatraemia treatment standard 2024", "https://academic.oup.com/ndt/article/39/10/1583/7713921"],
    naHigh: ["Yun dkk. Hipernatremia pada dewasa", "https://pmc.ncbi.nlm.nih.gov/articles/PMC10175862/"],
    naGlucose: ["Hillier dkk. Koreksi Na untuk hiperglikemia", "https://pubmed.ncbi.nlm.nih.gov/10225241/"],
    naCalc: ["MDCalc. Sodium Correction Rate", "https://www.mdcalc.com/calc/480/sodium-correction-rate-hyponatremia-hypernatremia"],
    kLow: ["AAFP. Gangguan kalium", "https://www.aafp.org/afp/2023/0100/potassium-disorders-hypokalemia-hyperkalemia"],
    ksr: ["BPOM. KSR 600 mg", "https://registrasiobat.pom.go.id/files/assesment-reports/01741676170.pdf"],
    kHigh: ["UK Kidney Association. Hiperkalemia di RS", "https://guidelines.ukkidney.org/hyperkalaemia/6-summary-of-clinical-practice-guideline-for-hyperkalaemia/6-2-section-ii-hospital/"],
    kMonitor: ["UKKA. Pemantauan K dan glukosa", "https://guidelines.ukkidney.org/hyperkalaemia/11-1-ii-hyperkalaemia-in-hospital/11-1-5-ii-hyperkalaemia-in-hospital-17-1-17-2/"],
    caLow: ["Society for Endocrinology. Hipokalsemia", "https://pubmed.ncbi.nlm.nih.gov/32022081/"],
    caHigh: ["Society for Endocrinology. Hiperkalsemia", "https://pmc.ncbi.nlm.nih.gov/articles/PMC5314807/"],
    caFluids: ["Endotext. Tata laksana hiperkalsemia", "https://www.ncbi.nlm.nih.gov/books/NBK279129/"],
    caDrug: ["DailyMed. Kalsium glukonat IV", "https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=16307c00-d0d5-4e05-821f-17b0c1a29fc9"],
    mgLow: ["NHS SPS. Hipomagnesemia", "https://sps.nhs.uk/articles/treating-acute-hypomagnesaemia-in-adults/"],
    mgHigh: ["Merck. Hipermagnesemia", "https://www.merckmanuals.com/professional/nephrology/electrolyte-disorders/hypermagnesemia"],
    pLow: ["NHS. Tata laksana hipofosfatemia", "https://rightdecisions.scot.nhs.uk/media/1540/hypophosphataemia-in-primary-and-secondary-care.pdf"],
    pHigh: ["KDIGO. CKD–MBD", "https://kdigo.org/guidelines/ckd-mbd/"]
  };
  const names = { na: "Natrium", k: "Kalium", ca: "Kalsium", mg: "Magnesium", p: "Fosfat" };
  const supports = { na: ["naLow", "naUpdate"], k: ["kLow", "ksr"], ca: ["caLow", "caDrug"], mg: ["mgLow"], p: ["pLow"] };
  const atomic = { ca: 40.078, mg: 24.305, p: 30.974 };
  const format = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 3, useGrouping: false });
  const f = value => format.format(value);

  function mmol(key, value, unit) {
    if (key === "na" || key === "k" || unit === "mmol/L") return value;
    return unit === "mEq/L" ? value / 2 : value * 10 / atomic[key];
  }

  function report(title, dose, rate, access, check, refs, extra = {}) {
    return { title, dose, rate, access, check, refs, ...extra };
  }

  function normal(key, value, unit) {
    return report(names[key] + " " + f(value) + " " + unit + " · dalam rentang acuan", "Koreksi khusus tidak ditunjukkan oleh angka ini.",
      "", "", "Ulang sesuai kondisi klinis.", supports[key]);
  }

  function renalStatus(d) {
    if (d.renal === "risk" || (d.egfr !== null && d.egfr < 30)) return "risk";
    if (d.renal === "stable" && d.egfr !== null && d.egfr < 60) return "risk";
    return d.renal;
  }

  function renalGate(d) {
    return renalStatus(d) === "stable" ? "" : renalStatus(d) === "risk" ?
      "Ada gangguan ginjal atau produksi urine rendah. Individualisasikan dosis dan monitoring." :
      "Konfirmasi fungsi ginjal dan produksi urine untuk menampilkan dosis standar.";
  }

  function sodium(d) {
    const n = d.na;
    const hypo = n < 135;
    const formulas = [];
    const coefficient = d.glucose >= 400 ? 2.4 : 1.6;
    const corrected = d.glucose > 100 ? n + coefficient * (d.glucose - 100) / 100 : n;
    const effectiveOsm = d.glucose == null ? null : 2 * n + d.glucose / 18;
    const tbw = d.weight && d.tbw ? d.weight * d.tbw : null;
    if (d.glucose > 100) {
      formulas.push("Na terkoreksi = " + f(n) + " + " + f(coefficient) + " × (" + f(d.glucose) +
        " − 100)/100 = " + f(corrected) + " mEq/L. Konvensi materi: 1,6 bila GDS <400; 2,4 bila ≥400 mg/dL.");
    }
    if (effectiveOsm !== null) {
      formulas.push("Osmolalitas efektif estimasi = 2 × " + f(n) + " + " + f(d.glucose) + "/18 = " +
        f(effectiveOsm) + " mOsm/kg. Ureum tidak dimasukkan.");
    }
    if (!hypo && n <= 145) {
      const r = normal("na", n, "mEq/L");
      r.formulas = formulas;
      if (corrected > 145) r.alert = "Na terkoreksi " + f(corrected) + " mEq/L. Tinjau hiperglikemia dan status cairan.";
      return r;
    }
    const title = (hypo ? "Hiponatremia" : "Hipernatremia") + " · Na " + f(n) + " mEq/L";
    if (tbw) formulas.push("Total air tubuh (TBW) = " + f(d.weight) + " × " + f(d.tbw) + " = " + f(tbw) + " L.");
    const refs = hypo ? ["naLow", "naUpdate", "naCalc"] : ["naHigh", "naCalc"];
    if (d.glucose > 100) refs.push("naGlucose");
    const glucoseNote = d.glucose > 100 ? ["Na terkoreksi glukosa " + f(corrected) + " mEq/L."] : [];
    const result = (dose, rate, access, check, alert = "", notes = []) =>
      report(title, dose, rate, access, check, refs, { alert, notes: [...glucoseNote, ...notes], formulas });
    const neuro = d.naSymptoms === "severe" || d.naSymptoms === "moderate";
    const glucoseConfounder = d.glucose >= 250;
    if (hypo) {
      const osmKnown = d.serumOsm != null;
      const osmLow = osmKnown && d.serumOsm < 275;
      const osmUncertain = osmKnown && !osmLow;
      const inferredLow = effectiveOsm !== null && effectiveOsm < 275 && corrected < 135;
      const confirmedOrLikely = osmLow || (!osmKnown && inferredLow);
      const requireReview = glucoseConfounder || (!osmLow && corrected >= 135) ||
        (osmUncertain && !inferredLow) || (!osmLow && effectiveOsm !== null && !inferredLow);
      const osmNote = osmLow ? "Osmolalitas serum " + f(d.serumOsm) + " mOsm/kg menunjukkan hiponatremia hipotonik." :
        osmUncertain ? "Osmolalitas total " + f(d.serumOsm) + " mOsm/kg. Tinjau ureum, osmole lain, dan kemungkinan artefak sebelum koreksi spesifik." :
          inferredLow ? "GDS dan Na mendukung hiponatremia hipotonik. Pertimbangkan osmolalitas terukur bila hasil meragukan." :
            "Bila osmolalitas belum ada, cek GDS segera. Verifikasi hiponatremia hipotonik bila hasil meragukan.";
      const monitor = ["Pantau diuresis. Koreksi K juga dapat menaikkan Na. Batas konservatif kenaikan Na ≤8 mEq/L dalam 24 jam."];
      if (tbw) {
        const target = Math.min(135, n + 5);
        formulas.push("Target awal simulasi = " + f(target) + " mEq/L. Defisit Na teoretis = " + f(tbw) +
          " × (" + f(target) + " − " + f(n) + ") = " + f(tbw * (target - n)) +
          " mEq. Angka ini tidak dipakai sebagai dosis infus.");
      }
      if (d.volume === "shock") return result("NaCl 0,9% atau kristaloid isotonik untuk resusitasi sesuai protokol syok.",
        "Titrasi terhadap perfusi.", "IV perifer paten atau akses resusitasi.", "Nilai hemodinamik segera dan ulang Na serial setelah resusitasi.",
        neuro ? "Syok dan gejala neurologis memerlukan penilaian simultan; pertimbangkan NaCl 3% bila gejala berat disebabkan hiponatremia hipotonik." :
          "Pemulihan volume dapat memicu diuresis air dan kenaikan Na cepat.", monitor);
      if (requireReview) return result("Tunda skema koreksi spesifik Na rendah sambil memeriksa penyebab.",
        "", "", "Cek GDS, osmolalitas serum dan ulang Na bila hasil tidak sesuai. Evaluasi segera bila gejala neurologis atau Na <120.",
        glucoseConfounder ? "Hiperglikemia bermakna. Gunakan jalur hiperglikemia/DKA–HHS bila sesuai." :
          "Na rendah belum tentu hipotonik. Bila hasil tidak selaras, periksa Na dengan ISE langsung dan tinjau penyebab.",
        [osmNote]);
      if (neuro && n >= 130) return result("Cari penyebab lain dari gejala neurologis pada Na 130–134 mEq/L.",
        "", "", "Evaluasi segera dan cek ulang Na/GDS. Pertimbangkan terapi hipertonik hanya bila gejala jelas terkait penurunan Na akut.",
        "Gejala neurologis memerlukan penilaian segera.", [osmNote]);
      if (neuro) {
        const smallBolus = d.weight !== null && d.weight < 60;
        const volume = smallBolus ? Math.round(2 * d.weight) : 150;
        if (tbw) {
          const perLiter = (513 - n) / (tbw + 1);
          formulas.push("Adrogué–Madias per 1 L NaCl 3% = (513 − " + f(n) + ")/(" + f(tbw) + " + 1) = " + f(perLiter) + " mEq/L.");
          formulas.push("Perkiraan untuk " + volume + " mL ≈ " + f(perLiter) + " × " + f(volume / 1000) +
            " = " + f(perLiter * volume / 1000) + " mEq/L. Respons aktual dapat berbeda.");
        }
        return result((confirmedOrLikely ? "" : "Jika hiponatremia hipotonik dinilai paling mungkin: ") +
          "NaCl 3% " + volume + " mL IV sebagai bolus awal" +
          (smallBolus ? " (2 mL/kg untuk BB kecil)." : " (regimen ESE)."),
          "Selama 20 menit (" + volume * 3 + " mL/jam untuk satu bolus). Target awal kenaikan sekitar 4–6 mEq/L.",
          "Vena perifer paten untuk bolus bila protokol mengizinkan. Pantau lokasi infus.",
          d.naSymptoms === "severe" ? "Cek Na dan gejala setelah 20 menit, sebelum bolus berikutnya. Pantau Na tiap 2–4 jam saat koreksi aktif." :
            "Cek Na pada jam ke-1, 6 dan 12 setelah satu bolus; lebih dini bila gejala memburuk.",
          d.naSymptoms === "severe" ? "Emergensi. Nilai respons sebelum mengulang bolus. Ambil sampel konfirmasi segera tanpa menunda penanganan emergensi." :
            "Gunakan bolus bila gejala sedang dinilai akibat hiponatremia.",
          [osmNote, ...monitor, "NaCl 3% kontinu memerlukan indikasi, titrasi dan monitoring khusus."]);
      }
      if (d.naSymptoms !== "none") return result("Pilih ada atau tidaknya gejala sebelum menentukan skema koreksi.",
        "", "", "Evaluasi segera bila gejala neurologis berat.", n < 120 ? "Na <120. Perlu evaluasi segera." : "");
      if (d.volume === "low") {
        const lowRate = d.weight ? d.weight * 0.5 : null;
        const highRate = d.weight || null;
        if (tbw) formulas.push("Adrogué–Madias per 1 L NaCl 0,9% = (154 − " + f(n) + ")/(" +
          f(tbw) + " + 1) = " + f((154 - n) / (tbw + 1)) + " mEq/L. Diuresis dapat mengubah respons.");
        return result("NaCl 0,9% IV untuk hipovolemia tanpa syok; titrasi terhadap volume, diuresis dan Na.",
          lowRate === null ? "Awal 0,5–1 mL/kg/jam. Isi BB untuk konversi." :
            f(lowRate) + "–" + f(highRate) + " mL/jam. Ekuivalen " + f(lowRate * 24) + "–" + f(highRate * 24) +
              " mL/24 jam bila laju tetap; sesuaikan sebelum 24 jam berdasarkan respons.",
          "IV perifer.", "Ulang Na 4–6 jam setelah mulai, atau lebih cepat bila urine mendadak meningkat.",
          n < 120 ? "Na <120. Perlu pemantauan ketat dan penilaian senior." : "", [osmNote, ...monitor]);
      }
      if (d.volume === "normal" && d.naCause === "oral") {
        if (n < 125) return result("Jangan mengandalkan kapsul garam sebagai koreksi tunggal pada Na <125.",
          "", "", "Ulang Na dan lakukan evaluasi klinis terpantau.", "Perlu keputusan terapi individual.", [osmNote]);
        const perCap = 500 / 58.44;
        if (!d.saltCaps || !d.saltTimes) return result("NaCl 500 mg per kapsul ≈ " + f(perCap) +
          " mEq Na. Masukkan jumlah kapsul dan frekuensi sesuai order untuk menghitung dosis harian.",
          "", "Oral bila mampu menelan.", "Ulang Na setelah perubahan terapi sesuai derajat dan risiko.", "", [osmNote]);
        const daily = d.saltCaps * d.saltTimes;
        formulas.push("Na/kapsul = 500 ÷ 58,44 = " + f(perCap) + " mEq. Na/hari = " + daily + " × " + f(perCap) + " ≈ " + f(daily * perCap) + " mEq.");
        return result("NaCl 500 mg: " + d.saltCaps + " kapsul × " + d.saltTimes + " kali/hari = " +
          f(daily * 0.5) + " g NaCl/hari (≈" + f(daily * perCap) + " mEq Na/hari).",
          "Dosis oral terbagi sesuai order.", "Oral.", "Ulang Na setelah terapi dimulai atau dosis berubah, sesuai derajat dan risiko.",
          "", [osmNote, "Hasil ini mengonversi dosis yang dimasukkan. Pada SIADH, restriksi cairan umumnya lini pertama; NaCl oral hanya pada pasien terpilih."]);
      }
      const guidance = d.volume === "unknown" ? "Isi status volume untuk memilih opsi cairan." :
        d.volume === "high" ? "Untuk kelebihan volume, tata laksana penyebab dan pertimbangkan pembatasan cairan." :
          d.naCause === "siad" ? "Jika SIADH, pertimbangkan restriksi cairan sebagai lini pertama. NaCl oral dipakai pada kasus terpilih." :
            "Pada euvolemia, evaluasi SIADH, obat, insufisiensi adrenal dan penyebab lain sebelum terapi spesifik.";
      return result(guidance, "", "", "Ulang Na sesuai derajat; pada koreksi aktif di RS sekitar 4–6 jam atau lebih dini sesuai kondisi.",
        n < 120 ? "Na <120. Evaluasi segera dan pantau ketat." : "", [osmNote]);
    }

    if (tbw) formulas.push("Defisit air ke Na 145 = " + f(tbw) + " × (" + f(n) + "/145 − 1) = " + f(tbw * (n / 145 - 1)) + " L. Belum memasukkan kehilangan berjalan.");
    if (d.volume === "shock") return result("Resusitasi awal dengan kristaloid isotonik (misalnya NaCl 0,9%).",
      "Titrasi terhadap perfusi, lalu hitung ulang kebutuhan air bebas.", "IV perifer yang paten atau akses resusitasi.", "Ulang Na dan nilai perfusi secara serial.",
      "Koreksi hipoperfusi terlebih dahulu.");
    if (glucoseConfounder || d.duration === "acute" || d.volume === "unknown" || d.volume === "high" || renalStatus(d) !== "stable" || d.naSymptoms !== "none") {
      return result("Tentukan kebutuhan air enteral atau D5W IV sesuai penyebab, diuresis, status volume dan fungsi ginjal.", "",
        "Air PO/NG bila aman. D5W umumnya dapat melalui IV perifer.", "Saat koreksi aktif, cek Na tiap 2–4 jam pada fase awal.",
        glucoseConfounder ? "Gunakan jalur hiperglikemia bila sesuai." : n > 155 || neuro ? "Hipernatremia berat atau bergejala. Evaluasi segera." :
          d.duration === "acute" ? "Hipernatremia akut, khususnya akibat beban Na, memerlukan target tersendiri." :
            "Lengkapi status volume, gejala, dan fungsi ginjal untuk estimasi laju standar.");
    }
    if (!tbw) return result("Air PO/NG bila aman, atau D5W IV setelah volume sirkulasi adekuat.", "Isi BB dan faktor TBW untuk estimasi laju.",
      "D5W umumnya dapat melalui IV perifer.", "Cek Na tiap 2–4 jam pada koreksi awal.");
    const target = Math.max(145, n - 8);
    const liters = tbw * (n / target - 1);
    let hours = 24;
    if (n - target < 8) hours = Math.max(6, (n - target) * 3);
    formulas.push("Air untuk target Na " + f(target) + " = " + f(tbw) + " × (" + f(n) + "/" + f(target) + " − 1) = " + f(liters) + " L.");
    formulas.push("Estimasi laju = " + f(liters * 1000) + " mL ÷ " + f(hours) + " jam = " + f(liters * 1000 / hours) + " mL/jam.");
    return result("Air PO/NG bila aman atau D5W IV. Perkiraan awal " + f(liters * 1000) + " mL menuju Na " + f(target) + " mEq/L.",
      "Sekitar " + f(liters * 1000 / hours) + " mL/jam selama " + f(hours) + " jam, lalu titrasi dengan Na serial. Rencana konservatif sekitar ≤0,5 mEq/L/jam dan ≤10–12 mEq/L/24 jam.",
      "D5W melalui IV perifer.", "Ulang Na tiap 2–4 jam pada awal koreksi.", n > 155 ? "Na >155 memerlukan evaluasi segera dan pemantauan ketat." : "",
      ["Laju hanya untuk air bebas, tanpa memperhitungkan kehilangan berjalan. Bila masih hipovolemik, nilai kebutuhan penggantian volume terpisah."]);
  }

  function potassium(d) {
    const k = d.k;
    if (k >= 3.5 && k < 5.5) return normal("k", k, "mEq/L");
    if (k >= 5.5) {
      const severe = k >= 6.5;
      const moderate = k >= 6;
      const refs = ["kHigh", "kMonitor"];
      const notes = ["Hentikan sumber K. Evaluasi hemolisis bila dicurigai sambil menghindari penundaan terapi pada kondisi gawat.",
        "Pertimbangkan eliminasi K dan konsultasi dialisis bila indikasi."];
      let dose = "Ulang K dari sampel yang baik, evaluasi obat dan penyebab.";
      if (moderate || d.ecg === "abnormal") {
        dose = d.ecg === "abnormal" ? "Perubahan EKG akibat K: UKKA memakai Ca glukonat 10% 30 mL IV selama 10 menit di luar peri-arrest; ikuti protokol RS." :
          "EKG segera. Ca IV diindikasikan bila ada perubahan EKG akibat hiperkalemia.";
        if (severe || moderate) {
          notes.push(d.glucose === null ? "Cek GDS sebelum insulin–glukosa. Untuk K ≥6,5, jalankan protokol emergensi." :
            (severe ? "UKKA: " : "Pertimbangkan sesuai protokol: ") +
              "insulin regular 10 U IV dengan glukosa 25 g selama 15–30 menit. " +
              (d.glucose < 126 ? "GDS <126 mg/dL: UKKA menambahkan D10% 50 mL/jam × 5 jam." : ""));
          notes.push("Jika insulin diberikan, monitor glukosa mulai sebelum terapi dan secara serial hingga 6 jam.");
        }
      }
      return report("Hiperkalemia " + (severe ? "berat" : moderate ? "sedang" : "ringan") + " · K " + f(k) + " mEq/L",
        dose, "", moderate || d.ecg === "abnormal" ? "IV paten dan monitor jantung; gunakan protokol resusitasi bila peri-arrest." : "",
        moderate || d.ecg === "abnormal" ? "K pada jam ke-1, 2, 4, 6 dan 24 setelah terapi." : "Ulang K sesuai risiko, lebih dini jika AKI atau kenaikan cepat.",
        refs, { alert: severe || d.ecg === "abnormal" ? "Emergensi hiperkalemia. Aktifkan protokol RS." : moderate ? "Perlu evaluasi segera dan EKG." : "", notes });
    }
    const severe = k <= 2.5 || d.kSymptoms === "severe" || d.ecg === "abnormal";
    const title = "Hipokalemia " + (severe ? "berat / bergejala" : k < 3 ? "sedang" : "ringan") + " · K " + f(k) + " mEq/L";
    const refs = supports.k;
    const notes = ["Periksa Mg dan koreksi defisitnya bila ada. Jangan berikan KCl sebagai IV push."];
    const gate = renalGate(d);
    const urgent = severe ? "Evaluasi segera dengan EKG/telemetri, terutama bila aritmia, paralisis, atau instabilitas." : "";
    if (gate || d.kSymptoms === "unknown" || (!severe && d.oral === "unknown")) {
      return report(title, severe ? "Pertimbangkan KCl IV dengan pemantauan." : "KCl oral bila stabil dan mampu menelan; IV bila oral tidak memungkinkan.",
        "", "", severe ? "K tiap 2–4 jam saat koreksi aktif dan sebelum dosis berulang." : "Tentukan waktu ulang berdasarkan risiko.",
        refs, { alert: [urgent, gate || "Lengkapi gejala dan toleransi oral."].filter(Boolean).join(" "), notes });
    }
    if (!severe && d.oral === "yes" && d.kDose === "auto") {
      return report(title, "KSR 600 mg/tablet (8 mEq). Skema oral penggantian: 2 tablet 3×/hari = 48 mEq/hari, dibagi 16 mEq/dosis.",
        "Contoh 1 tablet 3×/hari = 24 mEq/hari; pilih dosis berdasarkan defisit, kehilangan berjalan, fungsi ginjal dan etiket/protokol.", "Oral.",
        "Ulang K sekitar 24 jam bila stabil; lebih awal bila K <3, kehilangan berlanjut, atau risiko aritmia.",
        refs, { notes, formulas: ["KSR 600 mg ≈ 8 mEq. 2 × 3 × 8 = 48 mEq/hari."] });
    }
    const dose = d.kDose === "auto" ? 25 : Number(d.kDose);
    const volume = d.kVolume ?? 500;
    const concentration = dose * 1000 / volume;
    const peripheralLimit = d.kPermits80 ? 80 : 40;
    const requiresCentral = concentration > peripheralLimit || d.kRate > 10;
    const blocked = concentration > 120 || (requiresCentral && d.access !== "central");
    const rate = d.kRate * volume / dose;
    const hours = dose / d.kRate;
    if (blocked) return report(title, "KCl " + dose + " mEq dalam volume akhir NaCl 0,9% " + f(volume) + " mL = " + f(concentration) + " mEq/L.",
      "Laju tidak ditampilkan untuk kombinasi ini.", concentration > 120 ? "Konsentrasi melebihi batas kalkulator 120 mEq/L." :
        "Perlu akses sentral, atau encerkan ke ≥" + f(dose * 1000 / peripheralLimit) + " mL dengan laju K ≤10 mEq/jam bila cairan dapat ditoleransi.",
      "K 2–4 jam selama koreksi berat dan sebelum dosis berikutnya.", refs, { alert: [urgent, "Periksa konsentrasi, akses, dan protokol RS."].filter(Boolean).join(" "), notes });
    return report(title, "KCl " + dose + " mEq dalam volume akhir NaCl 0,9% " + f(volume) + " mL.",
      f(d.kRate) + " mEq/jam = " + f(rate) + " mL/jam selama " + f(hours) + " jam melalui pompa.",
      d.access === "central" ? "Vena sentral. Telemetri, terutama pada laju >10 mEq/jam." :
        "IV perifer bila paten dan protokol mengizinkan " + f(concentration) + " mEq/L. Pantau nyeri/flebitis.",
      "K tiap 2–4 jam saat koreksi berat; cek sebelum dosis berikutnya.", refs, { alert: urgent, notes,
        formulas: ["Konsentrasi = " + dose + " ÷ " + f(volume / 1000) + " = " + f(concentration) + " mEq/L.",
          "Laju pompa = " + f(d.kRate) + " × " + f(volume) + " ÷ " + dose + " = " + f(rate) + " mL/jam."] });
  }

  function calcium(d) {
    const total = d.caType === "total";
    const raw = mmol("ca", d.ca, d.caUnit);
    const corrected = total && d.albumin !== null ? raw + 0.02 * (40 - 10 * d.albumin) : raw;
    const value = d.caCritical ? raw : corrected;
    const refs = ["caLow", "caDrug", "caHigh"];
    const formulas = ["Ca " + (total ? "total" : "ionisasi") + " = " + f(raw) + " mmol/L (" + f(raw * 2) + " mEq/L)."];
    if (total && d.albumin !== null && !d.caCritical) formulas.push("Estimasi Ca terkoreksi = " + f(raw) + " + 0,02 × (40 − " +
      f(d.albumin * 10) + ") = " + f(corrected) + " mmol/L.");
    const severeSymptoms = d.caSymptoms === "severe";
    const unconfirmed = total && (d.albumin === null || d.caCritical);
    const low = value < (total ? 2.12 : 1.16);
    const high = value > (total ? 2.62 : 1.31);
    const title = (low ? "Hipokalsemia" : high ? "Hiperkalsemia" : "Kalsium") + " · " + f(value) + " mmol/L " + (total ? "total" : "ionisasi");
    if (!low && !high && !severeSymptoms && !unconfirmed) return { ...normal("ca", value, "mmol/L"), formulas };
    if (unconfirmed || (!low && severeSymptoms && !high)) {
      return report(title, "Ukur Ca ionisasi untuk keputusan koreksi, terutama pada keadaan kritis, gangguan pH atau albumin abnormal.",
        "", "", "Periksa sekarang bila simptomatik, serta EKG dan Mg.", refs,
        { alert: severeSymptoms || raw < 1.9 || raw > 3.5 ? "Penilaian segera. Jangan tunda tata laksana emergensi sambil menunggu konfirmasi." : "", formulas });
    }
    if (high) {
      const urgent = severeSymptoms || (total && value >= 3.5);
      const standard = total && value >= 3 && d.caVolume === "depleted" && !renalGate(d);
      return report(title, "Bila deplesi volume, gunakan NaCl 0,9%. Pertimbangkan terapi penurun Ca sesuai penyebab.",
        standard ? "Awal 200–300 mL/jam bila toleransi cairan adekuat. Titrasi terhadap volume, diuresis dan respons." :
          "Individualisasikan cairan berdasarkan perfusi, fungsi jantung dan ginjal.", "NaCl 0,9% melalui perifer.",
        urgent ? "Ulang Ca sekitar 4–6 jam setelah terapi akut, serta pantau diuresis dan fungsi ginjal." : "Monitor Ca serial sesuai derajat dan intervensi.",
        [...refs, "caFluids"], { alert: urgent ? "Hiperkalsemia berat/bergejala. Evaluasi dan tatalaksana segera." : "", formulas });
    }
    if (severeSymptoms || value < (total ? 1.9 : 1)) {
      return report(title, "Ca glukonat 10% 10 mL (1 g garam) IV dengan D5W; contoh volume akhir 100 mL.",
        "Selama 10 menit (600 mL/jam untuk volume akhir 100 mL) dengan monitor EKG. Evaluasi sebelum mengulang.",
        "Vena perifer paten atau sentral. Pantau ekstravasasi; Ca klorida memerlukan sentral pada penggunaan rutin.",
        "Nilai respons segera; pada dosis intermiten, cek Ca tiap 4–6 jam, lebih cepat bila gejala menetap.",
        refs, { alert: "Hipokalsemia berat/bergejala. Koreksi dalam pengawasan klinis.", formulas, notes: ["Periksa Mg. Gunakan Ca ionisasi untuk titrasi pada kondisi kritis."] });
    }
    return report(title, d.caSymptoms === "none" && !renalGate(d) ? "Pertimbangkan Ca elemental oral sekitar 1 g/hari, dibagi dalam beberapa dosis dan sesuaikan etiologi." :
      "Evaluasi gejala, Mg, fungsi ginjal dan penyebab sebelum menetapkan dosis oral.", "", "Oral bila stabil.",
      "Ulang Ca sesuai kondisi, dalam 24 jam bila dirawat dan baru memulai koreksi.", refs, { formulas });
  }

  function magnesium(d) {
    const value = mmol("mg", d.mg, d.mgUnit);
    if (value >= 0.7 && value <= 1.05) return normal("mg", value, "mmol/L");
    const low = value < 0.7;
    const title = (low ? "Hipomagnesemia" : "Hipermagnesemia") + " · Mg " + f(value) + " mmol/L";
    const formulas = ["Mg " + f(value) + " mmol/L = " + f(value * 2) + " mEq/L."];
    if (!low) {
      const toxic = d.mgSymptoms === "severe" || value >= 5;
      return report(title, toxic ? "Hentikan Mg, dukung ventilasi/sirkulasi. Pertimbangkan Ca glukonat 10% 10–20 mL IV untuk toksisitas dan evaluasi dialisis." :
        "Hentikan sumber Mg dan evaluasi fungsi ginjal.", toxic ? "Kelola sesuai protokol toksisitas dengan monitor jantung." : "",
        toxic ? "Ca glukonat melalui IV paten dengan pengawasan ekstravasasi." : "", "Mg, Ca, fungsi ginjal, EKG dan refleks/napas secara serial.",
        ["mgHigh"], { alert: toxic ? "Dugaan toksisitas Mg berat. Tangani segera." : "", formulas });
    }
    const severe = d.mgSymptoms === "severe" || value < 0.5;
    const gate = renalGate(d);
    if (gate || d.mgSymptoms === "unknown" || (!severe && d.oral === "unknown")) {
      return report(title, severe ? "Evaluasi kebutuhan MgSO₄ IV segera." : "Pilih magnesium oral bila stabil dan toleran.",
        "", "", "Cek Mg setelah dosis IV dan sebelum pengulangan.", ["mgLow"],
        { alert: gate || "Tentukan gejala dan toleransi oral.", formulas });
    }
    if (severe || d.oral === "no") {
      return report(title, severe ? "MgSO₄ 5 g IV (≈20 mmol Mg), contoh volume akhir 250 mL NaCl 0,9% atau D5W." :
        "MgSO₄ 2 g IV (≈8 mmol Mg), contoh volume akhir 100 mL NaCl 0,9% atau D5W.",
        severe ? "250 mL selama 5 jam (50 mL/jam, 1 g/jam)." :
          "100 mL selama 2 jam (50 mL/jam, 1 g/jam).",
        "IV perifer paten. Gunakan pompa, monitor TD, dan EKG bila simptomatik.",
        "Cek Mg setelah setiap dosis IV sebelum mengulang; cek K, Ca, fungsi ginjal.",
        ["mgLow"], { alert: severe ? "Bila ada torsades atau instabilitas, gunakan protokol resusitasi." : "", formulas });
    }
    return report(title, "Magnesium oral 10–24 mmol Mg/hari dalam dosis terbagi sesuai toleransi dan etiket.",
      "", "Oral.", "NHS SPS: ulang Mg sekitar 7 hari setelah mulai oral, lebih dini sesuai kondisi rawat inap.",
      ["mgLow"], { formulas });
  }

  function phosphate(d) {
    const value = mmol("p", d.p, d.pUnit);
    if (value >= 0.8 && value <= 1.45) return normal("p", value, "mmol/L");
    const low = value < 0.8;
    const title = (low ? "Hipofosfatemia" : "Hiperfosfatemia") + " · " + f(value) + " mmol/L";
    const formulas = ["Fosfat " + f(value) + " mmol/L ≈ " + f(value * 3.0974) + " mg/dL sebagai fosfor."];
    if (!low) return report(title, "Hentikan tambahan fosfat, nilai AKI/CKD dan penyebab akut. Pengikat fosfat dipertimbangkan pada CKD dengan fosfat meningkat persisten; evaluasi dialisis bila indikasi.",
      "", "", "Ulang fosfat, Ca dan fungsi ginjal sesuai derajat dan kondisi.", ["pHigh"],
      { alert: value >= 2 ? "Fosfat tinggi nyata. Evaluasi segera bila AKI, tumor lisis, atau hipokalsemia simptomatik." : "", formulas });
    const severe = value < 0.3 || d.pSymptoms === "severe";
    const gate = renalGate(d);
    if (gate || d.pSymptoms === "unknown" || (!severe && d.oral === "unknown")) {
      return report(title, severe ? "Evaluasi penggantian fosfat IV." : "Pertimbangkan fosfat oral bila stabil dan mampu menelan.",
        "", "", "Ulang fosfat, Ca, K dan kreatinin sesuai derajat.", ["pLow"], { alert: gate || "Tentukan gejala dan toleransi oral.", formulas });
    }
    if (severe || (value < 0.6 && d.oral === "no")) {
      const caution = d.k === null || d.ca === null || d.caType !== "ionized" ?
        "Pastikan K dan Ca ionisasi terbaru sebelum penggantian IV." : mmol("ca", d.ca, d.caUnit) < 1.16 ?
          "Ca ionisasi rendah. Tinjau risiko hipokalsemia sebelum fosfat IV." : "";
      if (caution || !d.pProduct) return report(title, "Verifikasi sediaan fosfat IV yang tersedia dan konfirmasi kebutuhan bersama tim klinis/farmasi.",
        "", "", "Pantau fosfat, Ca, K dan fungsi ginjal.", ["pLow"], { alert: caution || "Skema numerik ini khusus natrium gliserofosfat yang dikonfirmasi tersedia.", formulas });
      return report(title, "Natrium gliserofosfat 20 mmol fosfat dalam D5W volume akhir 500 mL.",
        "Selama 12 jam, sekitar 41,7 mL/jam.", "Perifer bila protokol dan etiket sediaan mengizinkan pengenceran ini. Jalur terpisah dari Ca.",
        "Cek fosfat, Ca, K dan fungsi ginjal setelah 12 jam/sebelum dosis berikutnya.",
        ["pLow"], { alert: severe ? "Hipofosfatemia berat/bergejala. Pantau ketat." : "", formulas });
    }
    return report(title, d.oral === "yes" ? "Fosfat oral sesuai kandungan sediaan dan protokol. Pertimbangkan beban Na/K dari produk." :
      "Nilai ulang kebutuhan penggantian dan rute bersama farmasi bila oral tidak memungkinkan.", "", d.oral === "yes" ? "Oral." : "",
      "Cek ulang fosfat, Ca, K dan fungsi ginjal sekitar 12–24 jam saat dirawat atau sesuai protokol.", ["pLow"], { formulas });
  }

  return { names, references, mmol, f, calculate: (key, data) => ({ na: sodium, k: potassium, ca: calcium, mg: magnesium, p: phosphate })[key](data) };
})();

if (typeof module !== "undefined") module.exports = Electrolytes;
