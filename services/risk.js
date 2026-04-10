/**
 * Risk Management Module
 * Chịu trách nhiệm tính toán kích thước vị thế và tinh chỉnh các mức Entry/TP/SL
 */
class RiskManager {
    constructor() {
        this.defaultRiskPercent = 1.0; // Rủi ro 1% mỗi lệnh
        this.defaultLeverage = 10;     // Đòn bẩy mặc định
    }

    /**
     * Tính toán tín hiệu cuối cùng dựa trên rủi ro
     */
    calculateFinalSignal(aiSignal, currentPrice, balanceUSDT = 1000) {
        let entry = aiSignal.entry || currentPrice;
        let sl = aiSignal.sl;
        let tp1 = aiSignal.tp1;
        let tp2 = aiSignal.tp2;
        let tp3 = aiSignal.tp3;

        // Nếu AI không đưa SL -> Tự động đặt SL ~1.5% ngược chiều
        if (!sl) {
            sl = aiSignal.action === 'LONG' 
                ? entry * 0.985 
                : entry * 1.015;
        }

        // Tính kích thước vị thế (Position Size)
        // Công thức: Risk / Khoảng cách tới SL
        const riskAmount = balanceUSDT * (this.defaultRiskPercent / 100);
        const distanceToSL = Math.abs(entry - sl) / entry;
        
        // Tránh chia cho 0 hoặc khoảng cách quá nhỏ
        let positionSizeUSDT = distanceToSL > 0 
            ? (riskAmount / distanceToSL) 
            : (balanceUSDT * 0.1); 

        // Giới hạn đòn bẩy tối đa (Không vượt quá leverage cho phép)
        positionSizeUSDT = Math.min(positionSizeUSDT, balanceUSDT * this.defaultLeverage);

        return {
            ...aiSignal,
            finalEntry: parseFloat(entry.toFixed(2)),
            finalSL: parseFloat(sl.toFixed(2)),
            finalTP: tp1 ? parseFloat(tp1.toFixed(2)) : null,
            positionSizeUSDT: Math.floor(positionSizeUSDT),
            leverage: this.defaultLeverage,
            riskPercent: this.defaultRiskPercent
        };
    }
}

module.exports = new RiskManager();
