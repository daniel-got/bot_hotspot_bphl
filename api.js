const axios = require("axios");
const { PROVINSI_ID, TTL } = require("./config");
const cache = require("./cache");
const { loadFromStorage } = require("./storage");
const { mapFeatureToHotspot } = require("./utils");

function buildSipongiUrl(dateParams) {
  if (dateParams.late === "24") {
    return `https://opsroom.sipongidata.my.id/api/opsroom/indoHotspot?wilayah=IN&late=24&satelit[]=NASA-MODIS&satelit[]=NASA-SNPP&satelit[]=NASA-NOAA20&confidence[]=low&confidence[]=medium&confidence[]=high&provinsi=${PROVINSI_ID}`;
  }
  return `https://opsroom.sipongidata.my.id/api/opsroom/indoHotspot?wilayah=IN&filterperiode=true&from=${dateParams.from}&to=${dateParams.to}&late=custom&satelit[]=NASA-MODIS&satelit[]=NASA-SNPP&satelit[]=NASA-NOAA20&confidence[]=low&confidence[]=medium&confidence[]=high&provinsi=${PROVINSI_ID}`;
}

function buildSummaryUrl(dateParams) {
  const base = `https://opsroom.sipongidata.my.id/api/getSummaryHotspot?confidence[]=low&confidence[]=medium&confidence[]=high&provinsi=${PROVINSI_ID}`;
  if (dateParams.late === "24") return `${base}&late=24`;
  return `${base}&late=custom&from=${dateParams.from}&to=${dateParams.to}`;
}

async function fetchHotspots(dateParams) {
  const cacheKey = dateParams.late === "24" ? "24h" : `${dateParams.from}_${dateParams.to}`;
  let hotspots = cache.get("sipongi", cacheKey);

  if (hotspots !== null) {
    console.log(`[CACHE HIT] SIPONGI ${cacheKey}`);
    return { hotspots, fromCache: true };
  }

  if (dateParams.late === "custom") {
    const stored = loadFromStorage(dateParams);
    if (stored) {
      console.log(`[STORAGE HIT] ${cacheKey} — ${stored.hotspots.length} titik dari file lokal`);
      cache.set("sipongi", cacheKey, stored.hotspots, TTL.SIPONGI);
      return { hotspots: stored.hotspots, fromCache: false, fromStorage: true };
    }
  }

  console.log(`[CACHE MISS] Fetching SIPONGI ${cacheKey}...`);
  try {
    const res = await axios.get(buildSipongiUrl(dateParams));
    hotspots = res.data?.features ? res.data.features.map(mapFeatureToHotspot) : [];
  } catch (err) {
    console.error(`[FETCH ERROR] Gagal load SIPONGI ${cacheKey}:`, err.message);
    hotspots = [];
  }

  cache.set("sipongi", cacheKey, hotspots, TTL.SIPONGI);
  console.log(`[CACHE SET] SIPONGI ${cacheKey} — ${hotspots.length} titik`);
  return { hotspots, fromCache: false };
}

async function fetchSummary(dateParams) {
  const cacheKey = `summary_${dateParams.late === "24" ? "24h" : `${dateParams.from}_${dateParams.to}`}`;
  let data = cache.get("summary", cacheKey);
  if (data !== null) {
    console.log(`[CACHE HIT] Summary ${cacheKey}`);
    return { data, fromCache: true };
  }
  console.log(`[CACHE MISS] Fetching Summary ${cacheKey}...`);
  const res = await axios.get(buildSummaryUrl(dateParams));
  data = res.data;
  cache.set("summary", cacheKey, data, TTL.SUMMARY);
  return { data, fromCache: false };
}

async function fetchPerusahaan(lat, lon) {
  const key = `${lat.toFixed(5)},${lon.toFixed(5)}`;
  let result = cache.get("wfs", key);
  if (result !== null) {
    console.log(`[CACHE HIT] WFS ${key}`);
    return result;
  }
  console.log(`[CACHE MISS] WFS ${key}...`);
  result = "Luar Area PT / Kosong";
  try {
    const wfsRes = await axios.get("https://phl.kehutanan.go.id/geoapps/jambi/ows", {
      params: {
        service: "WFS", version: "1.0.0", request: "GetFeature",
        typeName: "jambi:perizinan_berusaha_pemanfaatan_hutan",
        outputFormat: "application/json",
        cql_filter: `INTERSECTS(geom, POINT(${lon} ${lat}))`,
      },
    });
    if (wfsRes.data.features?.length > 0) {
      result = wfsRes.data.features[0].properties.namaobj
        || wfsRes.data.features[0].properties.NAMA_PT
        || result;
    }
  } catch (e) {
    console.error("Gagal WFS:", e.message);
    result = "Gagal memuat data perusahaan";
  }
  cache.set("wfs", key, result, TTL.WFS);
  return result;
}

module.exports = { fetchHotspots, fetchSummary, fetchPerusahaan, buildSipongiUrl };
