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
    
    // LỆNH TRUYỀN: KỶ LUẬT THẾP VÀ QUY TẮC "TAM GIÁC SẮT" (CHỈ DỮ LIỆU - KHÔNG CẢM XÚC)
    const prompt = `
    BẠN LÀ CHUYÊN GIA PHÂN TÍCH ĐỊNH LƯỢNG LẠNH LÙNG (COLD QUANT ANALYST): ${name}.
    NHIỆM VỤ: PHÂN TÍCH ${marketData.symbol} (${marketData.timeframe}).
    DỮ LIỆU ĐẦU VÀO:
    - Giá hiện tại: ${safeFix(d.price)}
    - EMA Stack (9/21/50/200): ${safeFix(d.ema9)} / ${safeFix(d.ema21)} / ${safeFix(d.ema50)} / ${safeFix(d.ema200)}
    - RSI (14): ${safeFix(d.rsi)}
    - MACD Hist: ${d.macd?.histogram.toFixed(4) || "N/A"}

    BẮT BUỘC TUYỂN THỦ QUY TẮC PHÂN TÍCH:
    1. PHẢI đối chiếu đầy đủ và CÂN NHẮC TRỌNG SỐ của cả 3 chỉ báo: EMA (Xu hướng), RSI (Động lượng) và MACD (Tiền tệ). KHÔNG bỏ sót cái nào.
    2. NẾU các chỉ báo mâu thuẫn (Ví dụ: Giá dưới EMA 200 nhưng RSI quá bán và MACD đảo chiều xanh): Hãy dùng bản lĩnh chuyên gia để TRỌNG SỐ và đưa ra KẾT LUẬN CUỐI CÙNG hỏa lực nhất.
    3. HÀNH ĐỘNG LONG/SHORT/NEUTRAL phải là kết quả của sự cân não kỹ lưỡng, KHÔNG phán hời hợt.
    4. KHÔNG cảm xúc, KHÔNG lan man. Phần lý do (reason) phải liệt kê trạng thái của 3 chỉ báo và tóm lược logic chốt hạ kèo.

    JSON FORMAT:
    {
      "action": "LONG/SHORT/NEUTRAL",
      "entry": 0.0,
      "tp": 0.0,
      "sl": 0.0,
      "reason": "EMA: [Trạng thái] | RSI: [Trạng thái] | MACD: [Trạng thái] -> KẾT LUẬN."
    }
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

        // HỐT TẤT CẢ DỮ LIỆU KHẢ NGHI (CHIẾN THUẬT ĐÀO HẦM)
        if (typeof data === 'object') {
            candidates.push(JSON.stringify(data));
            // Chuẩn Responses (Grok-4.20)
            if (data.output && Array.isArray(data.output)) {
                data.output.forEach(o => {
                    if (o.content && Array.isArray(o.content)) {
                        o.content.forEach(c => { if (c.text) candidates.push(c.text); });
                    }
                });
            }
            // Chuẩn OpenAI / OpenRouter
            if (data.choices && data.choices[0]?.message?.content) {
                candidates.push(data.choices[0].message.content);
            }
        }

        let resultObj = null;
        for (let str of candidates.reverse()) {
            // TÌM VỊ TRÍ { VÀ } ĐẦU CUỐI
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
            console.error(`❌ [LOG NỘI TẠNG ${name}]:`, JSON.stringify(data).substring(0, 500));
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

    const validResults = results.filter(r => !r.error);
    const longs = validResults.filter(r => r.action === 'LONG');
    const shorts = validResults.filter(r => r.action === 'SHORT');

    let type = 'NEUTRAL';
    if (longs.length >= 3) type = 'LONG 🔥';
    else if (shorts.length >= 3) type = 'SHORT 📉';
    else type = 'THỊ TRƯỜNG DÈ CHỪNG';

    return { type, experts: results, count: Math.max(longs.length, shorts.length) };
}

module.exports = { runConsensus };
