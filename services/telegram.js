const { Telegraf } = require('telegraf');
require('dotenv').config();

const bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN);
const chatId = process.env.TELEGRAM_CHAT_ID;

/**
 * Hàm lọc các ký tự độc hại gây lỗi Telegram (HTML Parse Error)
 */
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
 * Gửi thông báo kèo/báo cáo về Telegram với giao diện LUXURY
 */
async function sendSignalNotification(symbol, status, signal, timeframe = "N/A") {
    let message = `🚀 <b>${escapeHTML(status.toUpperCase())}</b>\n`;
    message += `───────────────────\n`;
    message += `💰 <b>MÃ GIAO DỊCH:</b> <code>${symbol}</code>\n`;
    message += `⏱ <b>KHUNG THỜI GIAN:</b> <code>${timeframe.toUpperCase()}</code>\n`;
    message += `🔥 <b>ĐỒNG THUẬN AI: ${signal.count || 0}/4 CHUYÊN GIA</b>\n\n`;

    signal.experts.forEach((exp) => {
        message += `👤 <b>${exp.name}:</b> ${exp.error ? '❌ LỖI ❌' : escapeHTML(exp.action)}\n`;
        if (exp.error) {
            message += `💬 <b>Lý do:</b> <i>${escapeHTML(exp.reason || 'Sàn không phản hồi')}</i>\n\n`;
        } else {
            if (exp.action !== 'NEUTRAL') {
                message += `📍 <b>Entry:</b> ${exp.entry} | 🎯 <b>TP:</b> ${exp.tp} | 🛑 <b>SL:</b> ${exp.sl}\n`;
            }
            message += `💬 <b>Reason:</b> <i>${escapeHTML(exp.reason)}</i>\n\n`;
        }
    });

    message += `───────────────────\n`;
    message += `🛡 <b>DYOR:</b> Quản lý vốn chặt chẽ!`;

    try {
        await bot.telegram.sendMessage(chatId, message, { parse_mode: 'HTML' });
    } catch (e) {
        console.error("❌ [TELEGRAM ERROR] Không gửi được tin nhắn:", e.message);
    }
}

module.exports = { sendSignalNotification };
