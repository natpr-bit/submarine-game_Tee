// =========================================================
// map.ts — Expanded 960px x 3,600m Deep-Ocean World & Camera
// =========================================================

namespace BathysphereMap {
    const WATER_LINE_ROW = 24
    const PIXELS_PER_METER = 0.35

    interface MapObject {
        x: number           // World X (-460 to +460)
        depth: number       // World Depth in meters (0 to 3600)
        kind: string        // "treasure" | "o2pod" | "wreck" | "vent" | "jelly"
        collected: boolean
    }

    // --- Expanded Landmarks & Collectibles across 960px x 3,600m ---
    let worldObjects: MapObject[] = [
        // Sunlight Zone (0 - 300m)
        { x: -340, depth: 65, kind: "treasure", collected: false },
        { x: -120, depth: 110, kind: "o2pod", collected: false },
        { x: 140, depth: 160, kind: "wreck", collected: false },
        { x: 380, depth: 240, kind: "treasure", collected: false },

        // Twilight Zone (300 - 1200m)
        { x: -410, depth: 420, kind: "jelly", collected: false },
        { x: -180, depth: 580, kind: "o2pod", collected: false },
        { x: 90, depth: 740, kind: "treasure", collected: false },
        { x: 320, depth: 910, kind: "jelly", collected: false },
        { x: -60, depth: 1100, kind: "o2pod", collected: false },

        // Midnight Zone (1200 - 2400m)
        { x: 260, depth: 1350, kind: "wreck", collected: false },
        { x: -320, depth: 1580, kind: "treasure", collected: false },
        { x: 40, depth: 1820, kind: "o2pod", collected: false },
        { x: 420, depth: 2050, kind: "jelly", collected: false },
        { x: -210, depth: 2280, kind: "treasure", collected: false },

        // Abyssal & Hadal Trench (2400 - 3600m)
        { x: -390, depth: 2550, kind: "vent", collected: false },
        { x: 180, depth: 2780, kind: "o2pod", collected: false },
        { x: -95, depth: 3020, kind: "treasure", collected: false },
        { x: 350, depth: 3260, kind: "vent", collected: false },
        { x: -260, depth: 3420, kind: "o2pod", collected: false },
        { x: 0, depth: 3580, kind: "treasure", collected: false }
    ]

    export function reset() {
        for (let obj of worldObjects) {
            obj.collected = false
        }
    }

    function getZoneStyle(depth: number): { name: string, waterCol: number, wallCol: number, accentCol: number } {
        if (depth < 300) {
            return { name: "SUNLIGHT", waterCol: 9, wallCol: 13, accentCol: 6 }
        } else if (depth < 1200) {
            return { name: "TWILIGHT", waterCol: 8, wallCol: 12, accentCol: 9 }
        } else if (depth < 2400) {
            return { name: "MIDNIGHT", waterCol: 12, wallCol: 15, accentCol: 8 }
        } else if (depth < 3200) {
            return { name: "ABYSSAL", waterCol: 15, wallCol: 11, accentCol: 10 }
        } else {
            return { name: "TRENCH", waterCol: 15, wallCol: 2, accentCol: 4 }
        }
    }

    // Camera-synced World X (-480..+480) to Screen X
    export function worldToScreenX(wx: number): number {
        let cameraX = BathysphereMovement.subX - (BathysphereMovement.subSprite.x - 80)
        return Math.round(80 + (wx - cameraX))
    }

    // Camera-synced World Depth (0..3600) to Screen Y
    export function worldToScreenY(wDepth: number): number {
        let subDepth = BathysphereMovement.subDepth
        let subScreenY = BathysphereMovement.subSprite.y
        return Math.round(subScreenY + (wDepth - subDepth) * PIXELS_PER_METER)
    }

