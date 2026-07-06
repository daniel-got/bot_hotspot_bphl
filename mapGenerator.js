const puppeteer = require("puppeteer-core");
const path = require("path");
const { CHROME_PATH, TTL } = require("./config");
const cache = require("./cache");

async function getConsolidatedMap(hotspots, cacheKey) {
  const key = `consolidated_${cacheKey}`;
  let buffer = cache.get("screenshot", key);
  if (buffer !== null) {
    console.log(`[CACHE HIT] Consolidated map ${key}`);
    return buffer;
  }

  console.log(`[CACHE MISS] Generating consolidated map untuk ${hotspots.length} titik...`);
  try {
    const pointsData = hotspots.map((h) => ({
      lat: parseFloat(h.Latitude),
      lon: parseFloat(h.Longitude),
      confidence: h.Confidence || h.confidence || "",
      kabupaten: h["Kab Kota"] || "-",
      kecamatan: h.Kecamatan || "-",
      desa: h.Desa || "-",
      satelit: h.Satelit || "-",
      tanggal: h.Tanggal || "-",
    }));

    const encodedData = encodeURIComponent(JSON.stringify(pointsData));
    const encodedLabel = encodeURIComponent(cacheKey.replace(/_/g, " "));
    const mapUrl = `file://${path.join(__dirname, "map.html")}?data=${encodedData}&label=${encodedLabel}`;

    const browser = await puppeteer.launch({
      headless: true,
      executablePath: CHROME_PATH,
      args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-gpu"],
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1200, height: 800 });
    await page.goto(mapUrl, { waitUntil: "networkidle0", timeout: 45000 });
    await new Promise((r) => setTimeout(r, 3000));
    buffer = await page.screenshot({ type: "png" });
    await browser.close();

    cache.set("screenshot", key, buffer, TTL.SCREENSHOT);
    console.log(`[CACHE SET] Consolidated map ${key}`);
    return buffer;
  } catch (e) {
    console.error("Gagal Puppeteer consolidated:", e.message);
    return null;
  }
}

module.exports = { getConsolidatedMap };
