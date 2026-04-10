const { getMarketSnapshot } = require('./services/market');
const { runConsensus } = require('./services/ai_experts');
const telegram = require('./services/telegram');
const { Telegraf } = require('telegraf');
const WSHandler = require('./utils/wsHandler');
require('dotenv').config();

const bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN);

// Kết nối module Telegram với bot instance duy nhất (FIX: Không tạo 2 instance)
telegram.init(bot);

const riskManager = require('./services/risk');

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
            const rawSignal = await runConsensus(snap);
            
            // TÍNH TOÁN RỦI RO CHI TIẾT
            const finalSignal = riskManager.calculateFinalSignal(rawSignal, snap.data.price);
            
            await telegram.sendSignalNotification(snap.symbol, `🔭 SOI KÈO KHUNG ${snap.timeframe.toUpperCase()}`, finalSignal, snap.timeframe);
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

    const symbolMap = { 
        'BTC': 'BTC/USDT:USDT', 
        'ETH': 'ETH/USDT:USDT', 
        'XAU': 'XAU/USDT:USDT' 
    };
    const tfMap = { '30m': '30m', '1h': '1h', '4h': '4h' };

    const symbol = symbolMap[symbolIn];
    const timeframe = tfMap[tfIn];

    if (!symbol || !timeframe) {
        return ctx.reply("⚠️ Sai cú pháp hoặc mã không khả dụng! \nThử lại: `/price BTC 1h`, `/price XAU 4h`", { parse_mode: 'Markdown' });
    }

    ctx.reply(`📡 Đang lấy dữ liệu REAL-TIME cho ${symbolIn} (${tfIn})...`);
    
    try {
        // FIX: Truyền đúng params để chỉ quét mã + khung cần thiết
        const snapshots = await getMarketSnapshot(symbolIn, tfIn);
        const snap = snapshots.find(s => s.symbol === symbol && s.timeframe === timeframe);

        if (snap) {
            const d = snap.data;
            const safeFix = (v) => (v !== undefined && v !== null) ? v.toFixed(2) : "N/A";

            let msg = `📊 <b>REAL-TIME: ${symbolIn} (${tfIn})</b>\n`;
            msg += `───────────────────\n`;
            msg += `💰 <b>Giá Hiện Tại:</b> ${safeFix(d.price)}\n`;
            msg += `〽️ <b>RSI (14):</b> ${safeFix(d.rsi)}\n`;
            msg += `🔱 <b>EMA Stack:</b>\n`;
            msg += `  • EMA9: ${safeFix(d.ema9)}\n`;
            msg += `  • EMA21: ${safeFix(d.ema21)}\n`;
            msg += `  • EMA50: ${safeFix(d.ema50)}\n`;
            msg += `  • EMA200: ${safeFix(d.ema200)}\n`;
            msg += `📉 <b>MACD Hist:</b> ${(d.macd?.histogram !== undefined) ? d.macd.histogram.toFixed(4) : "N/A"}\n`;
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

bot.start((ctx) => ctx.reply("🤖 Bot Trading Real-time (EMA, RSI, MACD) sẵn sàng.\nGõ /check BTC 1h để bắt đầu!"));

// ==================== KHỞI ĐỘNG HỆ THỐNG ====================
console.log("💎 [1/4] Đang khởi động Bot Trading...");

console.log("💎 [2/4] Đang kết nối Telegram API...");
bot.launch().then(() => {
    console.log("🚀 [3/4] Bot đã ONLINE! Hãy gõ /check trên Telegram để soi kèo.");
}).catch(err => {
    console.error("❌ LỖI KẾT NỐI TELEGRAM:", err.message);
});

// Khởi động WebSocket Real-time
console.log("💎 [4/4] Khởi động WebSocket Real-time...");
const wsHandler = new WSHandler();
wsHandler.start();

// Graceful shutdown cho cả Bot và WebSocket
process.once('SIGINT', () => {
    console.log("🛑 Nhận lệnh tắt máy (SIGINT)...");
    wsHandler.stop();
    bot.stop('SIGINT');
});

process.once('SIGTERM', () => {
    console.log("🛑 Nhận lệnh tắt máy (SIGTERM)...");
    wsHandler.stop();
    bot.stop('SIGTERM');
});

console.log("✅ Bot Trading Real-time WebSocket đã ONLINE!");
console.log("   • Lắng nghe nến đóng 1H của (ĐỘC TÔN) XAU");
console.log("   • Tự động chạy AI khi có nến mới");
console.log("   • Gửi signal qua Telegram ngay lập tức");
