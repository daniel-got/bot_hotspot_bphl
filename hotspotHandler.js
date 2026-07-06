const {
  PROVINSI_NAMA,
  MAX_TEXT_PER_MSG,
  MAX_TEXT_DISPLAY,
} = require("./config");
const { fetchPerusahaan } = require("./api");
const { getConsolidatedMap } = require("./mapGenerator");
const { buildCsvBuffer } = require("./utils");

async function sendHotspotDetails(bot, chatId, hotspots, dateParams) {
  const cacheKey =
    dateParams.late === "24" ? "24h" : `${dateParams.from}_${dateParams.to}`;

  // 1. Peta konsolidasi
  const mapBuf = await getConsolidatedMap(hotspots, cacheKey);
  const mapCaption =
    `🗺 *PETA HOTSPOT ${PROVINSI_NAMA.toUpperCase()}*\n` +
    `📅 ${dateParams.label}\n` +
    `🔥 Total: *${hotspots.length} titik api*\n\n` +
    `🔴 High  🟡 Medium  🟢 Low`;

  if (mapBuf) {
    await bot
      .sendPhoto(chatId, mapBuf, {
        caption: mapCaption,
        parse_mode: "Markdown",
      })
      .catch(() =>
        bot.sendMessage(chatId, mapCaption, { parse_mode: "Markdown" }),
      );
  } else {
    await bot.sendMessage(chatId, mapCaption, { parse_mode: "Markdown" });
  }

  // 2. Cek area PT (batch 10)
  await bot.sendMessage(
    chatId,
    `⏳ _Mengecek area PT untuk ${hotspots.length} titik..._`,
    { parse_mode: "Markdown" },
  );
  const BATCH_SIZE = 10;
  const perusahaanList = new Array(hotspots.length);
  for (let b = 0; b < hotspots.length; b += BATCH_SIZE) {
    const batch = hotspots.slice(b, b + BATCH_SIZE);
    const results = await Promise.all(
      batch.map((h) =>
        fetchPerusahaan(parseFloat(h.Latitude), parseFloat(h.Longitude)),
      ),
    );
    results.forEach((pt, i) => {
      perusahaanList[b + i] = pt;
    });
  }

  // 3. Daftar teks (hanya jika ≤ MAX_TEXT_DISPLAY)
  if (hotspots.length <= MAX_TEXT_DISPLAY) {
    const chunks = [];
    for (let i = 0; i < hotspots.length; i += MAX_TEXT_PER_MSG) {
      chunks.push(hotspots.slice(i, i + MAX_TEXT_PER_MSG));
    }
    for (let ci = 0; ci < chunks.length; ci++) {
      const chunk = chunks[ci];
      const startNo = ci * MAX_TEXT_PER_MSG + 1;
      const lines = [
        `📋 *Daftar Titik Api (${startNo}–${startNo + chunk.length - 1} dari ${hotspots.length})*\n`,
      ];
      chunk.forEach((h, idx) => {
        const no = startNo + idx;
        const conf = (h.Confidence || "-").toLowerCase();
        const emoji = conf === "high" ? "🔴" : conf === "medium" ? "🟡" : "🟢";
        const kabupaten = h["Kab Kota"] || "-";
        const pt =
          perusahaanList[ci * MAX_TEXT_PER_MSG + idx] || "Luar Area PT/Kosong";
        const isInPT =
          pt !== "Luar Area PT/Kosong" && pt !== "Gagal memuat data perusahaan";
        const mapsLink = isInPT
          ? `\n   [📍 Lihat di Google Maps](https://www.google.com/maps?q=${h.Latitude},${h.Longitude})`
          : "";
        lines.push(
          `${emoji} *${no}.* ${kabupaten} — ${h.Kecamatan}, ${h.Desa}\n` +
            `   📡 ${h.Satelit} • 🕐 ${h.Tanggal} ${h.Waktu}\n` +
            `   🌐 ${h.Latitude}, ${h.Longitude} | 🏢 *PT:* ${pt}` +
            mapsLink,
        );
      });
      await bot
        .sendMessage(chatId, lines.join("\n"), { parse_mode: "Markdown" })
        .catch((e) => console.error("Text chunk error:", e.message));
    }
  } else {
    await bot.sendMessage(
      chatId,
      `⚠️ _Terdapat ${hotspots.length} titik api. Daftar terlalu panjang untuk ditampilkan di chat (Maks ${MAX_TEXT_DISPLAY})._\n\n_Semua detail lokasi dan area PT dapat dilihat pada file CSV terlampir._`,
      { parse_mode: "Markdown" },
    );
  }

  // 4. CSV
  const csvBuffer = buildCsvBuffer(hotspots, perusahaanList, PROVINSI_NAMA);
  const safeLabel =
    dateParams.late === "24" ? "24h" : `${dateParams.from}_${dateParams.to}`;
  const filename = `hotspot_${PROVINSI_NAMA.toLowerCase()}_${safeLabel}.csv`;

  await bot
    .sendDocument(
      chatId,
      csvBuffer,
      {
        caption: `📎 *Laporan CSV — ${dateParams.label}*\n${hotspots.length} titik api | Provinsi ${PROVINSI_NAMA}`,
        parse_mode: "Markdown",
      },
      {
        filename,
        contentType: "text/csv; charset=utf-8",
      },
    )
    .catch((e) => {
      console.error("[sendDocument] Gagal:", e.message);
      bot.sendMessage(chatId, `⚠️ Gagal mengirim file CSV: ${e.message}`);
    });

  await bot.sendMessage(
    chatId,
    `✅ Selesai — *${hotspots.length} titik api* ditampilkan. Sumber data: SIPONGI KEMENHUT`,
    { parse_mode: "Markdown" },
  );
}

module.exports = { sendHotspotDetails };
