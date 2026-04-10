const { getMarketSnapshot } = require('./services/market');
const { runConsensus } = require('./services/ai_experts');
const { sendSignalNotification } = require('./services/telegram');
const { Telegraf } = require('telegraf');
require('dotenv').config();

const bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN);

/**
 * Hàm phân tích Hội tụ (Chấp nhận quét CHÍNH XÁC 1 MÃ + 1 KHUNG)
 */
async function performMarketAnalysis(targetSym = null, targetTF = null) {
    try {
        console.log(`⏰ [START] Bắt đầu quét thị trường cho ${targetSym || 'TẤT CẢ'} - Khung ${targetTF || 'ALL'}...`);
        const snapshots = await getMarketSnapshot(targetSym, targetTF);
        
        if (snapshots.length === 0) {
            return await bot.telegram.sendMessage(process.env.TELEGRAM_CHAT_ID, `⚠️ Không tìm thấy dữ liệu cho mã và khung giờ này.`);
        }

        await bot.telegram.sendMessage(process.env.TELEGRAM_CHAT_ID, `💓 <b>[CONFERENCE]</b> Hội đồng AI đang mổ xẻ <code>${targetSym || 'ALL'}</code> khung <code>${targetTF || 'ALL'}</code>...`, { parse_mode: 'HTML' });

        for (const snap of snapshots) {
            console.log(`📡 [AI ${snap.timeframe}] Triệu tập Hội đồng cho ${snap.symbol} (${snap.timeframe})...`);
            const signal = await runConsensus(snap);
            await sendSignalNotification(snap.symbol, `🔭 SOI KÈO KHUNG ${snap.timeframe.toUpperCase()}`, signal, snap.timeframe);
        }
    } catch (e) {
        console.error("❌ LỖI TRONG CHU KỲ QUÉT:", e.message);
    }
    console.log("🏁 [FINISH] Kết thúc đợt quét.");
}

// Bot Command: /check BTC 1h | /check XAU 4h
bot.hears(/^\/check\s+(\w+)\s+(\w+)$/i, async (ctx) => {
    const rawSymbol = ctx.match[1].toUpperCase().trim();
    const rawTF = ctx.match[2].toLowerCase().trim();
    
    // Map Symbol và TF
    const symbolMap = { 'BTC': 'BTC/USDT:USDT', 'ETH': 'ETH/USDT:USDT', 'XAU': 'XAU/USDT:USDT' };
    const validTFs = ['30m', '1h', '4h'];
    
    if (!symbolMap[rawSymbol]) {
        return ctx.reply(`⚠️ Mã không hợp lệ! Thử lại: \`BTC\`, \`ETH\` hoặc \`XAU\``, { parse_mode: 'Markdown' });
    }
    
    if (!validTFs.includes(rawTF)) {
        return ctx.reply(`⚠️ Khung giờ không hỗ trợ! Thử lại: \`30m\`, \`1h\` hoặc \`4h\``, { parse_mode: 'Markdown' });
    }

    ctx.reply(`🔍 Đang triệu tập Hội đồng AI đi soi *${rawSymbol}* khung *${rawTF}*... Tiết kiệm đạn dược cho Boss! ✅`, { parse_mode: 'Markdown' });
    performMarketAnalysis(rawSymbol, rawTF);
});

// Bot Command: /price BTC 1H (Soi giá và chỉ báo ngay lập tức)
bot.hears(/^\/price\s+(\w+)\s+(\w+)$/i, async (ctx) => {
    const symbolIn = ctx.match[1].toUpperCase();
    const tfIn = ctx.match[2].toLowerCase();

    // Map symbol và tf đúng chuẩn sàn
    const symbolMap = { 
        'BTC': 'BTC/USDT:USDT', 
        'ETH': 'ETH/USDT:USDT', 
        'XAU': 'XAU/USDT:USDT' 
    };
    const tfMap = { '30m': '30m', '1h': '1h', '4h': '4h' };

    const symbol = symbolMap[symbolIn];
    const timeframe = tfMap[tfIn];

    if (!symbol || !timeframe) {
        return ctx.reply("⚠️ Sai cú pháp hoặc mã không khả dụng! \nThử lại: `/price XAU 30m`, `/price XAU 1h` hoặc `/price XAU 4h`", { parse_mode: 'Markdown' });
    }

    ctx.reply(`📡 Đang lấy dữ liệu REAL-TIME cho ${symbolIn} (${tfIn})...`);
    
    try {
        const snapshots = await getMarketSnapshot();
        const snap = snapshots.find(s => s.symbol === symbol && s.timeframe === timeframe);

        if (snap) {
            const d = snap.data;
            let msg = `📊 <b>REAL-TIME: ${symbolIn} (${tfIn})</b>\n`;
            msg += `───────────────────\n`;
            msg += `💰 <b>Giá Hiện Tại:</b> ${d.price.toFixed(2)}\n`;
            msg += `〽️ <b>RSI (14):</b> ${d.rsi.toFixed(2)}\n`;
            msg += `🔱 <b>EMA Stack:</b>\n`;
            msg += `  • EMA9: ${d.ema9.toFixed(2)}\n`;
            msg += `  • EMA21: ${d.ema21.toFixed(2)}\n`;
            msg += `  • EMA50: ${d.ema50.toFixed(2)}\n`;
            msg += `  • EMA200: ${d.ema200.toFixed(2)}\n`;
            msg += `📉 <b>MACD Hist:</b> ${d.macd?.histogram.toFixed(4)}\n`;
            msg += `───────────────────\n`;
            msg += `⏱ <i>Cập nhật: ${new Date().toLocaleTimeString('vi-VN')}</i>`;
            
            ctx.reply(msg, { parse_mode: 'HTML' });
        } else {
            ctx.reply("❌ Không tìm thấy dữ liệu cho mã này.");
        }
    } catch (e) {
        ctx.reply("❌ Lỗi mạng: " + e.message);
    }
});

bot.start((ctx) => ctx.reply("🤖 Bot Trading Đa Khung MTF (EMA, RSI, MACD) sẵn sàng. Gõ /check để bắt đầu!"));

// Vòng lặp đệ quy 60 phút
async function startAutoPolling() {
    try {
        await performMarketAnalysis();
    } catch (e) {
        console.error("❌ LỖI VÒNG LẶP:", e.message);
    } finally {
        console.log(`🕒 Quét xong. Đợt quét đa khung kế tiếp sau 60 phút.`);
        setTimeout(startAutoPolling, 60 * 60 * 1000);
    }
}

// Khởi chạy hệ thống ở chế độ THỦ CÔNG (Chỉ phản hồi khi có lệnh /check)
console.log("💎 [1/5] Đang khởi động Bot Trading (Chế độ Thủ Công)...");
// startAutoPolling(); // Đã tắt tự động theo lệnh Boss

console.log("💎 [2/5] Đang kết nối Telegram API...");
bot.launch().then(() => {
    console.log("🚀 [3/5] Bot đã ONLINE! Hãy gõ /check trên Telegram để soi kèo MTF.");
}).catch(err => {
    console.error("❌ LỖI KẾT NỐI TELEGRAM:", err.message);
});

// Xử lý khi app dừng
process.once('SIGINT', () => {
    console.log("🛑 Nhận lệnh tắt máy (SIGINT)...");
    bot.stop('SIGINT');
});
process.once('SIGTERM', () => {
    console.log("🛑 Nhận lệnh tắt máy (SIGTERM)...");
    bot.stop('SIGTERM');
});
console.log("💎 [4/5] Hệ thống đã ONLINE 100%!");
