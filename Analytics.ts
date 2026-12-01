// =========================================================
// analytics.ts — Bulletproof Consent Screen & Playtest Telemetry
// Requires: movement.ts, hud.ts, sonar.ts, instruction.ts
// =========================================================

namespace BathysphereAnalytics {
    export let uiState = "CONSENT"
    export let consentGiven = false
    let cursorAllow = true
    let sessionActive = false

    // --- Tracked Playtest Metrics ---
    export let runCount = 0
    export let sessionStartMs = 0
    export let survivalSeconds = 0

    export let maxDepthReached = 0
    export let maxPressureMPa = 0
    export let ballastAdjustments = 0
    export let neutralTrimSeconds = 0
    export let lowO2CloseCalls = 0

    export let sonarPingsUsed = 0
    export let relicsScanned = 0
    export let beaconFound = false
    export let avgPingToScanSec = 0
    export let outcome = "IN PROGRESS"

    // Edge-detection flags (immune to onEvent conflicts across files)
    let prevLeft = false
    let prevRight = false
    let prevUp = false
    let prevDown = false
    let prevA = false
    let prevB = false

    let prevScanned = 0
    let lastPingTimeMs = -1
    let pingToScanSamples: number[] = []
    let wasInLowO2 = false
    let prevScreenState = "TITLE"

    export function confirmConsent() {
        if (uiState == "CONSENT") {
            consentGiven = cursorAllow
            uiState = "NONE"
            music.playTone(consentGiven ? 880 : 440, 80)
        } else if (uiState == "REPORT") {
            uiState = "NONE"
            music.playTone(520, 60)
        }
    }

    export function startRun() {
        if (!consentGiven) return
        runCount++
        sessionActive = true
        sessionStartMs = game.runtime()
        survivalSeconds = 0

        maxDepthReached = 0
        maxPressureMPa = 0
        ballastAdjustments = 0
        neutralTrimSeconds = 0
        lowO2CloseCalls = 0

        sonarPingsUsed = 0
        relicsScanned = 0
        beaconFound = false
        avgPingToScanSec = 0
        outcome = "ACTIVE"

        prevScanned = 0
        lastPingTimeMs = -1
        pingToScanSamples = []
        wasInLowO2 = false
    }

    export function exportReportToConsole() {
        if (!consentGiven) return
        let summary =
            "=== BATHYSPHERE TELEMETRY (RUN #" + runCount + ") ===\n" +
            "Outcome: " + outcome + " | Time: " + Math.round(survivalSeconds) + "s\n" +
            "Max Depth: " + Math.round(maxDepthReached) + "m (" + maxPressureMPa + " MPa)\n" +
            "Ballast Adjustments: " + ballastAdjustments + " | Hover Trim: " + Math.round(neutralTrimSeconds) + "s\n" +
            "Low-O2 Close Calls (<25%): " + lowO2CloseCalls + "\n" +
            "Sonar Pings: " + sonarPingsUsed + " | Scanned: " + relicsScanned + " | Beacon: " + (beaconFound ? "YES" : "NO") + "\n" +
            "Avg Ping->Scan Latency: " + avgPingToScanSec + "s"
        console.log(summary)
    }

