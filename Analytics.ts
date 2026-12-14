// =========================================================
// analytics.ts — Player Consent Screen & Version A Console Telemetry
// Tracks all 10 evaluation metrics + cumulative Version A averages
// Requires: movement.ts, hud.ts, sonar.ts, instruction.ts, sound.ts
// =========================================================

namespace BathysphereAnalytics {
    export let uiState = "CONSENT"
    export let consentGiven = false
    export const variant = "A"
    export const VERSION_LABEL = "VERSION A (CONTROL: FREE 360 SONAR, 1.0s CD)"

    let cursorAllow = true
    let sessionActive = false

    // --- Single-Run Tracked Metrics (All 10 Evaluation Fields) ---
    export let runCount = 0
    export let sessionStartMs = 0
    export let survivalSeconds = 0
    export let maxDepthReached = 0
    export let maxPressureMPa = 0
    export let ballastAdjustments = 0
    export let neutralTrimSeconds = 0
    export let lowO2CloseCalls = 0
    export let sonarPingsUsed = 0
    export let sonarO2Spent = 0
    export let relicsScanned = 0
    export let beaconFound = false
    export let avgPingToScanSec = 0
    export let outcome = "IN PROGRESS"

    // --- Cumulative Multi-Run Totals for Version A ---
    interface VariantStats {
        runs: number
        victories: number
        totalDurationSec: number
        peakDepthM: number
        peakPressureMPa: number
        totalBallastMoves: number
        totalHoverTrimSec: number
        totalLowO2Calls: number
        totalSonarPings: number
        totalSonarO2Spent: number
        totalRelicsScanned: number
        beaconFinds: number
        pingLatencySum: number
        pingLatencySamples: number
    }

    let statsA: VariantStats = {
        runs: 0, victories: 0, totalDurationSec: 0, peakDepthM: 0, peakPressureMPa: 0,
        totalBallastMoves: 0, totalHoverTrimSec: 0, totalLowO2Calls: 0, totalSonarPings: 0,
        totalSonarO2Spent: 0, totalRelicsScanned: 0, beaconFinds: 0, pingLatencySum: 0, pingLatencySamples: 0
    }

    // Input edge detection
    let prevLeft = false
    let prevRight = false
    let prevUp = false
    let prevDown = false
    let prevA = false
    let prevB = false

    let lastPingTimeMs = -1
    let pingToScanSamples: number[] = []
    let wasInLowO2 = false
    let prevScreenState = "TITLE"

    function round1(val: number): number {
        return Math.round(val * 10) / 10
    }

    export function confirmConsent() {
        if (uiState == "CONSENT") {
            consentGiven = cursorAllow
            uiState = "NONE"
            BathysphereSound.playClick(consentGiven)
            console.log("[CONSENT][VERSION A] Player selected: " + (consentGiven ? "ALLOW" : "DECLINE"))
        }
    }

    export function startRun() {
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
        sonarO2Spent = 0
        relicsScanned = 0
        beaconFound = false
        avgPingToScanSec = 0
        outcome = "ACTIVE"

        lastPingTimeMs = -1
        pingToScanSamples = []
        wasInLowO2 = false

        if (consentGiven) {
            console.log("=== BATHYSPHERE RUN #" + runCount + " [" + VERSION_LABEL + "] STARTED ===")
        }
    }

    export function recordSonarPing() {
        if (!sessionActive) return
        sonarPingsUsed++
        // Version A sonar costs 0% O2
        sonarO2Spent = 0
        lastPingTimeMs = game.runtime()
    }

    export function recordTargetScan(isBeacon: boolean) {
        if (!sessionActive) return
        relicsScanned = BathysphereSonar.scannedCount
        beaconFound = BathysphereSonar.beaconScanned

        let latencyStr = ""
        if (lastPingTimeMs > 0) {
            let latency = (game.runtime() - lastPingTimeMs) / 1000
            if (latency <= 15) {
                pingToScanSamples.push(latency)
                let sum = 0
                for (let i = 0; i < pingToScanSamples.length; i++) sum += pingToScanSamples[i]
                avgPingToScanSec = round1(sum / pingToScanSamples.length)
                latencyStr = " (" + round1(latency) + "s after ping)"
            }
        }

        if (consentGiven) {
            console.log("[EVENT][VERSION A] Scanned at " + Math.round(BathysphereMovement.subDepth) + "m" + latencyStr + " | Beacon: " + (isBeacon ? "YES" : "NO"))
        }
    }

