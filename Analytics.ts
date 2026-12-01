// =========================================================
// analytics.ts — Player Consent Screen & Playtest Telemetry
// Requires: movement.ts, hud.ts, sonar.ts, instruction.ts
// =========================================================

namespace BathysphereAnalytics {
    // --- Consent & Report Screen State ---
    // "CONSENT" = Startup opt-in prompt
    // "NONE"    = Normal game / title flow
    // "REPORT"  = In-game telemetry summary viewer
    export let uiState = "CONSENT"
    export let consentGiven = false
    let cursorAllow = true          // True = [ALLOW], False = [DECLINE]
    let sessionActive = false

    // --- Tracked Playtest Metrics (Aligned with Audience Impact Goals) ---
    export let runCount = 0
    export let sessionStartMs = 0
    export let survivalSeconds = 0

    // 1. Physical Realism & Hydrostatic Tension
    export let maxDepthReached = 0          // Meters (up to 3,600m)
    export let maxPressureMPa = 0           // MPa (~36.0 MPa at 3,600m)
    export let ballastAdjustments = 0       // Count of UP/DOWN valve changes
    export let neutralTrimSeconds = 0       // Time spent hovering near 50% H2O
    export let lowO2CloseCalls = 0          // Times O2 dipped below 25% and recovered

    // 2. Acoustic Sonar Discovery
    export let sonarPingsUsed = 0           // Total [A] sonar pulses fired
    export let relicsScanned = 0            // Objects scanned
    export let beaconFound = false          // Whether 3,600m beacon was scanned
    export let avgPingToScanSec = 0         // Avg time from ping to scanning an item

    // 3. Gameplay Flow & Outcome
    export let outcome = "IN PROGRESS"      // "VICTORY", "O2 DEPLETED", or "ACTIVE"

    // Internal edge-detection state
    let prevUp = false
    let prevDown = false
    let prevA = false
    let prevScanned = 0
    let lastPingTimeMs = -1
    let pingToScanSamples: number[] = []
    let wasInLowO2 = false
    let prevScreenState = "TITLE"

    // Reset metrics at the start of a new dive (only records if consentGiven == true)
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

    // Export structured telemetry string to MakeCode console & persistent settings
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

    // --- Input Handling for Consent Screen & Report Viewer ---
    controller.left.onEvent(ControllerButtonEvent.Pressed, function () {
        if (uiState == "CONSENT") {
            cursorAllow = true
            music.playTone(587, 40)
        }
    })

    controller.right.onEvent(ControllerButtonEvent.Pressed, function () {
        if (uiState == "CONSENT") {
            cursorAllow = false
            music.playTone(523, 40)
        }
    })

    controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
        if (uiState == "CONSENT") {
            consentGiven = cursorAllow
            uiState = "NONE"
            music.playTone(consentGiven ? 880 : 440, 80)
        } else if (uiState == "REPORT") {
            uiState = "NONE"
            music.playTone(520, 60)
        }
    })

    // Shortcut: Press [B] while on the Title Screen or Report Screen to view/close Analytics Report
    controller.B.onEvent(ControllerButtonEvent.Pressed, function () {
        if (uiState == "REPORT") {
            uiState = "NONE"
            music.playTone(520, 60)
        }
    })

    // --- Background Frame Lock & Telemetry Sampling ---
    game.onUpdate(function () {
        // Keep game & intro locked until player makes a consent choice
        if (uiState == "CONSENT") {
            BathysphereIntro.screenState = "TITLE"
            BathysphereMovement.subDepth = 15
            BathysphereMovement.vx = 0
            BathysphereMovement.vy = 0
            BathysphereMovement.ballastWater = 50
            BathysphereMovement.subSprite.setFlag(SpriteFlag.Invisible, true)
            BathysphereHUD.reset()
            return
        }

        // Detect transition into active gameplay ("PLAY") to start a fresh telemetry run
        if (BathysphereIntro.screenState == "PLAY" && prevScreenState != "PLAY") {
            if (!sessionActive) {
                startRun()
            }
        }
        prevScreenState = BathysphereIntro.screenState

        // Stop sampling if player declined consent or is not actively playing
        if (!consentGiven || BathysphereIntro.screenState != "PLAY") return

        let now = game.runtime()
        survivalSeconds = (now - sessionStartMs) / 1000

        // 1. Track Max Depth & Hydrostatic Pressure (MPa)
        let depth = BathysphereMovement.subDepth
        if (depth > maxDepthReached) {
            maxDepthReached = depth
            maxPressureMPa = Math.round((depth / 100) * 10) / 10
        }

        // 2. Track Ballast Valve Adjustments & Neutral Hover Trim
        let upNow = controller.up.isPressed()
        let downNow = controller.down.isPressed()
        if ((upNow && !prevUp) || (downNow && !prevDown)) {
            ballastAdjustments++
        }
        prevUp = upNow
        prevDown = downNow

        if (Math.abs(BathysphereMovement.ballastWater - 50) <= 3 && depth > 10) {
            neutralTrimSeconds += 0.033
        }

        // 3. Track Low-O2 Close Calls (<25% recovered back above 30%)
        let currentO2 = BathysphereHUD.o2
        if (currentO2 < 25 && !wasInLowO2) {
            wasInLowO2 = true
        } else if (currentO2 > 30 && wasInLowO2) {
            lowO2CloseCalls++
            wasInLowO2 = false
        }

        // 4. Track Sonar Pings & Discovery Reaction Latency
        let aNow = controller.A.isPressed()
        if (aNow && !prevA) {
            sonarPingsUsed++
            lastPingTimeMs = now
        }
        prevA = aNow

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

        // 5. Track End-of-Run Outcome & Log Report
        if (currentO2 <= 0 && depth > 2 && sessionActive) {
            outcome = "O2 DEPLETED"
            sessionActive = false
            exportReportToConsole()
        } else if (BathysphereSonar.beaconScanned && depth <= 3 && sessionActive) {
            outcome = "VICTORY"
            sessionActive = false
            exportReportToConsole()
        }
    })

    // --- Render Player Data Consent Screen & Telemetry Summary Overlay ---
    scene.createRenderable(30, function (target: Image, camera: scene.Camera) {
        // =====================================================
        // 1. DATA COLLECTION CONSENT SCREEN (Shown at Startup)
        // =====================================================
        if (uiState == "CONSENT") {
            target.fillRect(0, 0, 160, 120, 15)
            target.drawRect(3, 3, 154, 114, 6)

            // Header
            target.fillRect(3, 3, 154, 14, 8)
            target.print("DATA & RESEARCH CONSENT", 11, 7, 5, image.font5)

            // Concise Explanation (Max 23 chars per line so nothing clips)
            target.print("MAY WE COLLECT ANONYMOUS", 8, 23, 1, image.font5)
            target.print("GAMEPLAY DATA TO IMPROVE", 8, 31, 1, image.font5)
            target.print("THIS SIMULATOR?", 8, 39, 1, image.font5)

            target.print("WE TRACK ONLY:", 8, 51, 6, image.font5)
            target.print("- DIVE DEPTH & BALLAST", 8, 60, 9, image.font5)
            target.print("- SONAR PINGS & SCANS", 8, 68, 7, image.font5)
            target.print("- O2 SURVIVAL TIME", 8, 76, 4, image.font5)

            // Interactive [ALLOW] / [DECLINE] Buttons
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

            // Navigation Hint
            target.print("[</>] SELECT   [A] CONFIRM", 4, 109, 5, image.font5)
            return
        }

        // =====================================================
        // 2. IN-GAME TELEMETRY REPORT VIEWER (Call openReport())
        // =====================================================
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

            target.print("PRESS [A] OR [B] TO CLOSE", 6, 108, 6, image.font5)
        }
    })

    // Helper function you can call from anywhere (e.g., before game.over) to display the metrics on screen
    export function openReport() {
        uiState = "REPORT"
    }
}