    // --- Main Frame Loop: Handles Consent Input, Guide Arrow Flip & Telemetry ---
    game.onUpdate(function () {
        let leftNow = controller.left.isPressed()
        let rightNow = controller.right.isPressed()
        let upNow = controller.up.isPressed()
        let downNow = controller.down.isPressed()
        let aNow = controller.A.isPressed()
        let bNow = controller.B.isPressed()

        // 1. CONSENT SCREEN (Direct frame polling — cannot be blocked by other files)
        if (uiState == "CONSENT") {
            BathysphereIntro.screenState = "TITLE"
            BathysphereMovement.subDepth = 15
            BathysphereMovement.vx = 0
            BathysphereMovement.vy = 0
            BathysphereMovement.ballastWater = 50
            BathysphereMovement.subSprite.setFlag(SpriteFlag.Invisible, true)
            BathysphereHUD.reset()

            if ((leftNow && !prevLeft) || (upNow && !prevUp)) {
                cursorAllow = true
                music.playTone(587, 40)
            }
            if ((rightNow && !prevRight) || (downNow && !prevDown)) {
                cursorAllow = false
                music.playTone(523, 40)
            }
            if ((bNow && !prevB) || (aNow && !prevA)) {
                confirmConsent()
            }

            prevLeft = leftNow
            prevRight = rightNow
            prevUp = upNow
            prevDown = downNow
            prevA = aNow
            prevB = bNow
            return
        }

        // 2. REPORT OVERLAY INPUT
        if (uiState == "REPORT") {
            if ((bNow && !prevB) || (aNow && !prevA)) {
                uiState = "NONE"
                music.playTone(520, 60)
            }
            prevLeft = leftNow
            prevRight = rightNow
            prevUp = upNow
            prevDown = downNow
            prevA = aNow
            prevB = bNow
            return
        }

        // Left / Right Arrow Support on Guide Pages
        if (BathysphereIntro.screenState == "HELP_1" && rightNow && !prevRight) {
            BathysphereIntro.screenState = "HELP_2"
        } else if (BathysphereIntro.screenState == "HELP_2" && leftNow && !prevLeft) {
            BathysphereIntro.screenState = "HELP_1"
        }

        // 3. DETECT TRANSITION INTO ACTIVE GAMEPLAY ("PLAY")
        if (BathysphereIntro.screenState == "PLAY" && prevScreenState != "PLAY") {
            if (!sessionActive) {
                startRun()
            }
        }
        prevScreenState = BathysphereIntro.screenState

        // 4. TELEMETRY SAMPLING DURING ACTIVE DIVE
        if (consentGiven && BathysphereIntro.screenState == "PLAY") {
            let now = game.runtime()
            survivalSeconds = (now - sessionStartMs) / 1000

            let depth = BathysphereMovement.subDepth
            if (depth > maxDepthReached) {
                maxDepthReached = depth
                maxPressureMPa = Math.round((depth / 100) * 10) / 10
            }

            if ((upNow && !prevUp) || (downNow && !prevDown)) {
                ballastAdjustments++
            }

            if (Math.abs(BathysphereMovement.ballastWater - 50) <= 3 && depth > 10) {
                neutralTrimSeconds += 0.033
            }

            let currentO2 = BathysphereHUD.o2
            if (currentO2 < 25 && !wasInLowO2) {
                wasInLowO2 = true
            } else if (currentO2 > 30 && wasInLowO2) {
                lowO2CloseCalls++
                wasInLowO2 = false
            }

            // Track Spacebar (controller.A) Sonar Pings
            if (aNow && !prevA) {
                sonarPingsUsed++
                lastPingTimeMs = now
            }

            let totalScannedNow = BathysphereSonar.scannedCount + (BathysphereSonar.beaconScanned ? 1 : 0)
            if (totalScannedNow > prevScanned) {
                relicsScanned = BathysphereSonar.scannedCount
                beaconFound = BathysphereSonar.beaconScanned
                if (lastPingTimeMs > 0) {
                    let latency = (now - lastPingTimeMs) / 1000
                    if (latency <= 15) {
                        pingToScanSamples.push(latency)
                        let sum = 0
                        for (let s of pingToScanSamples) sum += s
                        avgPingToScanSec = Math.round((sum / pingToScanSamples.length) * 10) / 10
                    }
                }
                prevScanned = totalScannedNow
            }

            if (currentO2 <= 0 && depth > 2 && sessionActive) {
                outcome = "O2 DEPLETED"
                sessionActive = false
                exportReportToConsole()
            } else if (BathysphereSonar.beaconScanned && depth <= 3 && sessionActive) {
                outcome = "VICTORY"
                sessionActive = false
                exportReportToConsole()
            }
        }

        prevLeft = leftNow
        prevRight = rightNow
        prevUp = upNow
        prevDown = downNow
        prevA = aNow
        prevB = bNow
    })