    // --- Render Expanded Map Layers Behind Sprites ---
    scene.createRenderable(1, function (target: Image, camera: scene.Camera) {
        let depth = BathysphereMovement.subDepth
        let zone = getZoneStyle(depth)
        let surfaceScreenY = worldToScreenY(0)

        // 1. Sky & Ocean Background
        if (surfaceScreenY > WATER_LINE_ROW) {
            target.fillRect(0, 22, 160, surfaceScreenY - 22, 1)
            target.fillRect(0, surfaceScreenY, 160, 120 - surfaceScreenY, zone.waterCol)
            let waveShift = Math.floor(game.runtime() / 200) % 8
            for (let wx = -8; wx < 168; wx += 8) {
                target.drawLine(wx + waveShift, surfaceScreenY, wx + 4 + waveShift, surfaceScreenY - 1, 6)
            }
        } else {
            target.fillRect(0, 22, 160, 98, zone.waterCol)
        }

        // 2. Depth Grid Markers & Marine Snow Particles
        let firstMarker = Math.floor(Math.max(0, depth - 160) / 100) * 100
        for (let m = firstMarker; m <= depth + 220; m += 100) {
            if (m <= 0 || m > BathysphereMovement.MAX_DEPTH) continue
            let sy = worldToScreenY(m)
            if (sy > 23 && sy < 118) {
                target.drawLine(152, sy, 159, sy, zone.accentCol)
                if (m % 200 == 0) {
                    target.print(m + "m", 124, sy - 3, zone.accentCol)
                }
            }
        }

        // Parallax marine snow across the 960px map
        for (let i = 0; i < 22; i++) {
            let px = ((i * 73 - Math.round(BathysphereMovement.subX * 0.85)) % 160 + 160) % 160
            let py = 24 + (((i * 41 - Math.round(depth * PIXELS_PER_METER)) % 94 + 94) % 94)
            target.setPixel(px, py, zone.accentCol)
        }

        // 3. Left & Right Canyon Walls at -480 and +480
        let leftWallX = worldToScreenX(-BathysphereMovement.WORLD_HALF_WIDTH)
        let rightWallX = worldToScreenX(BathysphereMovement.WORLD_HALF_WIDTH)
        let wallTop = Math.max(23, surfaceScreenY)

        if (leftWallX > 0) {
            target.fillRect(0, wallTop, Math.min(160, leftWallX), 120 - wallTop, zone.wallCol)
            target.drawLine(leftWallX, wallTop, leftWallX, 120, zone.accentCol)
        }
        if (rightWallX < 160) {
            target.fillRect(Math.max(0, rightWallX), wallTop, 160 - Math.max(0, rightWallX), 120 - wallTop, zone.wallCol)
            target.drawLine(rightWallX, wallTop, rightWallX, 120, zone.accentCol)
        }

        // 4. Abyssal Seabed Floor at 3,600m
        let floorY = worldToScreenY(BathysphereMovement.MAX_DEPTH)
        if (floorY < 120) {
            target.fillRect(0, Math.max(23, floorY), 160, 120 - Math.max(23, floorY), 11)
            target.drawLine(0, floorY, 160, floorY, 4)
            target.print("TRENCH FLOOR 3600m", 26, Math.min(110, floorY + 4), 5)
        }

        // 5. Render Landmarks & Collectibles
        for (let obj of worldObjects) {
            if (obj.collected) continue
            let sx = worldToScreenX(obj.x)
            let sy = worldToScreenY(obj.depth)

            if (sx < -16 || sx > 176 || sy < 24 || sy > 124) continue

            if (obj.kind == "treasure") {
                target.fillRect(sx - 4, sy - 3, 8, 6, 5)
                target.drawRect(sx - 4, sy - 3, 8, 6, 4)
                target.setPixel(sx, sy, 1)
            } else if (obj.kind == "o2pod") {
                target.fillRect(sx - 3, sy - 4, 6, 8, 7)
                target.drawRect(sx - 3, sy - 4, 6, 8, 1)
                target.print("O2", sx - 5, sy - 11, 7)
            } else if (obj.kind == "wreck") {
                target.fillRect(sx - 10, sy - 4, 20, 8, 14)
                target.drawLine(sx - 12, sy + 4, sx + 12, sy + 4, 4)
                target.setPixel(sx - 4, sy - 1, 9)
                target.setPixel(sx + 4, sy - 1, 9)
            } else if (obj.kind == "jelly") {
                let bob = Math.round(Math.sin(game.runtime() / 300 + obj.x) * 2)
                target.fillRect(sx - 3, sy - 3 + bob, 6, 4, 10)
                target.drawLine(sx - 2, sy + 1 + bob, sx - 2, sy + 5 + bob, 3)
                target.drawLine(sx + 2, sy + 1 + bob, sx + 2, sy + 5 + bob, 3)
            } else if (obj.kind == "vent") {
                target.fillRect(sx - 5, sy - 4, 10, 8, 11)
                target.fillRect(sx - 2, sy - 6, 4, 3, 2)
                let sparkY = sy - 8 - (Math.floor(game.runtime() / 120) % 6)
                target.setPixel(sx, sparkY, 4)
            }
        }

        // 6. Submarine Headlight & Propeller Bubbles
        BathysphereMovement.drawEffects(target)

        // 7. Zone Tag + X-Coordinate Readout in Bottom-Left Corner
        target.print(zone.name + " X:" + Math.round(BathysphereMovement.subX), 3, 111, zone.accentCol)
    })

    // --- Collision & Pickup Check with Submarine ---
    game.onUpdateInterval(100, function () {
        let subX = BathysphereMovement.subX
        let subDepth = BathysphereMovement.subDepth

        for (let obj of worldObjects) {
            if (obj.collected) continue
            let dx = Math.abs(subX - obj.x)
            let dDepth = Math.abs(subDepth - obj.depth)

            if (dx < 20 && dDepth < 18) {
                if (obj.kind == "treasure") {
                    obj.collected = true
                    info.changeScoreBy(100)
                    music.baDing.play()
                } else if (obj.kind == "o2pod") {
                    obj.collected = true
                    info.changeScoreBy(50)
                    BathysphereHUD.reset()
                    music.powerUp.play()
                } else if (obj.kind == "wreck") {
                    obj.collected = true
                    info.changeScoreBy(250)
                    music.magicWand.play()
                }
            }
        }
    })
}