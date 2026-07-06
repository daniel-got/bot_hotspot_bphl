const { PROVINSI_NAMA } = require("./config");

const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function getToday() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function getYesterday() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function formatDisplayDate(dateStr) {
  const [y, m, d] = dateStr.split("-");
  return `${String(d).padStart(2, "0")} ${BULAN[parseInt(m) - 1]} ${y}`;
}

function normalizeDate(dateStr) {
  const [y, m, d] = dateStr.split("-");
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function dateRange(from, to) {
  const dates = [];
  const start = new Date(normalizeDate(from));
  const end = new Date(normalizeDate(to));
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

function parseDateArgs(args, defaultToToday = false) {
  const trimmed = (args || "").trim().toLowerCase();

  if (trimmed === "") {
    if (defaultToToday) {
      const today = getToday();
      return { late: "custom", from: today, to: today, label: `Hari ini (${formatDisplayDate(today)})` };
    }
    return { late: "24", from: null, to: null, label: "24 jam terakhir" };
  }

  if (trimmed === "hari_ini" || trimmed === "hari ini") {
    const today = getToday();
    return { late: "custom", from: today, to: today, label: `Hari ini (${formatDisplayDate(today)})` };
  }

  if (trimmed === "kemarin") {
    const yesterday = getYesterday();
    return { late: "custom", from: yesterday, to: yesterday, label: `Kemarin (${formatDisplayDate(yesterday)})` };
  }

  const datePattern = /^(\d{4}-\d{1,2}-\d{1,2})(?:\s+(\d{4}-\d{1,2}-\d{1,2}))?$/;
  const match = trimmed.match(datePattern);
  if (match) {
    const from = match[1];
    const to = match[2] || match[1];
    const label = from === to
      ? formatDisplayDate(from)
      : `${formatDisplayDate(from)} s/d ${formatDisplayDate(to)}`;
    return { late: "custom", from, to, label };
  }

  return null;
}

function mapFeatureToHotspot(feature) {
  const p = feature.properties;
  let Tanggal = "";
  let Waktu = "";
  if (p.date_hotspot_ori) {
    const d = new Date(p.date_hotspot_ori);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    Tanggal = `${day}-${month}-${year}`;
    const h = String(d.getHours()).padStart(2, "0");
    const m = String(d.getMinutes()).padStart(2, "0");
    Waktu = `${h}:${m} WIB`;
  }
  const confRaw = p.confidence_level || "";
  const Confidence = confRaw ? confRaw.charAt(0).toUpperCase() + confRaw.slice(1) : "";
  return {
    Provinsi: p.nama_provinsi || PROVINSI_NAMA,
    "Kab Kota": p.kabkota,
    Kecamatan: p.kecamatan,
    Desa: p.desa,
    Tanggal,
    Waktu,
    Satelit: p.sumber,
    Confidence,
    Latitude: p.lat,
    Longitude: p.long,
  };
}

function parseSummaryResponse(data) {
  let high = 0, medium = 0, low = 0;
  if (data?.totalsLevel) {
    for (const satelit of Object.values(data.totalsLevel)) {
      high += parseInt(satelit.high || 0);
      medium += parseInt(satelit.medium || 0);
      low += parseInt(satelit.low || 0);
    }
  }
  const breakdown = [];
  if (data?.totals) {
    for (const [satelit, jumlah] of Object.entries(data.totals)) {
      if (parseInt(jumlah) > 0) breakdown.push(`  • ${satelit}: ${jumlah}`);
    }
  }
  return { high, medium, low, total: high + medium + low, breakdown };
}

function buildCsvBuffer(hotspots, perusahaanList, provinsiNama) {
  const header = "Provinsi,Kab Kota,Kecamatan,Desa,Tanggal,Waktu,Satelit,Confidence,Latitude,Longitude,Area PT,Google Maps\n";
  const esc = (v) => `"${(v || "").replace(/"/g, '""')}"`;
  const rows = hotspots.map((h, i) => {
    const pt = perusahaanList[i] || "Luar Area PT/Kosong";
    const mapsUrl = `https://www.google.com/maps?q=${h.Latitude},${h.Longitude}`;
    return [
      esc(h.Provinsi || provinsiNama),
      esc(h["Kab Kota"]),
      esc(h.Kecamatan),
      esc(h.Desa),
      esc(h.Tanggal),
      esc(h.Waktu),
      esc(h.Satelit),
      esc(h.Confidence),
      h.Latitude,
      h.Longitude,
      esc(pt),
      esc(mapsUrl),
    ].join(",");
  });
  return Buffer.from(header + rows.join("\n"), "utf-8");
}

module.exports = {
  getToday, getYesterday, formatDisplayDate, normalizeDate, dateRange,
  parseDateArgs, mapFeatureToHotspot, parseSummaryResponse, buildCsvBuffer,
};