    // --- Render Consent Screen & Telemetry Summary Overlay ---
    scene.createRenderable(30, function (target: Image, camera: scene.Camera) {
        if (uiState == "CONSENT") {
            target.fillRect(0, 0, 160, 120, 15)
            target.drawRect(3, 3, 154, 114, 6)

            target.fillRect(3, 3, 154, 14, 8)
            target.print("DATA & RESEARCH CONSENT", 11, 7, 5, image.font5)

            target.print("MAY WE COLLECT ANONYMOUS", 8, 23, 1, image.font5)
            target.print("GAMEPLAY DATA TO IMPROVE", 8, 31, 1, image.font5)
            target.print("THIS SIMULATOR?", 8, 39, 1, image.font5)

            target.print("WE TRACK ONLY:", 8, 51, 6, image.font5)
            target.print("- DIVE DEPTH & BALLAST", 8, 60, 9, image.font5)
            target.print("- SONAR PINGS & SCANS", 8, 68, 7, image.font5)
            target.print("- O2 SURVIVAL TIME", 8, 76, 4, image.font5)

            let allowFill = cursorAllow ? 7 : 12
            let allowBorder = cursorAllow ? 1 : 7
            target.fillRect(14, 89, 58, 14, allowFill)
            target.drawRect(14, 89, 58, 14, allowBorder)
            target.print("ALLOW", 28, 93, cursorAllow ? 15 : 7, image.font5)

            let declineFill = !cursorAllow ? 2 : 12
            let declineBorder = !cursorAllow ? 1 : 2
            target.fillRect(88, 89, 58, 14, declineFill)
            target.drawRect(88, 89, 58, 14, declineBorder)
            target.print("DECLINE", 96, 93, !cursorAllow ? 1 : 2, image.font5)

            target.print("[</>] SELECT   [B] CONFIRM", 4, 109, 5, image.font5)
            return
        }

        if (uiState == "REPORT") {
            target.fillRect(0, 0, 160, 120, 15)
            target.drawRect(2, 2, 156, 116, 8)
            target.fillRect(2, 2, 156, 13, 8)
            target.print("PLAYTEST METRICS #" + runCount, 12, 5, 5, image.font5)

            if (!consentGiven) {
                target.print("ANALYTICS DISABLED BY", 14, 45, 2, image.font5)
                target.print("PLAYER CONSENT CHOICE.", 14, 55, 1, image.font5)
            } else {
                target.print("STATUS : " + outcome, 8, 20, 6, image.font5)
                target.print("MAX DPT: " + Math.round(maxDepthReached) + "m (" + maxPressureMPa + "MPa)", 8, 30, 9, image.font5)
                target.print("BALLAST: " + ballastAdjustments + " MOVES", 8, 40, 1, image.font5)
                target.print("TRIM   : " + Math.round(neutralTrimSeconds) + "s HOVER", 8, 50, 1, image.font5)
                target.print("PINGS  : " + sonarPingsUsed + " (" + avgPingToScanSec + "s)", 8, 60, 5, image.font5)
                target.print("SCANNED: " + relicsScanned + " RELICS", 8, 70, 7, image.font5)
                target.print("BEACON : " + (beaconFound ? "FOUND" : "NOT FOUND"), 8, 80, beaconFound ? 7 : 4, image.font5)
                target.print("O2 SAVE: " + lowO2CloseCalls + " CLOSE CALLS", 8, 90, 4, image.font5)
            }

            target.print("PRESS [B] TO CLOSE", 26, 108, 6, image.font5)
        }
    })

    export function openReport() {
        uiState = "REPORT"
    }
}