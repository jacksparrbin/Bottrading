/**
 * Điều chỉnh TP/SL theo tỷ lệ RR = 1 : 1.2
 */
function adjustTPSL(signal, currentPrice) {
    if (!signal || signal.action === 'NEUTRAL' || !signal.action) {
        return signal;
    }

    const entry = signal.entry || currentPrice;
    let sl = signal.sl;

    // Nếu AI không đưa SL → đặt SL mặc định 1%
    if (!sl) {
        sl = signal.action === 'LONG' 
            ? entry * 0.99 
            : entry * 1.01;
    }

    const distanceToSL = Math.abs(entry - sl);
    const requiredDistanceToTP = distanceToSL * 1.2;   // Tỷ lệ 1.2 : 1

    let finalTP;

    // Ưu tiên các mức TP mà AI trả về
    let aiTP = signal.tp1 || signal.tp2 || signal.tp3 || signal.tp;

    if (aiTP) {
        const currentDistance = Math.abs(aiTP - entry);
        // Nếu TP của AI chưa đủ xa (RR thấp) → điều chỉnh lại cho đạt chuẩn 1.2
        if (currentDistance < requiredDistanceToTP * 0.95) {   
            finalTP = signal.action === 'LONG'
                ? entry + requiredDistanceToTP
                : entry - requiredDistanceToTP;
        } else {
            finalTP = aiTP;
        }
    } else {
        // AI không đưa TP nào → tự tính mới theo tỷ lệ 1.2
        finalTP = signal.action === 'LONG'
            ? entry + requiredDistanceToTP
            : entry - requiredDistanceToTP;
    }

    return {
        ...signal,
        finalEntry: parseFloat(entry.toFixed(2)),
        finalTP: parseFloat(finalTP.toFixed(2)),
        finalSL: parseFloat(sl.toFixed(2)),
        rrRatio: "1 : 1.2",
        adjusted: true
    };
}

module.exports = { adjustTPSL };
