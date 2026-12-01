"use strict";

const { drugs, referenceWeights, parseDecimal, preparation, rate } = Drip;
const byId = id => document.getElementById(id);
const form = byId("calculator");
const drugField = byId("drug");
const stockField = byId("stock");
const countField = byId("count");
const volumeField = byId("volume");
const doseField = byId("dose");
const weightField = byId("weight");
const ntgConfirmed = byId("ntg-confirmed");
const formatNumber = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 6 });
const formatScientific = new Intl.NumberFormat("id-ID", {
  notation: "scientific", maximumFractionDigits: 5
});
const number = value => {
  const magnitude = Math.abs(value);
  return (magnitude > 0 && (magnitude < 0.000001 || magnitude >= 1e9) ?
    formatScientific : formatNumber).format(value);
};
const referencePreps = {
  vascon: "4 mg / 50 cc",
  dobu: "250 mg / 50 cc",
  dopa: "200 mg / 50 cc",
  perdipine: "10 mg / 50 cc",
  ntg: "10 mg / 10 cc tanpa pengenceran"
};

function fillTable(drug, prepared, result, dose, weight) {
  const table = byId("reference-table");
  const caption = document.createElement("caption");
  caption.textContent = prepared.error ? prepared.error :
    `Perhitungan untuk konsentrasi yang dipilih (${number(prepared.concentration)} mcg/cc).`;
  const headings = drug.undiluted ? ["Dosis (mcg/menit)", "Dosis (mcg/jam)", "Laju (cc/jam)"] :
    ["Dosis (mcg/kgBB/menit)", ...referenceWeights.map(kg => `${kg} kg`)];
  const head = document.createElement("thead");
  const header = head.insertRow();
  for (const text of headings) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = text;
    header.append(th);
  }
  const body = document.createElement("tbody");
  for (const referenceDose of drug.doses) {
    const row = body.insertRow();
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = number(referenceDose);
    row.append(th);
    if (drug.undiluted) {
      row.insertCell().textContent = number(referenceDose * 60);
    }
    for (const kg of drug.undiluted ? [null] : referenceWeights) {
      const cell = row.insertCell();
      const rowRate = rate(drug, prepared.concentration, referenceDose, kg);
      cell.textContent = rowRate ? number(rowRate.mlHour) : "—";
      if (result && referenceDose === dose && (drug.undiluted || kg === weight)) {
        cell.className = "match";
        cell.setAttribute("aria-label", `Sesuai input, ${cell.textContent} cc/jam`);
      }
    }
  }
  table.replaceChildren(caption, head, body);
}

