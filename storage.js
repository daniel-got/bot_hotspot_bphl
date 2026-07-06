const fs = require("fs");
const path = require("path");
const { DATA_DIR } = require("./config");
const { normalizeDate, dateRange } = require("./utils");

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);

function dailyFilePath(dateStr) {
  return path.join(DATA_DIR, `hotspot_${normalizeDate(dateStr)}.json`);
}

function saveDailyFile(dateStr, hotspots) {
  const filePath = dailyFilePath(dateStr);
  fs.writeFileSync(filePath, JSON.stringify(hotspots, null, 2), "utf-8");
  console.log(`[STORAGE] Saved ${hotspots.length} titik → ${path.basename(filePath)}`);
}

function loadDailyFile(dateStr) {
  const filePath = dailyFilePath(dateStr);
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch (e) {
    console.error(`[STORAGE] Gagal baca ${filePath}:`, e.message);
    return null;
  }
}

function loadFromStorage(dateParams) {
  if (dateParams.late === "24") return null;
  const dates = dateRange(dateParams.from, dateParams.to);
  const allHotspots = [];
  let anyFound = false;
  for (const date of dates) {
    const data = loadDailyFile(date);
    if (data && data.length > 0) {
      anyFound = true;
      allHotspots.push(...data);
    }
  }
  return anyFound ? { hotspots: allHotspots } : null;
}

module.exports = { saveDailyFile, loadDailyFile, loadFromStorage };
