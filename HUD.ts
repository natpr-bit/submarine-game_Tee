// =========================================================
// hud.ts — Balanced Deep-Dive HUD & Submarine O2 Physics
// =========================================================

namespace BathysphereHUD {
    export let o2 = 100             // Starts at 100% full cabin oxygen reserve
    let breathConsumption = 0       // Tracks metabolic O2 used by the crew while submerged

    // Reset or refill cabin oxygen (called on game reset or O2 pod pickup)
    export function reset() {
        breathConsumption = 0
        o2 = 100
    }

    // --- 1. BALANCED SUBMARINE BALLAST & OXYGEN PHYSICS ---
    game.onUpdateInterval(100, function () {
        let depth = BathysphereMovement.subDepth
        let water = BathysphereMovement.ballastWater

        // Crew consumes oxygen slowly while submerged (depth > 2m)
        // Tuned for ~4.5 minutes of dive time to reach 2,840m and return
        if (depth > 2) {
            // Subtle depth pressure factor: 1.0x at surface -> 1.5x at 2,840m
            let depthFactor = 1 + (depth / BathysphereMovement.MAX_DEPTH) * 0.5
            breathConsumption = Math.min(100, breathConsumption + 0.022 * depthFactor)
        } else {
            // Fast snorkel/hatch oxygen recharge when surfaced (depth <= 2m)
            breathConsumption = Math.max(0, breathConsumption - 1.2)
        }

        // Physical Air-Water Displacement (Ballast Tank Compression):
        // Flooding ballast tanks above neutral (50%) vents/compresses up to 12.5% reserve air;
        // Pumping air (below 50%) restores that margin.
        let ballastAirShift = (water - 50) * 0.25
        o2 = Math.clamp(0, 100, 100 - breathConsumption - ballastAirShift)

        // Game Over only when breathable O2 is completely depleted underwater
        if (o2 <= 0 && depth > 2) {
            game.over(false, effects.bubbles)
        }
    })

    // --- 2. FIXED TOP INFORMATION SCREEN (Fits above WATER_LINE_ROW = 24) ---
    game.onPaint(function () {
        let depth = Math.round(BathysphereMovement.subDepth)
        let water = Math.round(BathysphereMovement.ballastWater)
        let currentO2 = Math.round(o2)

        // Dashboard background (22px tall so it never covers your wave line at y = 24)
        screen.fillRect(0, 0, 160, 22, 15) // Black panel
        screen.drawLine(0, 22, 160, 22, 8) // Dark blue bottom border

        // TOP-LEFT: DEPTH (with crush-depth color warning)
        let depthColor = depth > 2400 ? 2 : (depth > 1500 ? 4 : 9) // Red near 2840m crush depth
        screen.print("DPT:" + depth + "m", 4, 3, depthColor)

        // TOP-RIGHT: SCORE
        let scoreText = "SCR:" + info.score()
        screen.print(scoreText, 156 - (scoreText.length * 6), 3, 5) // Yellow

        // BOTTOM-LEFT: O2 (Cabin Oxygen Reserve)
        screen.print("O2", 4, 12, 1)
        screen.drawRect(18, 12, 42, 7, 1)
        let o2Width = Math.map(currentO2, 0, 100, 0, 40)
        let o2Color = currentO2 > 25 ? 7 : 2 // Green when safe, Red warning when <= 25%
        screen.fillRect(19, 13, o2Width, 5, o2Color)

        // BOTTOM-RIGHT: WATER (Ballast Tank Flood %)
        screen.print("H2O", 76, 12, 1)
        screen.drawRect(96, 12, 42, 7, 1)
        let waterWidth = Math.map(water, 0, 100, 0, 40)
        let waterColor = water < 80 ? 6 : 4 // Cyan normally, Orange when heavy dive (>80%)
        screen.fillRect(97, 13, waterWidth, 5, waterColor)

        // Numeric Water % readout
        screen.print(water + "%", 140, 12, waterColor)
    })
}// Add your code here