function update() {
  const drug = drugs[drugField.value];
  const stock = drug.stock[Number(stockField.value)];
  const count = countField.valueAsNumber;
  const prepared = preparation(drug, stock, count, Number(volumeField.value));
  const dose = parseDecimal(doseField.value);
  const weight = parseDecimal(weightField.value);
  const weightPresent = weightField.value.trim() !== "";
  const dosePresent = doseField.value.trim() !== "";
  const badDose = dosePresent && (!Number.isFinite(dose) || dose < drug.min || dose > drug.max);
  const badWeight = !drug.undiluted && weightPresent && (!Number.isFinite(weight) || weight <= 0);
  doseField.setAttribute("aria-invalid", String(badDose));
  weightField.setAttribute("aria-invalid", String(badWeight));

  if (drug.undiluted) {
    byId("undiluted-volume").value = prepared.error ? "—" : `${number(prepared.finalMl)} cc`;
  }

  let message = prepared.error || "";
  if (!message && badDose) message = "Masukkan dosis numerik dalam rentang tabel yang ditampilkan.";
  if (!message && badWeight) message = "Berat badan harus lebih besar dari 0 kg.";
  if (!message && drug.undiluted && !ntgConfirmed.checked) {
    message = "Konfirmasi etiket NTG dan protokol untuk menghitung laju tanpa pengenceran.";
  }
  if (!message && (!dosePresent || (!drug.undiluted && !weightPresent))) {
    if (!dosePresent && !drug.undiluted && !weightPresent) {
      message = "Masukkan dosis dan berat badan.";
    } else {
      message = dosePresent ? "Masukkan berat badan." : "Masukkan dosis.";
    }
  }

  const result = message ? null : rate(drug, prepared.concentration, dose, weight);
  byId("rate-hour").value = result ? number(result.mlHour) : "—";
  byId("status").textContent = message || (result ? "" : "Periksa kembali angka yang dimasukkan.");
  byId("status").hidden = Boolean(result);
  byId("total").textContent = prepared.error ? "—" : `${number(prepared.totalMg)} mg`;
  byId("stock-volume").textContent = prepared.error ? "—" : `${number(prepared.stockMl)} cc`;
  byId("diluent").textContent = prepared.error ? "—" : `${number(prepared.diluentMl)} cc`;
  byId("concentration").textContent = prepared.error ? "—" : `${number(prepared.concentration)} mcg/cc`;
  byId("absolute-dose").textContent = result ?
    `${number(result.mcgMinute)} mcg/menit · ${number(result.mgHour)} mg/jam` : "—";
  byId("nicardipine-alert").hidden = !(drugField.value === "perdipine" && result && result.mgHour > 15 + 1e-10);

  const tablePreparation = drug.undiluted && !ntgConfirmed.checked ?
    { error: "Konfirmasi etiket produk untuk membuka tabel hitung NTG tanpa pengenceran." } : prepared;
  fillTable(drug, tablePreparation, result, dose, weight);
}

function selectDrug() {
  const id = drugField.value;
  const drug = drugs[id];
  stockField.replaceChildren(...drug.stock.map(({ mg, ml }, index) =>
    new Option(`${number(mg / ml)} mg/mL · ${number(mg)} mg/${number(ml)} mL per ampul atau vial`, index)));
  countField.value = "1";
  volumeField.value = "50";
  doseField.value = number(drug.min);
  ntgConfirmed.checked = false;
  const undiluted = Boolean(drug.undiluted);
  volumeField.hidden = volumeField.disabled = undiluted;
  byId("undiluted-volume").hidden = !undiluted;
  byId("volume-label").textContent = undiluted ? "Volume tanpa pengenceran" : "Volume akhir pengenceran";
  byId("volume-label").htmlFor = undiluted ? "undiluted-volume" : "volume";
  byId("weight-field").hidden = weightField.disabled = undiluted;
  byId("ntg-field").hidden = ntgConfirmed.disabled = !undiluted;
  byId("volume-note").textContent = undiluted ?
    "Volume total mengikuti jumlah ampul. Konsentrasi tetap 1 mg/mL." :
    "Volume akhir mencakup obat dan pelarut.";
  byId("dose-unit").textContent = undiluted ? "mcg/menit" : "mcg/kgBB/menit";
  byId("dose-note").textContent = `Rentang pada tabel ${number(drug.min)}–${number(drug.max)}.`;
  byId("reference-doses").replaceChildren(...drug.doses.map(value => new Option("", String(value))));
  byId("source-page").textContent = `Hlm. ${drug.page}`;
  byId("source-preparation").textContent = `${drug.name} · ${referencePreps[id]}`;

  const image = byId("source-image");
  image.hidden = true;
  image.alt = `Gambar tabel ${drug.name}, halaman ${drug.page}`;
  image.src = `tabel-${id}.png`;
  byId("source-link").href = image.src;
  update();
}

byId("source-image").addEventListener("load", event => { event.currentTarget.hidden = false; });
byId("source-image").addEventListener("error", event => { event.currentTarget.hidden = true; });
for (const [id, drug] of Object.entries(drugs)) drugField.add(new Option(drug.name, id));
form.addEventListener("submit", event => event.preventDefault());
form.addEventListener("input", event => {
  if (event.target !== drugField) update();
});
drugField.addEventListener("change", selectDrug);
byId("reset").addEventListener("click", () => {
  form.reset();
  drugField.value = "vascon";
  selectDrug();
  drugField.focus();
});
selectDrug();