    function commitRunToAggregate() {
        statsA.runs++
        if (outcome == "VICTORY") statsA.victories++
        statsA.totalDurationSec += survivalSeconds
        if (maxDepthReached > statsA.peakDepthM) {
            statsA.peakDepthM = maxDepthReached
            statsA.peakPressureMPa = maxPressureMPa
        }
        statsA.totalBallastMoves += ballastAdjustments
        statsA.totalHoverTrimSec += neutralTrimSeconds
        statsA.totalLowO2Calls += lowO2CloseCalls
        statsA.totalSonarPings += sonarPingsUsed
        statsA.totalSonarO2Spent += sonarO2Spent
        statsA.totalRelicsScanned += relicsScanned
        if (beaconFound) statsA.beaconFinds++
        for (let i = 0; i < pingToScanSamples.length; i++) {
            statsA.pingLatencySum += pingToScanSamples[i]
            statsA.pingLatencySamples++
        }
    }

    function formatVersionASummary(): string {
        if (statsA.runs == 0) return "VERSION A: No runs recorded yet"
        let winPct = Math.round((statsA.victories / statsA.runs) * 100)
        let avgDur = Math.round(statsA.totalDurationSec / statsA.runs)
        let avgBal = round1(statsA.totalBallastMoves / statsA.runs)
        let avgTrim = round1(statsA.totalHoverTrimSec / statsA.runs)
        let avgO2Calls = round1(statsA.totalLowO2Calls / statsA.runs)
        let avgPings = round1(statsA.totalSonarPings / statsA.runs)
        let avgRelics = round1(statsA.totalRelicsScanned / statsA.runs)
        let beaconPct = Math.round((statsA.beaconFinds / statsA.runs) * 100)
        let avgLat = statsA.pingLatencySamples > 0 ? round1(statsA.pingLatencySum / statsA.pingLatencySamples) : 0

        return "VERSION A (N=" + statsA.runs + ") | Win:" + winPct + "% | Dur:" + avgDur + "s | Peak:" +
            Math.round(statsA.peakDepthM) + "m(" + statsA.peakPressureMPa + "MPa) | Bal:" + avgBal +
            " | Trim:" + avgTrim + "s | CloseO2:" + avgO2Calls + " | Pings:" + avgPings +
            "(0% O2) | Relics:" + avgRelics + "/10 | Beacon:" + beaconPct + "% | Lat:" + avgLat + "s"
    }

    export function printReportToConsole() {
        if (!consentGiven) return
        let totalRelics = Math.max(0, BathysphereSonar.targets.length - 1)
        console.log("==================================================")
        console.log("RUN #" + runCount + " REPORT [VERSION A - CONTROL]")
        console.log("1. Outcome                 : " + outcome)
        console.log("2. Dive Duration           : " + Math.round(survivalSeconds) + "s")
        console.log("3. Max Depth / Pressure    : " + Math.round(maxDepthReached) + "m (" + maxPressureMPa + " MPa)")
        console.log("4. Ballast Adjustments     : " + ballastAdjustments + " moves")
        console.log("5. Neutral Hover Trim      : " + round1(neutralTrimSeconds) + "s")
        console.log("6. Low-O2 Close Calls      : " + lowO2CloseCalls)
        console.log("7. Sonar Pings Fired       : " + sonarPingsUsed + " (O2 spent: 0%)")
        console.log("8. Relics Scanned          : " + relicsScanned + "/" + totalRelics)
        console.log("9. 3,600m Beacon Found     : " + (beaconFound ? "YES" : "NO"))
        console.log("10. Avg Ping->Scan Latency : " + avgPingToScanSec + "s")
        console.log("--------------------------------------------------")
        console.log("CUMULATIVE VERSION A SUMMARY:")
        console.log(formatVersionASummary())
        console.log("==================================================")
    }

