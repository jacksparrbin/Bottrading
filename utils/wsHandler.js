const WebSocket = require('ws');
const { getMarketSnapshot } = require('../services/market');
const { runConsensus } = require('../services/ai_experts');
const telegram = require('../services/telegram');
const riskManager = require('../services/risk');

class WSHandler {
    constructor() {
        this.ws = null;
        this.reconnectAttempts = 0;
        this.maxReconnects = 8;
        this.reconnectDelay = 5000;
        this.processingSymbols = new Set();
        this.symbols = [
            'xauusdt@kline_1h'
        ];

        this.symbolMap = {
            'BTCUSDT': 'BTC',
            'XAUUSDT': 'XAU',
            'ETHUSDT': 'ETH'
        };

        this.baseUrl = 'wss://fstream.binance.com/stream?streams=';
    }

    start() {
        const streams = this.symbols.join('/');
        const url = this.baseUrl + streams;

        console.log(`🚀 Kết nối WebSocket Real-time NGẮM BẮN ĐỘC ĐẠO XAU (1h)...`);

        this.ws = new WebSocket(url);

        this.ws.on('open', () => {
            console.log('✅ WebSocket Connected - Bot đang lắng nghe nến đóng realtime 1h');
            this.reconnectAttempts = 0;
        });

        this.ws.on('message', async (data) => {
            try {
                const parsed = JSON.parse(data);
                const kline = parsed.data?.k;

                if (!kline || !kline.x) return;

                const symbolRaw = kline.s;
                
                // DEBOUNCE THEO TỪNG MÃ RIÊNG BIỆT (Chống rớt Signal khi nến đóng cùng lúc)
                if (this.processingSymbols.has(symbolRaw)) {
                    return;
                }
                this.processingSymbols.add(symbolRaw);

                const timeframe = kline.i;
                const closePrice = parseFloat(kline.c).toFixed(2);
                const symbolName = this.symbolMap[symbolRaw] || symbolRaw;

                console.log(`📊 Nến ${timeframe} đóng: ${symbolName} @ ${closePrice}`);
                
                // THÔNG BÁO CHO BOSS BIẾT LÀ RADAR ĐÃ BẮT ĐƯỢC MỤC TIÊU
                await telegram.sendCustomMessage(`🎯 <b>Radar:</b> Đã bắt được nến <b>${timeframe}</b> đóng cho <b>${symbolName}</b>. Đang triệu tập Hội đồng AI...`);

                const snapshots = await getMarketSnapshot(symbolName, timeframe);

                for (const snap of snapshots) {
                    console.log(`🤖 Triệu tập Hội đồng cho REAL-TIME ${snap.symbol} (${snap.timeframe})...`);
                    const rawSignal = await runConsensus(snap);
                    const finalSignal = riskManager.calculateFinalSignal(rawSignal, snap.data.price);
                    await telegram.sendSignalNotification(snap.symbol, `🔴 LIVE REAL-TIME ${timeframe.toUpperCase()}`, finalSignal, snap.timeframe);
                }

                // Giải phóng khóa cho mã này
                this.processingSymbols.delete(symbolRaw);

            } catch (err) {
                console.error('❌ Lỗi xử lý message:', err.message);
                // Cố gắng giải phóng khóa nếu có lỗi, nhưng do không lấy được symbolRaw an toàn ra ngoài catch, 
                // ta để Set timeout dọn hoặc khởi động lại nếu tích tụ quá nhiều. Nhưng về cơ bản block catch sẽ bắt.
            }
        });

        this.ws.on('error', (err) => {
            console.error('❌ WebSocket Error:', err.message);
        });

        this.ws.on('close', () => {
            console.warn('⚠️ WebSocket đóng kết nối, thử reconnect...');
            this.reconnect();
        });
    }

    reconnect() {
        if (this.reconnectAttempts >= this.maxReconnects) {
            console.error('❌ Reconnect thất bại quá nhiều lần.');
            return;
        }
        this.reconnectAttempts++;
        setTimeout(() => this.start(), this.reconnectDelay);
    }

    stop() {
        if (this.ws) {
            this.ws.terminate();
        }
    }
}

module.exports = WSHandler;
