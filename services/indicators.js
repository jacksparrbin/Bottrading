const { EMA, RSI, MACD } = require('technicalindicators');

/**
 * Tính toán bộ 3 chỉ báo kinh điển: EMA Stack, RSI và MACD
 */
function calculateIndicators(candles) {
    if (!candles || candles.length < 200) return {};

    const closes = candles.map(c => c[4]);
    const price = closes[closes.length - 1];

    // 1. Tính toán EMA (9, 21, 50, 200)
    const ema9 = getLatestEMA(closes, 9);
    const ema21 = getLatestEMA(closes, 21);
    const ema50 = getLatestEMA(closes, 50);
    const ema200 = getLatestEMA(closes, 200);

    // 2. Tính toán RSI 14
    const rsiRaw = RSI.calculate({ values: closes, period: 14 });
    const rsi = rsiRaw[rsiRaw.length - 1];

    // 3. Tính toán MACD (12, 26, 9)
    const macdRaw = MACD.calculate({
        values: closes,
        fastPeriod: 12,
        slowPeriod: 26,
        signalPeriod: 9,
        SimpleMAOscillator: false,
        SimpleMASignal: false
    });
    const macd = macdRaw[macdRaw.length - 1];

    return { price, ema9, ema21, ema50, ema200, rsi, macd };
}

/**
 * Hàm phụ lấy giá trị EMA cuối cùng của một chu kỳ
 */
function getLatestEMA(values, period) {
    const results = EMA.calculate({ values, period });
    return results[results.length - 1];
}

module.exports = { calculateIndicators };
