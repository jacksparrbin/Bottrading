require('dotenv').config();

let bot = null;
const chatId = process.env.TELEGRAM_CHAT_ID;

function init(botInstance) {
    bot = botInstance;
}

function escapeHTML(str) {
    if (!str) return "";
    return String(str).replace(/[&<>"']/g, function(m) {
        return {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        }[m];
    });
}

/**
 * Gửi thông báo Signal CHI TIẾT (Entry/TP/SL)
 */
async function sendSignalNotification(symbol, status, signal, timeframe = "N/A") {
    if (!bot) return console.error("❌ [TELEGRAM] Bot chưa được khởi tạo!");

    const direction = signal.action === 'LONG' ? '🔥 LONG' : '📉 SHORT';
    const emoji = signal.action === 'LONG' ? '🟢' : '🔴';

    if (signal.action === 'NEUTRAL') {
        let msg = `🛰 <b>${escapeHTML(status)}</b>\n`;
        msg += `───────────────────\n`;
        msg += `💰 <b>Mã</b>: <code>${symbol}</code> (${timeframe})\n`;
        msg += `⚪ <b>Trạng thái</b>: NEUTRAL\n`;
        msg += `🔍 <b>Lý do</b>: <i>${escapeHTML(signal.reason)}</i>\n`;
        msg += `───────────────────`;
        return await bot.telegram.sendMessage(chatId, msg, { parse_mode: 'HTML' });
    }

    let message = `
${emoji} <b>${symbol} ${timeframe.toUpperCase()}</b> ${direction} ${emoji}

📍 <b>Entry (Grok)</b>: <code>${signal.finalEntry || 'Market Price'}</code>
🎯 <b>Take Profit</b>: <code>${signal.finalTP}</code>
🛑 <b>Stop Loss</b>: <code>${signal.finalSL}</code>

💰 <b>Position Size</b>: <code>${signal.positionSizeUSDT} USDT</code> (Lev ${signal.leverage}x)
📊 <b>Risk</b>: <code>${signal.riskPercent}%</code>
🔍 <b>Lý do</b>: <i>${escapeHTML(signal.reason || signal.type)}</i>

${signal.experts ? signal.experts.map(e => `👤 <b>${e.name}:</b> ${escapeHTML(e.action)}`).join('\n') : ''}

⏱ <i>${new Date().toLocaleString('vi-VN')}</i>

#${symbol.replace(/[^a-zA-Z]/g, '')} #Futures #AISniper
    `.trim();

    try {
        await bot.telegram.sendMessage(chatId, message, { parse_mode: 'HTML' });
        console.log(`✅ Đã gửi Signal chi tiết cho ${symbol}`);
    } catch (e) {
        console.error("❌ [TELEGRAM ERROR] Lỗi gửi Signal:", e.message);
    }
}

async function sendCustomMessage(text) {
    if (!bot) return;
    try {
        await bot.telegram.sendMessage(chatId, text, { parse_mode: 'HTML' });
    } catch (e) {
        console.error('❌ [TELEGRAM] Lỗi gửi Custom Message:', e.message);
    }
}

module.exports = { init, sendSignalNotification, sendCustomMessage };
