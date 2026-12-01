// =========================================================
// movement.ts — Balanced-Speed Hydrostatic Dive & Camera
// =========================================================

namespace BathysphereMovement {
    // --- Submarine State ---
    export let subX = 0             // World X (-480 to +480 -> 960px wide ocean)
    export let subDepth = 15        // Spawn slightly below surface (15m)
    export let vx = 0               // Horizontal velocity (px/s)
    export let vy = 0               // Vertical velocity (m/s, + = diving deeper)
    export let ballastWater = 50    // 0% (full air) to 100% (full H2O); 50% = neutral
    export let facingRight = true

    // --- Yellow Submarine Pixel Art (24x16) ---
    const subImgRight = img`
        . . . . . . . . . . 5 5 5 . . . . . . . . . . .
        . . . . . . . . . . 5 1 5 . . . . . . . . . . .
        . . . . . . . . . . 5 5 . . . . . . . . . . . .
        . . . . . . . . 5 5 5 5 5 . . . . . . . . . . .
        . . . . . . . 5 5 5 5 5 5 5 . . . . . . . . . .
        . . . 4 . . 5 5 5 5 5 5 5 5 5 5 5 . . . . . . .
        . . 4 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 . . . . .
        4 4 4 5 5 5 9 9 5 5 9 9 5 5 9 9 5 5 5 5 5 . . .
        . 4 5 5 5 5 9 1 5 5 9 1 5 5 9 1 5 5 5 5 5 5 . .
        4 4 4 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 . .
        . . 4 5 5 4 4 4 4 4 4 4 4 4 4 4 4 4 5 5 5 . . .
        . . . 4 . . 5 5 5 5 5 5 5 5 5 5 5 5 5 . . . . .
        . . . . . . . . 4 4 4 4 4 4 4 4 . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
    `

    const subImgLeft = img`
        . . . . . . . . . . . 5 5 5 . . . . . . . . . .
        . . . . . . . . . . . 5 1 5 . . . . . . . . . .
        . . . . . . . . . . . . 5 5 . . . . . . . . . .
        . . . . . . . . . . 5 5 5 5 5 . . . . . . . . .
        . . . . . . . . . 5 5 5 5 5 5 5 . . . . . . . .
        . . . . . . . 5 5 5 5 5 5 5 5 5 5 5 . . 4 . . .
        . . . . . 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 4 . .
        . . . 5 5 5 5 5 9 9 5 5 9 9 5 5 9 9 5 5 5 4 4 4
        . . 5 5 5 5 5 5 9 1 5 5 9 1 5 5 9 1 5 5 5 5 4 .
        . . 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 4 4 4
        . . . 5 5 5 4 4 4 4 4 4 4 4 4 4 4 4 4 5 5 4 . .
        . . . . . 5 5 5 5 5 5 5 5 5 5 5 5 5 . . 4 . . .
        . . . . . . . . 4 4 4 4 4 4 4 4 . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
    `

    // --- Expanded World & Balanced Hydrostatic Physics (~55% Slower) ---
    export const WORLD_HALF_WIDTH = 480 // 960px wide ocean (-480 to +480)
    export const MAX_DEPTH = 3600       // Abyssal trench depth (3,600m)
    const WATER_LINE_ROW = 24           // Matches the cyan wave row below HUD
    const SPAWN_DEPTH = 15              // Initial depth slightly below surface (15m)
    const SPAWN_SCREEN_Y = 56           // Balanced mid-screen vertical position

    const PUMP_RATE = 38                // Controlled ballast valve rate (%/s)
    const MOVE_ACCEL = 85               // Smooth horizontal thruster acceleration (px/s^2)
    const MAX_SPEED_X = 50              // Controlled horizontal cruise speed (px/s, ~55% slower)
    const WATER_FRICTION = 0.90         // Hydrodynamic glide

    // Progressive Hydrostatic Buoyancy (~55% slower vertical cruise)
    const BUOYANCY_FACTOR = 2.8         // Gentle acceleration curve
    const MAX_DIVE_SPEED = 145          // Controlled terminal dive/ascent speed (m/s)
    const QUADRATIC_DRAG_Y = 0.0045     // Smoothly caps terminal speed
    const LINEAR_DRAG_Y = 0.40          // Heavy added-mass water damping

    // --- Submarine Sprite Instance ---
    export let subSprite: Sprite = sprites.create(subImgRight, SpriteKind.Player)
    subSprite.setPosition(80, SPAWN_SCREEN_Y)
    subSprite.z = 10

    export function reset() {
        subX = 0
        subDepth = SPAWN_DEPTH
        vx = 0
        vy = 0
        ballastWater = 50
        facingRight = true
        subSprite.setImage(subImgRight)
        subSprite.setPosition(80, SPAWN_SCREEN_Y)
    }

