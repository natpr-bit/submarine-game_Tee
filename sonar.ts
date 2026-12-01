// =========================================================
// sonar.ts — Debugged World-Space Sonar, Random Targets & Seafloor Beacon
// Requires: movement.ts
// =========================================================

namespace BathysphereSonar {
    export interface AbyssalObject {
        name: string
        worldX: number      // World horizontal coordinate (-440 to +440)
        worldDepth: number  // World depth in meters (120 to MAX_DEPTH)
        revealed: boolean   // True once hit by a sonar ping or close approach
        scanned: boolean    // True once scanned by the submarine
        isBeacon: boolean
        color: number
    }

    // --- Sonar State & Tactical Settings ---
    export let active = false
    export let radius = 0
    export let originX = 80
    export let originY = 56
    export let cooldown = 0
    export let scannedCount = 0
    export let beaconScanned = false
    export let lastEventBanner = ""
    export let bannerTimer = 0
    let compassTimer = 0    // Shows directional hint toward beacon after pinging

    const MAX_RADIUS = 76
    const PING_COOLDOWN = 30
    const EXPAND_SPEED = 3.2
    const PIXELS_PER_METER = 0.35   // Matches map.ts vertical depth scale
    const WATER_LINE_ROW = 24       // Keeps all sonar graphics below the 22px HUD

    const OBJECT_TEMPLATES = [
        { name: "Sunken Buoy", color: 4 },
        { name: "Giant Squid", color: 2 },
        { name: "Hydrothermal Vent", color: 5 },
        { name: "Whale Fall", color: 13 },
        { name: "Manganese Nodules", color: 11 },
        { name: "Abyssal Drone", color: 7 },
        { name: "Ancient Amphora", color: 4 },
        { name: "Anglerfish Nest", color: 10 },
        { name: "Cold Seep Brine", color: 6 },
        { name: "Sunken Bathyscaphe", color: 9 }
    ]

    export let targets: AbyssalObject[] = []

    // --- Camera-Synced World-to-Screen Projection ---
    function worldToScreenX(wx: number): number {
        let cameraX = BathysphereMovement.subX - (BathysphereMovement.subSprite.x - 80)
        return Math.round(80 + (wx - cameraX))
    }

    function worldToScreenY(wDepth: number): number {
        let subDepth = BathysphereMovement.subDepth
        let subScreenY = BathysphereMovement.subSprite.y
        return Math.round(subScreenY + (wDepth - subDepth) * PIXELS_PER_METER)
    }

    // --- Spawn Random Map Objects + Seafloor Research Beacon ---
    export function spawnRandomTargets() {
        targets = []

        // Keep spawn bounds safely inside BathysphereMovement.WORLD_HALF_WIDTH (480)
        let maxHalfW = Math.max(60, BathysphereMovement.WORLD_HALF_WIDTH - 40)
        let maxDepth = BathysphereMovement.MAX_DEPTH

        // 1. Spawn 10 exploration targets across the entire ocean column
        for (let i = 0; i < OBJECT_TEMPLATES.length; i++) {
            let tpl = OBJECT_TEMPLATES[i]
            let wx = 0
            let wDepth = 0

            for (let attempt = 0; attempt < 25; attempt++) {
                wx = randint(-maxHalfW, maxHalfW)
                wDepth = randint(120, maxDepth - 220)
                let validSpot = true

                for (let existing of targets) {
                    if (Math.abs(existing.worldX - wx) < 60 && Math.abs(existing.worldDepth - wDepth) < 200) {
                        validSpot = false
                        break
                    }
                }
                if (validSpot) break
            }

            targets.push({
                name: tpl.name,
                worldX: wx,
                worldDepth: wDepth,
                revealed: false,
                scanned: false,
                isBeacon: false,
                color: tpl.color
            })
        }

        // 2. Spawn RESEARCH BEACON resting directly on the seafloor (MAX_DEPTH)
        targets.push({
            name: "RESEARCH BEACON",
            worldX: randint(-maxHalfW + 40, maxHalfW - 40),
            worldDepth: maxDepth,
            revealed: false,
            scanned: false,
            isBeacon: true,
            color: 5
        })
    }

    export function reset() {
        active = false
        radius = 0
        cooldown = 0
        scannedCount = 0
        beaconScanned = false
        lastEventBanner = ""
        bannerTimer = 0
        compassTimer = 0
        spawnRandomTargets()
    }

    // Initialize targets immediately when loaded
    spawnRandomTargets()

    // --- Fire Active Sonar Pulse ([A] Button / Space / Z) ---
    export function ping(): boolean {
        if (cooldown > 0) return false
        active = true
        radius = 6
        originX = Math.round(BathysphereMovement.subSprite.x)
        originY = Math.round(BathysphereMovement.subSprite.y)
        cooldown = PING_COOLDOWN
        compassTimer = 150 // Show beacon bearing indicator for ~5 seconds

        music.playTone(880, 50)
        music.playTone(1320, 80)
        return true
    }

    controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
        ping()
    })

    // --- Frame Update: Ring Expansion & Proximity Scanning ---
    export function update() {
        if (cooldown > 0) cooldown--
        if (bannerTimer > 0) bannerTimer--
        if (compassTimer > 0) compassTimer--

        let subScreenX = Math.round(BathysphereMovement.subSprite.x)
        let subScreenY = Math.round(BathysphereMovement.subSprite.y)

        // 1. Expand sonar ring & reveal any targets touched by the wave
        if (active) {
            radius += EXPAND_SPEED
            for (let obj of targets) {
                if (obj.revealed) continue
                let sx = worldToScreenX(obj.worldX)
                let sy = worldToScreenY(obj.worldDepth)

                if (sx < -16 || sx > 176 || sy < WATER_LINE_ROW || sy > 122) continue

                let dx = sx - originX
                let dy = sy - originY
                let dist = Math.sqrt(dx * dx + dy * dy)

                if (dist <= MAX_RADIUS && Math.abs(dist - radius) < 12) {
                    obj.revealed = true
                    music.playTone(660, 45)
                }
            }
            if (radius >= MAX_RADIUS) {
                active = false
            }
        }

        // 2. Proximity Scan Check (Works even if player swims directly onto an unpinged object)
        for (let obj of targets) {
            if (obj.scanned) continue
            let sx = worldToScreenX(obj.worldX)
            let sy = worldToScreenY(obj.worldDepth)
            let dx = Math.abs(sx - subScreenX)
            let dy = Math.abs(sy - subScreenY)

            if (dx < 20 && dy < 18) {
                obj.revealed = true
                obj.scanned = true
                music.playTone(1046, 110)

                if (obj.isBeacon) {
                    beaconScanned = true
                    info.changeScoreBy(500)
                    lastEventBanner = "BEACON SCANNED! +500"
                } else {
                    scannedCount++
                    info.changeScoreBy(150)
                    lastEventBanner = "FOUND: " + obj.name.toUpperCase()
                }
                bannerTimer = 110
            }
        }
    }

    // --- Render Sonar Rings, World Targets, Seafloor Beacon & Compass ---
    export function draw(img: Image) {
        // 1. Expanding Sonar Wave Rings
        if (active) {
            let r = Math.round(radius)
            img.drawCircle(originX, originY, r, 7)          // Bright Green outer pulse
            if (r > 8) {
                img.drawCircle(originX, originY, r - 6, 6)  // Cyan inner echo
            }
        }

        let beaconObj: AbyssalObject = null

        // 2. Render World Targets & Seafloor Research Beacon
        for (let obj of targets) {
            if (obj.isBeacon) beaconObj = obj

            let sx = worldToScreenX(obj.worldX)
            let sy = worldToScreenY(obj.worldDepth)

            // Keep strictly inside the playable ocean viewport (below the 22px HUD)
            if (sx < -14 || sx > 174 || sy < WATER_LINE_ROW || sy > 116) continue

            if (obj.revealed) {
                let c = obj.scanned ? 7 : obj.color
                if (obj.isBeacon) {
                    // Seafloor Research Beacon anchored at MAX_DEPTH
                    img.fillRect(sx - 6, sy - 5, 13, 9, c)
                    img.drawRect(sx - 8, sy - 7, 17, 13, 1)
                    // Blinking red strobe on top of beacon mast
                    if (Math.idiv(game.runtime(), 220) % 2 == 0) {
                        img.fillCircle(sx, sy - 9, 2, 2)
                    }
                    img.print("BEACON", sx - 17, Math.max(WATER_LINE_ROW, sy - 17), 1, image.font5)
                } else {
                    img.fillCircle(sx, sy, 4, c)
                    img.drawCircle(sx, sy, 6, obj.scanned ? 7 : 1)
                    if (!obj.scanned) {
                        img.print("?", sx - 2, Math.max(WATER_LINE_ROW, sy - 12), 5, image.font5)
                    }
                }
            } else {
                // Faint unrevealed sonar echo blip (pulsing yellow dot for the seafloor beacon)
                if (obj.isBeacon) {
                    let pulseCol = Math.idiv(game.runtime(), 300) % 2 == 0 ? 5 : 4
                    img.fillRect(sx - 1, sy - 1, 3, 3, pulseCol)
                } else {
                    img.setPixel(sx, sy, 11)
                }
            }
        }

        // 3. Directional Beacon Bearing Indicator (shown after pinging until beacon is scanned)
        if (compassTimer > 0 && beaconObj != null && !beaconScanned) {
            let dx = beaconObj.worldX - BathysphereMovement.subX
            let dDepth = beaconObj.worldDepth - BathysphereMovement.subDepth
            let dirHint = "BCN "
            if (dx < -35) dirHint += "<"
            else if (dx > 35) dirHint += ">"
            if (dDepth > 60) dirHint += "v"

            img.print(dirHint, 122, 111, 5, image.font5)
        }

        // 4. Discovery Event Banner
        if (bannerTimer > 0 && lastEventBanner.length > 0) {
            let bannerW = lastEventBanner.length * 5 + 6
            let bx = Math.max(4, Math.round((160 - bannerW) / 2))
            img.fillRect(bx, 98, bannerW, 9, 15)
            img.drawRect(bx, 98, bannerW, 9, 7)
            img.print(lastEventBanner, bx + 3, 100, 1, image.font5)
        }
    }

    // --- Self-Running Hooks ---
    game.onUpdate(function () {
        update()
    })

    scene.createRenderable(5, function (target: Image, camera: scene.Camera) {
        draw(target)
    })
}