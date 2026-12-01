// =========================================================
// hud.ts — Challenging Deep-Dive HUD & Submarine O2 Physics
// =========================================================

namespace BathysphereHUD {
    export let o2 = 100             // Starts at 100% full cabin oxygen reserve
    let breathConsumption = 0       // Tracks metabolic O2 used by the crew while submerged

    export function reset() {
        breathConsumption = 0
        o2 = 100
    }

    // --- 1. CHALLENGING SUBMARINE BALLAST & OXYGEN PHYSICS ---
    game.onUpdateInterval(100, function () {
        let depth = BathysphereMovement.subDepth
        let water = BathysphereMovement.ballastWater

        if (depth > 2) {
            // Depth pressure multiplier: 1.0x at surface -> 1.75x at 3,600m trench floor
            let depthFactor = 1 + (depth / BathysphereMovement.MAX_DEPTH) * 0.75
            breathConsumption = Math.min(100, breathConsumption + 0.068 * depthFactor)
        } else {
            // Hatch/snorkel oxygen recharge when surfaced (depth <= 2m)
            breathConsumption = Math.max(0, breathConsumption - 1.5)
        }

        // Physical Air-Water Displacement (Ballast Tank Compression)
        let ballastAirShift = (water - 50) * 0.25
        o2 = Math.clamp(0, 100, 100 - breathConsumption - ballastAirShift)

        // Game Over when breathable O2 is completely depleted underwater
        if (o2 <= 0 && depth > 2) {
            game.over(false, effects.bubbles)
        }
    })

    // --- 2. FIXED TOP INFORMATION SCREEN ---
    game.onPaint(function () {
        let depth = Math.round(BathysphereMovement.subDepth)
        let water = Math.round(BathysphereMovement.ballastWater)
        let currentO2 = Math.round(o2)

        screen.fillRect(0, 0, 160, 22, 15)
        screen.drawLine(0, 22, 160, 22, 8)

        // TOP-LEFT: DEPTH
        let depthColor = depth > 3100 ? 2 : (depth > 2000 ? 4 : 9)
        screen.print("DPT:" + depth + "m", 4, 3, depthColor)

        // TOP-RIGHT: SCORE
        let scoreText = "SCR:" + info.score()
        screen.print(scoreText, 156 - (scoreText.length * 6), 3, 5)

        // BOTTOM-LEFT: O2 (with blinking low-oxygen warning)
        let o2LabelColor = (currentO2 <= 25 && Math.idiv(game.runtime(), 250) % 2 == 0) ? 2 : 1
        screen.print("O2", 4, 12, o2LabelColor)
        screen.drawRect(18, 12, 42, 7, 1)
        let o2Width = Math.map(currentO2, 0, 100, 0, 40)
        let o2Color = currentO2 > 25 ? 7 : 2
        screen.fillRect(19, 13, o2Width, 5, o2Color)

        // BOTTOM-RIGHT: WATER (Ballast Tank Flood %)
        screen.print("H2O", 76, 12, 1)
        screen.drawRect(96, 12, 42, 7, 1)
        let waterWidth = Math.map(water, 0, 100, 0, 40)
        let waterColor = water < 80 ? 6 : 4
        screen.fillRect(97, 13, waterWidth, 5, waterColor)

        screen.print(water + "%", 140, 12, waterColor)
    })
}