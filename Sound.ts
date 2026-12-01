// =========================================================
// sound.ts — Dynamic Deep-Sea BGM & Submarine Sound Effects
// Requires: movement.ts, hud.ts, sonar.ts, instruction.ts
// =========================================================

namespace BathysphereSound {
    export let muted = false

    let prevScreenState = ""
    let prevSonarActive = false
    let prevRevealedCount = 0
    let prevScannedCount = 0
    let prevBeaconScanned = false
    let prevScore = 0
    let prevO2 = 100
    let prevSubmerged = true

    let bgmStep = 0
    let lastBgmTime = 0
    let lastBallastSfxTime = 0
    let lastAlarmSfxTime = 0
    let lastCreakSfxTime = 0

    const TITLE_MELODY = [294, 0, 349, 440, 523, 440, 349, 0, 262, 0, 330, 392, 440, 0, 330, 0]
    const SHALLOW_MELODY = [220, 0, 262, 0, 330, 294, 262, 0, 196, 0, 247, 0, 294, 262, 220, 0]
    const ABYSS_MELODY = [110, 0, 110, 117, 110, 0, 98, 0, 110, 0, 131, 123, 110, 0, 82, 0]

    function playToneSafe(freq: number, durationMs: number) {
        if (muted || freq <= 0) return
        music.playTone(freq, durationMs)
    }

    export function playClick(high: boolean = true) {
        playToneSafe(high ? 784 : 523, 35)
    }

    export function playSonarPing() {
        if (muted) return
        music.playTone(1046, 45)
        music.playTone(1568, 85)
    }

    export function playSonarEcho() {
        if (muted) return
        music.playTone(659, 40)
        music.playTone(880, 60)
    }

    export function playScanComplete(isBeacon: boolean) {
        if (muted) return
        if (isBeacon) {
            music.playTone(523, 70)
            music.playTone(659, 70)
            music.playTone(784, 70)
            music.playTone(1046, 160)
        } else {
            music.playTone(880, 65)
            music.playTone(1175, 110)
        }
    }

    export function playO2Refill() {
        if (muted) return
        music.playTone(587, 50)
        music.playTone(740, 50)
        music.playTone(880, 90)
    }

    export function playSurfaceSplash() {
        if (muted) return
        music.playTone(330, 35)
        music.playTone(494, 45)
        music.playTone(659, 60)
    }

    export function playVictoryFanfare() {
        if (muted) return
        music.playTone(523, 90)
        music.playTone(659, 90)
        music.playTone(784, 90)
        music.playTone(1046, 220)
    }

    function updateBackgroundMusic(now: number) {
        if (muted) return

        let screen = BathysphereIntro.screenState
        let depth = BathysphereMovement.subDepth
        let o2 = BathysphereHUD.o2

        let stepInterval = 340
        let seq = TITLE_MELODY

        if (screen == "PLAY") {
            if (depth >= 1200) {
                seq = ABYSS_MELODY
                stepInterval = o2 <= 25 ? 230 : 320
            } else {
                seq = SHALLOW_MELODY
                stepInterval = o2 <= 25 ? 240 : 360
            }
        }

        if (now - lastBgmTime >= stepInterval) {
            lastBgmTime = now
            let note = seq[bgmStep % seq.length]
            bgmStep++
            if (note > 0) {
                music.playTone(note, Math.idiv(stepInterval, 2))
            }
        }
    }

    game.onUpdate(function () {
        let now = game.runtime()
        let screen = BathysphereIntro.screenState
        let depth = BathysphereMovement.subDepth
        let water = BathysphereMovement.ballastWater
        let o2 = BathysphereHUD.o2
        let currentScore = info.score()

        if (screen != prevScreenState) {
            if (screen == "PLAY" && prevScreenState != "") {
                playSurfaceSplash()
            } else if (screen == "HELP_1" || screen == "HELP_2") {
                playClick(true)
            }
            prevScreenState = screen
        }

        if (screen == "PLAY") {
            if (BathysphereSonar.active && !prevSonarActive) {
                playSonarPing()
            }
            prevSonarActive = BathysphereSonar.active

            let revealedNow = 0
            for (let obj of BathysphereSonar.targets) {
                if (obj.revealed) revealedNow++
            }
            if (revealedNow > prevRevealedCount && prevRevealedCount >= 0) {
                playSonarEcho()
            }
            prevRevealedCount = revealedNow

            if (BathysphereSonar.beaconScanned && !prevBeaconScanned) {
                playScanComplete(true)
            } else if (BathysphereSonar.scannedCount > prevScannedCount) {
                playScanComplete(false)
            }
            prevBeaconScanned = BathysphereSonar.beaconScanned
            prevScannedCount = BathysphereSonar.scannedCount

            if (currentScore > prevScore && prevScore >= 0) {
                playClick(true)
            }
            prevScore = currentScore

            if (o2 - prevO2 > 15 && depth > 2) {
                playO2Refill()
            }
            prevO2 = o2

            if ((controller.down.isPressed() && water < 99) || (controller.up.isPressed() && water > 1)) {
                if (now - lastBallastSfxTime > 260) {
                    lastBallastSfxTime = now
                    let pitch = controller.down.isPressed() ? 145 : 210
                    playToneSafe(pitch, 45)
                }
            }

            let submergedNow = depth > 2
            if (!submergedNow && prevSubmerged) {
                playSurfaceSplash()
                if (BathysphereSonar.beaconScanned) {
                    playVictoryFanfare()
                }
            }
            prevSubmerged = submergedNow

            if (o2 <= 25 && o2 > 0 && depth > 2) {
                if (now - lastAlarmSfxTime > 1200) {
                    lastAlarmSfxTime = now
                    playToneSafe(988, 55)
                }
            }

            if (depth > 3100) {
                if (now - lastCreakSfxTime > 2400) {
                    lastCreakSfxTime = now
                    playToneSafe(73, 120)
                }
            }
        } else {
            prevSonarActive = BathysphereSonar.active
            prevScannedCount = BathysphereSonar.scannedCount
            prevBeaconScanned = BathysphereSonar.beaconScanned
            prevScore = currentScore
            prevO2 = o2
        }

        updateBackgroundMusic(now)
    })
}