    // Emergency Ballast Purge (proportional upward boost)
    export function blowBallast(): boolean {
        if (ballastWater <= 5) return false
        ballastWater = Math.max(0, ballastWater - 35)
        vy = Math.max(-MAX_DIVE_SPEED, vy - 50)
        return true
    }

    let lastStepTime = -1

    export function update(dt: number = 0.033) {
        let now = game.runtime()
        if (now == lastStepTime) return
        lastStepTime = now

        // 1. Horizontal Thrusters & Camera Panning Across Expanded 960px World
        if (controller.left.isPressed()) {
            vx = Math.max(-MAX_SPEED_X, vx - MOVE_ACCEL * dt)
            if (facingRight) {
                facingRight = false
                subSprite.setImage(subImgLeft)
            }
        } else if (controller.right.isPressed()) {
            vx = Math.min(MAX_SPEED_X, vx + MOVE_ACCEL * dt)
            if (!facingRight) {
                facingRight = true
                subSprite.setImage(subImgRight)
            }
        } else {
            vx *= WATER_FRICTION
            if (Math.abs(vx) < 0.5) vx = 0
        }

        // Advance world X and pan screen sprite within a central 44..116 comfort window
        subX = Math.clamp(-WORLD_HALF_WIDTH, WORLD_HALF_WIDTH, subX + vx * dt)
        subSprite.x += vx * dt
        if (subSprite.x < 44) {
            subSprite.x = 44
        } else if (subSprite.x > 116) {
            subSprite.x = 116
        }

        // 2. Ballast Tank Valve Controls (Up = Vent Water / Rise, Down = Flood Water / Dive)
        if (controller.up.isPressed()) {
            ballastWater = Math.max(0, ballastWater - PUMP_RATE * dt)
        }
        if (controller.down.isPressed()) {
            ballastWater = Math.min(100, ballastWater + PUMP_RATE * dt)
        }
        // Subtle deadzone snap around 50% for effortless neutral hover
        if (!controller.up.isPressed() && !controller.down.isPressed() && Math.abs(ballastWater - 50) < 2.5) {
            ballastWater = 50
        }

        // 3. Smooth Hydrostatic Buoyancy & Water Inertia
        let deltaBallast = (ballastWater - 50) / 50 // -1.0 to +1.0
        let curvedForce = Math.sign(deltaBallast) * Math.pow(Math.abs(deltaBallast), 1.35) * 50 * BUOYANCY_FACTOR
        let dragY = -QUADRATIC_DRAG_Y * vy * Math.abs(vy) - LINEAR_DRAG_Y * vy
        vy = Math.clamp(-MAX_DIVE_SPEED, MAX_DIVE_SPEED, vy + (curvedForce + dragY) * dt)

        // Smooth hydrodynamic braking when returning to neutral (50%)
        if (ballastWater == 50) {
            vy *= 0.92
            if (Math.abs(vy) < 1.0) vy = 0
        }

        subDepth += vy * dt

        // 4. Hard Surface & Abyssal Floor Clamping
        if (subDepth <= 0) {
            subDepth = 0
            if (vy < 0) vy = 0
        }
        if (subDepth > MAX_DEPTH) {
            subDepth = MAX_DEPTH
            if (vy > 0) vy = 0
        }

        // 5. Subtle Screen-Y Hydrodynamic Pitch/Heave
        let targetScreenY = SPAWN_SCREEN_Y + (vy / MAX_DIVE_SPEED) * 14
        subSprite.y += (targetScreenY - subSprite.y) * 0.08

        if (subSprite.top < WATER_LINE_ROW) {
            subSprite.top = WATER_LINE_ROW
        }
        if (subSprite.bottom > 106) {
            subSprite.bottom = 106
        }
    }

    // Self-running frame loop
    game.onUpdate(function () {
        update(0.033)
    })

    // Draw headlight beam & thruster bubbles strictly below row 24
    export function drawEffects(img: Image) {
        let cx = Math.round(subSprite.x)
        let cy = Math.round(subSprite.y)
        let dir = facingRight ? 1 : -1

        // Headlight cone from bow
        img.drawLine(cx + dir * 10, cy, cx + dir * 28, Math.max(WATER_LINE_ROW, cy - 5), 5)
        img.drawLine(cx + dir * 10, cy, cx + dir * 28, cy + 5, 5)

        // Propeller wake bubbles (never drawn above row 24)
        if (Math.abs(vx) > 2 || Math.abs(vy) > 3) {
            let bubbleY = Math.max(WATER_LINE_ROW + 1, cy + randint(-2, 2))
            img.setPixel(cx - dir * 13, bubbleY, 1)
            img.setPixel(cx - dir * 16, bubbleY, 6)
        }
    }
}