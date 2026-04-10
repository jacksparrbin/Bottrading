const ccxt = require('ccxt');

// Khởi tạo Binance Futures (USDS-M) cho BTC, ETH, XAU
const binanceFutures = new ccxt.binanceusdm({ 
    enableRateLimit: true,
    timeout: 10000 
});

/**
 * Lấy nến OHLCV từ sàn (Hút tối đa 1000 cây nến)
 */
async function fetchOHLCV(exchange, symbol, timeframe, limit = 1000) {
    try {
        return await exchange.fetchOHLCV(symbol, timeframe, undefined, limit);
    } catch (e) {
        console.error(`❌ [DATA ERROR] Không lấy được ${symbol} (${timeframe}):`, e.message);
        return [];
    }
}

/**
 * Quét theo YÊU CẦU RIÊNG BIỆT (Tiết kiệm Token AI)
 */
async function getMarketSnapshot(targetSymbol = null, targetTimeframe = null) {
    const assets = [
        { exchange: binanceFutures, symbol: 'BTC/USDT:USDT', timeframes: ['30m', '1h', '4h'] },
        { exchange: binanceFutures, symbol: 'ETH/USDT:USDT', timeframes: ['30m', '1h', '4h'] },
        { exchange: binanceFutures, symbol: 'XAU/USDT:USDT', timeframes: ['30m', '1h', '4h'] }
    ];

    const results = [];
    const { calculateIndicators } = require('./indicators');

    // Lọc Symbol theo lệnh của Boss
    const filteredAssets = targetSymbol 
        ? assets.filter(a => a.symbol.includes(targetSymbol.toUpperCase())) 
        : assets;

    for (const asset of filteredAssets) {
        // Lọc Khung giờ theo lệnh của Boss
        const timeframesToScan = targetTimeframe ? [targetTimeframe] : asset.timeframes;
        
        for (const tf of timeframesToScan) {
            const candles = await fetchOHLCV(asset.exchange, asset.symbol, tf, 1000);
            console.log(`📊 Đang quét ${asset.symbol} (${tf})... Dữ liệu: ${candles.length} nến.`);
            
            if (candles && candles.length >= 200) { 
                const indicators = calculateIndicators(candles);
                results.push({
                    symbol: asset.symbol,
                    timeframe: tf,
                    data: indicators
                });
            } else {
                console.warn(`⚠️ BỎ QUA ${asset.symbol} (${tf}): Chỉ lấy được ${candles?.length || 0} nến (Yêu cầu >= 200).`);
            }
        }
    }
    return results;
}

module.exports = { getMarketSnapshot };
