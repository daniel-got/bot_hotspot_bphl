const TelegramBot = require("node-telegram-bot-api").default || require("node-telegram-bot-api");
const cron = require("node-cron");
const axios = require("axios");

const { TOKEN, PROVINSI_NAMA } = require("./config");
const { parseDateArgs, formatDisplayDate, parseSummaryResponse, mapFeatureToHotspot } = require("./utils");
const { fetchHotspots, fetchSummary, buildSipongiUrl } = require("./api");
const { saveDailyFile, loadDailyFile } = require("./storage");
const { sendHotspotDetails } = require("./hotspotHandler");
const { getToday } = require("./utils");

const bot = new TelegramBot(TOKEN, { polling: true });

console.log(`🔥 Bot Hotspot ${PROVINSI_NAMA} siap berjalan...`);

// ---------------------------------------------------------------
// /start & /help
// ---------------------------------------------------------------
bot.onText(/^\/(start|help)$/, (msg) => {
  const chatId = msg.chat.id;
  bot.sendMessage(chatId,
    `🔥 *BOT HOTSPOT ${PROVINSI_NAMA.toUpperCase()}* 🔥\n\n` +
    `📍 *CEK TITIK API (Peta + Lokasi)*\n` +
    `\`/hotspot\` — 24 jam terakhir\n` +
    `\`/hotspot hari\\_ini\` — Hari ini\n` +
    `\`/hotspot kemarin\` — Kemarin\n` +
    `\`/hotspot 2026-06-01\` — Tanggal tertentu\n` +
    `\`/hotspot 2026-06-01 2026-06-07\` — Rentang tanggal\n\n` +
    `📊 *RINGKASAN STATISTIK*\n` +
    `\`/ringkasan\` — Hari ini\n` +
    `\`/ringkasan kemarin\` — Kemarin\n` +
    `\`/ringkasan 2026-06-01\` — Tanggal tertentu\n` +
    `\`/ringkasan 2026-06-01 2026-06-07\` — Rentang tanggal\n\n` +
    `ℹ️ _Semua data khusus Provinsi *${PROVINSI_NAMA}*_`,
    { parse_mode: "Markdown" }
  );
});

// ---------------------------------------------------------------
// /hotspot
// ---------------------------------------------------------------
bot.onText(/^\/hotspot(.*)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const dateParams = parseDateArgs(match[1]);

  if (!dateParams) {
    return bot.sendMessage(chatId,
      `❌ Format tidak dikenali\\. Gunakan:\n` +
      `\`/hotspot\`\n\`/hotspot hari\\_ini\`\n\`/hotspot kemarin\`\n` +
      `\`/hotspot 2026\\-06\\-01\`\n\`/hotspot 2026\\-06\\-01 2026\\-06\\-07\``,
      { parse_mode: "MarkdownV2" }
    );
  }

  await bot.sendMessage(chatId,
    `⏳ Mengambil data hotspot *${PROVINSI_NAMA}*\n📅 ${dateParams.label}...`,
    { parse_mode: "Markdown" }
  );

  try {
    const { hotspots, fromCache } = await fetchHotspots(dateParams);
    if (fromCache) bot.sendMessage(chatId, `⚡ _Data dari cache._`, { parse_mode: "Markdown" });

    if (hotspots.length === 0) {
      return bot.sendMessage(chatId,
        `✅ Tidak ada titik api yang terdeteksi\nuntuk periode *${dateParams.label}*.`,
        { parse_mode: "Markdown" }
      );
    }

    await bot.sendMessage(chatId,
      `🔥 Ditemukan *${hotspots.length} titik api*\n📅 ${dateParams.label}\n\nMembuat peta konsolidasi...`,
      { parse_mode: "Markdown" }
    );
    await sendHotspotDetails(bot, chatId, hotspots, dateParams);
  } catch (e) {
    console.error(e);
    bot.sendMessage(chatId, "❌ Gagal mengambil data hotspot dari server.");
  }
});

