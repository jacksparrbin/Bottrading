const axios = require('axios');
require('dotenv').config();

/**
 * Hàm gọi AI VẠN NĂNG (Grok-4.20 / OpenAI / Alibaba Intl)
 */
async function callAI(name, config, marketData) {
    const { key, url, model } = config;
    const d = marketData.data;
    const safeFix = (val, n = 2) => (val !== undefined && val !== null) ? val.toFixed(n) : "N/A";

    if (!key || key.startsWith('YOUR_')) return { action: "NEUTRAL", error: "Missing Key" };
    
    const prompt = `
BẠN LÀ CHUYÊN GIA PHÂN TÍCH FUTURES LẠNH LÙNG (COLD QUANT TRADER): ${name}.
NHIỆM VỤ: PHÂN TÍCH ${marketData.symbol} (${marketData.timeframe}).

DỮ LIỆU ĐẦU VÀO:
- Giá hiện tại: ${safeFix(d.price)}
- EMA Stack (9/21/50/200): ${safeFix(d.ema9)} / ${safeFix(d.ema21)} / ${safeFix(d.ema50)} / ${safeFix(d.ema200)}
- RSI (14): ${safeFix(d.rsi)}
- MACD Hist: ${safeFix(d.macd?.histogram, 4)}

BẮT BUỘC TUYỂN THỦ QUY TẮC PHÂN TÍCH:
1. PHẢI đối chiếu đầy đủ EMA (Xu hướng), RSI (Động lượng) và MACD (Sức mạnh).
2. Đưa ra quyết định LONG/SHORT/NEUTRAL quyết đoán nhất.
3. Đề xuất mức Entry, Take Profit (3 mức: TP1, TP2, TP3) và Stop Loss (SL) dựa trên biến động hiện tại.

BẮT BUỘC TRẢ VỀ JSON CHÍNH XÁC:
{
  "action": "LONG/SHORT/NEUTRAL",
  "entry": 0.0,
  "tp1": 0.0,
  "tp2": 0.0,
  "tp3": 0.0,
  "sl": 0.0,
  "reason": "EMA: [Trạng thái] | RSI: [Trạng thái] | MACD: [Trạng thái] -> KẾT LUẬN."
}
Chỉ trả về JSON, không thêm lời văn nào khác.
`;

    try {
        let body = {};
        if (url && url.includes("/responses")) {
            body = { model, input: prompt };
        } else {
            body = { model: model || "deepseek-chat", messages: [{ role: "user", content: prompt }] };
        }

        const response = await axios.post(url, body, {
            headers: { 'Authorization': `Bearer ${key.trim()}`, 'Content-Type': 'application/json' },
            timeout: 30000 
        });
        
        const data = response.data;
        let candidates = [];

        if (typeof data === 'object') {
            candidates.push(JSON.stringify(data));
            if (data.output && Array.isArray(data.output)) {
                data.output.forEach(o => {
                    if (o.content && Array.isArray(o.content)) {
                        o.content.forEach(c => { if (c.text) candidates.push(c.text); });
                    }
                });
            }
            if (data.choices && data.choices[0]?.message?.content) {
                candidates.push(data.choices[0].message.content);
            }
        }

        let resultObj = null;
        for (let str of candidates.reverse()) {
            const start = str.indexOf('{');
            const end = str.lastIndexOf('}');
            if (start !== -1 && end !== -1 && end > start) {
                try {
                    const candidateStr = str.substring(start, end + 1);
                    const parsed = JSON.parse(candidateStr);
                    if (parsed.action) {
                        resultObj = parsed;
                        break;
                    }
                } catch (e) { continue; }
            }
        }

        if (resultObj) {
            console.log(`✅ [THÀNH CÔNG ${name}]: Phán định ${resultObj.action}`);
            return { ...resultObj, name };
        } else {
            throw new Error("Không thể trích xuất JSON action.");
        }
    } catch (e) {
        console.error(`❌ [LỖI ${name}]: ${e.message}`);
        return { action: "NEUTRAL", error: true, reason: e.message };
    }
}

async function runConsensus(marketData) {
    const expertsConfig = [
        { name: "Exp 1 (Grok-4.20-Sniper)", key: process.env.GROK_API_KEY, url: process.env.GROK_URL, model: process.env.GROK_MODEL },
        { name: "Exp 2 (Qwen-International)", key: process.env.QWEN_API_KEY, url: process.env.QWEN_URL, model: process.env.QWEN_MODEL },
        { name: "Exp 3 (ChatGPT-4o)", key: process.env.OPENAI_API_KEY, url: process.env.OPENAI_URL, model: process.env.OPENAI_MODEL },
        { name: "Exp 4 (DeepSeek)", key: process.env.DEEPSEEK_API_KEY, url: process.env.DEEPSEEK_URL, model: "deepseek-chat" }
    ];
    
    const results = [];
    for (const config of expertsConfig) {
        const res = await callAI(config.name, config, marketData);
        results.push(res);
        await new Promise(r => setTimeout(r, 2000));
    }

    const validResults = results.filter(r => !r.error && r.action !== "NEUTRAL");
    const longs = validResults.filter(r => r.action === 'LONG');
    const shorts = validResults.filter(r => r.action === 'SHORT');

    let type = 'NEUTRAL';
    let bestSignal = null;
    let grokExpert = results.find(r => r.name.includes("Grok"));

    if (longs.length >= 3) {
        type = 'LONG FIRE 🔥';
        // ƯU TIÊN LẤY THÔNG SỐ CỦA GROK NẾU GROK ĐỒNG THUẬN LONG
        bestSignal = (grokExpert && grokExpert.action === 'LONG') ? grokExpert : longs[0];
    } else if (shorts.length >= 3) {
        type = 'SHORT DOWN 📉';
        // ƯU TIÊN LẤY THÔNG SỐ CỦA GROK NẾU GROK ĐỒNG THUẬN SHORT
        bestSignal = (grokExpert && grokExpert.action === 'SHORT') ? grokExpert : shorts[0];
    }

    return { 
        type, 
        action: bestSignal ? bestSignal.action : 'NEUTRAL',
        entry: bestSignal ? bestSignal.entry : marketData.data.price,
        tp: bestSignal ? (bestSignal.tp1 || bestSignal.tp) : null, // Chỉ lấy 1 TP
        sl: bestSignal ? bestSignal.sl : null,
        reason: bestSignal ? bestSignal.reason : 'Không có sự đồng thuận mạnh mẽ.',
        experts: results, 
        count: Math.max(longs.length, shorts.length) 
    };
}

module.exports = { runConsensus };
