"use strict";

const Drip = (() => {
  const range = (length, step, first = step) =>
    Array.from({ length }, (_, index) => Number((first + index * step).toFixed(2)));

  // Presentations and reference mixtures are taken from the supplied tables.
  const drugs = {
    vascon: {
      name: "Norepinefrin (Vascon)", page: 10,
      stock: [{ mg: 4, ml: 4 }, { mg: 1, ml: 1 }], min: 0.01, max: 0.5,
      doses: [...range(10, 0.01), ...range(8, 0.05, 0.15)]
    },
    dobu: {
      name: "Dobutamin (Dobu)", page: 10,
      stock: [{ mg: 250, ml: 5 }], min: 1, max: 20, doses: range(20, 1)
    },
    dopa: {
      name: "Dopamin (Dopa)", page: 11,
      stock: [{ mg: 200, ml: 5 }], min: 1, max: 20, doses: range(20, 1)
    },
    perdipine: {
      name: "Nikardipin (Perdipine)", page: 11,
      stock: [{ mg: 10, ml: 10 }, { mg: 1, ml: 1 }], min: 0.5, max: 10, doses: range(20, 0.5)
    },
    ntg: {
      name: "Nitrogliserin (NTG)", page: 12, undiluted: true,
      stock: [{ mg: 10, ml: 10 }], min: 5, max: 200,
      doses: [5, 10, 15, 20, ...range(18, 10, 30)]
    }
  };

  const volumes = [10, 25, 50, 100];
  const referenceWeights = range(9, 5, 40);

  function parseDecimal(value) {
    const trimmed = String(value).trim();
    if (!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(trimmed)) return NaN;
    return Number(trimmed.replace(",", "."));
  }

  function preparation(drug, stock, count, volume) {
    if (!Number.isSafeInteger(count) || count < 1) {
      return { error: "Jumlah ampul / vial harus berupa bilangan bulat positif." };
    }
    const totalMg = stock.mg * count;
    const stockMl = stock.ml * count;
    if (!Number.isSafeInteger(totalMg) || !Number.isSafeInteger(stockMl)) {
      return { error: "Jumlah ampul / vial terlalu besar." };
    }
    const finalMl = drug.undiluted ? stockMl : volume;
    if (!drug.undiluted && (!volumes.includes(finalMl) || stockMl >= finalMl)) {
      return { error: "Volume akhir harus lebih besar daripada volume obat agar tersedia ruang untuk pelarut." };
    }
    return {
      totalMg, stockMl, finalMl,
      diluentMl: finalMl - stockMl,
      concentration: totalMg * 1000 / finalMl
    };
  }

  function rate(drug, concentration, dose, weight) {
    if (!Number.isFinite(dose) || dose < drug.min || dose > drug.max) return null;
    if (!drug.undiluted && (!Number.isFinite(weight) || weight <= 0)) return null;
    const mcgMinute = dose * (drug.undiluted ? 1 : weight);
    if (!Number.isFinite(concentration) || concentration <= 0) return null;
    const mlHour = mcgMinute * 60 / concentration;
    const mgHour = mcgMinute * 0.06;
    if (![mcgMinute, mlHour, mgHour].every(value => Number.isFinite(value) && value > 0)) return null;
    return { mcgMinute, mgHour, mlHour };
  }

  return { drugs, referenceWeights, parseDecimal, preparation, rate };
})();

if (typeof module !== "undefined") module.exports = Drip;