// ---------------------------------------------------------------
// /ringkasan
// ---------------------------------------------------------------
bot.onText(/^\/ringkasan(.*)$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const dateParams = parseDateArgs(match[1], true);

  if (!dateParams) {
    return bot.sendMessage(chatId,
      `❌ Format tidak dikenali\\. Gunakan:\n` +
      `\`/ringkasan\`\n\`/ringkasan kemarin\`\n` +
      `\`/ringkasan 2026\\-06\\-01\`\n\`/ringkasan 2026\\-06\\-01 2026\\-06\\-07\``,
      { parse_mode: "MarkdownV2" }
    );
  }

  await bot.sendMessage(chatId,
    `⏳ Mengambil ringkasan hotspot *${PROVINSI_NAMA}*\n📅 ${dateParams.label}...`,
    { parse_mode: "Markdown" }
  );

  try {
    const { data, fromCache } = await fetchSummary(dateParams);
    const { high, medium, low, total, breakdown } = parseSummaryResponse(data);
    const cacheNote = fromCache ? "\n\n⚡ _Data dari cache._" : "";
    const breakdownText = breakdown.length > 0 ? `\n\n📡 *Per Satelit:*\n${breakdown.join("\n")}` : "";

    await bot.sendMessage(chatId,
      `📊 *RINGKASAN HOTSPOT ${PROVINSI_NAMA.toUpperCase()}*\n` +
      `📅 ${dateParams.label}\n\n` +
      `🔴 *High*    : ${high} titik\n` +
      `🟡 *Medium*  : ${medium} titik\n` +
      `🟢 *Low*     : ${low} titik\n` +
      `━━━━━━━━━━━━━━\n` +
      `🔥 *Total*   : ${total} titik` +
      breakdownText + cacheNote,
      { parse_mode: "Markdown" }
    );

    const { hotspots } = await fetchHotspots(dateParams).catch(() => ({ hotspots: [] }));
    if (hotspots.length > 0) {
      await bot.sendMessage(chatId,
        `🔥 *${hotspots.length} titik api* ditemukan\n📅 ${dateParams.label}\n\nMembuat peta konsolidasi...`,
        { parse_mode: "Markdown" }
      );
      await sendHotspotDetails(bot, chatId, hotspots, dateParams);
    } else {
      await bot.sendMessage(chatId,
        `ℹ️ Tidak ada titik api untuk periode *${dateParams.label}*.\nPeta dan CSV tidak dapat dibuat.`,
        { parse_mode: "Markdown" }
      );
    }
  } catch (e) {
    console.error(e);
    bot.sendMessage(chatId, "❌ Gagal mengambil ringkasan hotspot dari server.");
  }
});

// ---------------------------------------------------------------
// Cron & /simpan
// ---------------------------------------------------------------
const adminChats = new Set();
bot.on("message", (msg) => adminChats.add(msg.chat.id));

async function saveDailyData(notifyChats = []) {
  const today = getToday();
  console.log(`[CRON] Menyimpan data harian ${today}...`);
  try {
    const res = await axios.get(buildSipongiUrl({ late: "24" }));
    if (!res.data?.features?.length) {
      console.log("[CRON] Tidak ada data untuk disimpan hari ini.");
      for (const chatId of notifyChats) {
        bot.sendMessage(chatId, `📅 *Cron Harian* — Tidak ada titik api hari ini (${formatDisplayDate(today)}).`, { parse_mode: "Markdown" });
      }
      return;
    }
    const hotspots = res.data.features.map(mapFeatureToHotspot);
    saveDailyFile(today, hotspots);
    const msg =
      `💾 *Data Harian Tersimpan*\n` +
      `📅 ${formatDisplayDate(today)}\n` +
      `🔥 ${hotspots.length} titik api disimpan ke storage lokal.\n` +
      `_Gunakan /hotspot ${today} untuk melihat data ini._`;
    for (const chatId of notifyChats) bot.sendMessage(chatId, msg, { parse_mode: "Markdown" });
  } catch (e) {
    console.error("[CRON] Gagal simpan data harian:", e.message);
    for (const chatId of notifyChats) bot.sendMessage(chatId, `❌ Cron harian gagal: ${e.message}`);
  }
}

cron.schedule("30 16 * * *", () => {
  console.log("[CRON] Menjalankan simpan data harian 23:30 WIB...");
  saveDailyData([...adminChats]);
}, { timezone: "UTC" });

console.log("⏰ Cron job terdaftar: simpan data harian pukul 23:30 WIB");

bot.onText(/^\/simpan$/, async (msg) => {
  const chatId = msg.chat.id;
  await bot.sendMessage(chatId, "⏳ _Menyimpan data hotspot hari ini ke storage lokal..._", { parse_mode: "Markdown" });
  await saveDailyData([chatId]);
});

// Startup: simpan data hari ini jika belum ada
(async () => {
  const today = getToday();
  const existing = loadDailyFile(today);
  if (!existing) {
    console.log(`[STARTUP] File ${today} belum ada, menyimpan data hari ini...`);
    await saveDailyData([]);
  } else {
    console.log(`[STARTUP] File ${today} sudah ada (${existing.length} titik), skip.`);
  }
})();