    export function update(now: number, dt: number = 0.033) {
        let leftNow = controller.left.isPressed()
        let rightNow = controller.right.isPressed()
        let upNow = controller.up.isPressed()
        let downNow = controller.down.isPressed()
        let aNow = controller.A.isPressed()
        let bNow = controller.B.isPressed()

        // 1. Startup Consent Screen
        if (uiState == "CONSENT") {
            BathysphereIntro.screenState = "TITLE"
            if ((leftNow && !prevLeft) || (upNow && !prevUp)) {
                cursorAllow = true
                BathysphereSound.playClick(true)
            }
            if ((rightNow && !prevRight) || (downNow && !prevDown)) {
                cursorAllow = false
                BathysphereSound.playClick(false)
            }
            if ((bNow && !prevB) || (aNow && !prevA)) {
                confirmConsent()
            }
            prevLeft = leftNow; prevRight = rightNow; prevUp = upNow; prevDown = downNow; prevA = aNow; prevB = bNow
            return
        }

        // Guide Page Arrow Support
        if (BathysphereIntro.screenState == "HELP_1" && rightNow && !prevRight) {
            BathysphereIntro.screenState = "HELP_2"
        } else if (BathysphereIntro.screenState == "HELP_2" && leftNow && !prevLeft) {
            BathysphereIntro.screenState = "HELP_1"
        }

        // Start New Session on Entry to PLAY
        if (BathysphereIntro.screenState == "PLAY" && prevScreenState != "PLAY") {
            if (!sessionActive) startRun()
        }
        prevScreenState = BathysphereIntro.screenState

        // 2. Active Dive Telemetry Sampling (All 10 Metrics)
        if (BathysphereIntro.screenState == "PLAY" && sessionActive) {
            survivalSeconds = (now - sessionStartMs) / 1000

            let depth = BathysphereMovement.subDepth
            if (depth > maxDepthReached) {
                maxDepthReached = depth
                maxPressureMPa = round1(depth / 100)
            }

            if ((upNow && !prevUp) || (downNow && !prevDown)) {
                ballastAdjustments++
            }

            if (Math.abs(BathysphereMovement.ballastWater - 50) <= 3 && depth > 10) {
                neutralTrimSeconds += dt
            }

            let currentO2 = BathysphereHUD.o2
            if (currentO2 < 25 && !wasInLowO2) {
                wasInLowO2 = true
                if (consentGiven) {
                    console.log("[EVENT][VERSION A] Low-O2 Warning (<25%) at " + Math.round(depth) + "m")
                }
            } else if (currentO2 > 30 && wasInLowO2) {
                lowO2CloseCalls++
                wasInLowO2 = false
                if (consentGiven) {
                    console.log("[EVENT][VERSION A] Low-O2 Recovered! Total: " + lowO2CloseCalls)
                }
            }

            // End-of-Run Detection (Victory or O2 Depletion)
            if (currentO2 <= 0 && depth > 2) {
                outcome = "O2 DEPLETED"
                sessionActive = false
                commitRunToAggregate()
                printReportToConsole()
            } else if (BathysphereSonar.beaconScanned && depth <= 3) {
                outcome = "VICTORY"
                sessionActive = false
                commitRunToAggregate()
                printReportToConsole()
            }
        }

        prevLeft = leftNow; prevRight = rightNow; prevUp = upNow; prevDown = downNow; prevA = aNow; prevB = bNow
    }

    // --- Render Consent Screen ---
    scene.createRenderable(30, function (target: Image, camera: scene.Camera) {
        if (uiState != "CONSENT") return

        target.fillRect(0, 0, 160, 120, 15)
        target.drawRect(3, 3, 154, 114, 6)

        target.fillRect(3, 3, 154, 14, 8)
        target.print("DATA & RESEARCH CONSENT", 11, 7, 5, image.font5)

        target.print("MAY WE COLLECT ANONYMOUS", 8, 23, 1, image.font5)
        target.print("GAMEPLAY DATA TO IMPROVE", 8, 31, 1, image.font5)
        target.print("VERSION A SIMULATOR?", 8, 39, 1, image.font5)

        target.print("WE TRACK ALL 10 METRICS:", 8, 51, 6, image.font5)
        target.print("- DEPTH, TRIM & BALLAST", 8, 60, 9, image.font5)
        target.print("- SONAR PINGS & LATENCY", 8, 68, 7, image.font5)
        target.print("- O2 SURVIVAL & VICTORY", 8, 76, 4, image.font5)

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
    })
}