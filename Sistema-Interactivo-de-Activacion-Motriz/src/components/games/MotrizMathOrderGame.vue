<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { createEquation, generateCardPool, validateSolution } from '../../game/mathOrder/mathEquations'
import { useCamera } from '../../composables/useCamera'
import { useActivityRecorder } from '../../composables/useActivityRecorder'
import { useProfiles } from '../../composables/useProfiles'
import { useHandCursor } from '../../composables/useHandCursor'
import { playClickTone, playSelectTone, playPopTone, playSuccessChime, playFanfareTune } from '../../composables/useAudio'

const emit = defineEmits(['finish', 'exit', 'activity'])

const TOTAL_ROUNDS = 5
const solved = ref(0)
const solutionErrors = ref(0)
const recorder = useActivityRecorder(() => roundFinished.value ? 'restSeconds' : 'exercise', [11, 12, 13, 14, 15, 16], timing => recordMath(timing, 'INICIADA'))
function recordMath(timing, status) {
  if (!timing) return
  emit('activity', { ...timing, status, solved: solved.value, totalRounds: TOTAL_ROUNDS,
    solutionErrors: solutionErrors.value, score: score.value,
    ...(status === 'INICIADA' ? {} : { finishedAt: new Date().toISOString() }) })
}
onMounted(() => recorder.begin('math'))
onBeforeUnmount(() => recordMath(recorder.stop(), 'CANCELADA'))

const { isLeftHanded } = useProfiles()
const { bodyState } = useCamera()
const { setOnlyShowOnHover } = useHandCursor()

const currentRound = ref(1)
const score = ref(0)
const feedback = ref('Lleva los números a las casillas para resolver la suma')
const feedbackType = ref('normal')
const isChecking = ref(false)
const roundFinished = ref(false)

const currentEquation = ref(createEquation(1))
const cards = ref([])

const slot1Card = ref(null)
const slot2Card = ref(null)
const grabbedCard = ref(null)

const slot1Hover = ref(false)
const slot2Hover = ref(false)

const slot1Ref = ref(null)
const slot2Ref = ref(null)
const canvasRef = ref(null)

const hoveringCardId = ref(null)
const grabProgress = ref(0)
let hoverGrabCounter = 0
let lostHandFrames = 0
let slot1SnapDwell = 0
let slot2SnapDwell = 0
let slot1MustLeave = false
let slot2MustLeave = false
let grabCooldownFrames = 0
const REQUIRED_GRAB_FRAMES = 24
const REQUIRED_SNAP_FRAMES = 18
const REQUIRED_UNSLOT_FRAMES = 65
const CARD_GRAB_RADIUS = 100
const SLOT_SNAP_RADIUS = 115

let animFrameId = null
let checkTimeout = null
let slot1Dwell = 0
let slot2Dwell = 0
const unslotProgress = ref(0)

const smoothHand = {
  x: 0,
  y: 0,
  initialized: false,
  activeSide: null,
}

const CARD_HOME_LAYOUT = [
  { xPct: 28, yPct: 46 },
  { xPct: 38, yPct: 62 },
  { xPct: 62, yPct: 62 },
  { xPct: 72, yPct: 46 },
]

const equationTarget = computed(() => currentEquation.value.target)
const equationOperator = computed(() => currentEquation.value.operator)

onMounted(() => {
  setOnlyShowOnHover(false)
  setupRound(1)
  resizeCanvas()
  window.addEventListener('resize', handleWindowResize)
  animFrameId = requestAnimationFrame(interactionLoop)
})

onBeforeUnmount(() => {
  setOnlyShowOnHover(false)
  if (animFrameId) cancelAnimationFrame(animFrameId)
  if (checkTimeout) clearTimeout(checkTimeout)
  window.removeEventListener('resize', handleWindowResize)
})

function handleWindowResize() {
  resizeCanvas()
  updateCardHomes()
}

function getStageDimensions() {
  const canvas = canvasRef.value
  if (canvas && canvas.clientWidth > 0 && canvas.clientHeight > 0) {
    return {
      w: canvas.clientWidth,
      h: canvas.clientHeight,
      rect: canvas.getBoundingClientRect(),
    }
  }
  return {
    w: window.innerWidth || 1200,
    h: window.innerHeight || 800,
    rect: { left: 0, top: 0 },
  }
}

function updateCardHomes() {
  const { w, h } = getStageDimensions()
  cards.value.forEach((card, idx) => {
    const layout = CARD_HOME_LAYOUT[idx] || { xPct: 28 + idx * 14, yPct: 54 }
    card.homeX = (layout.xPct / 100) * w
    card.homeY = (layout.yPct / 100) * h
  })
}

function resizeCanvas() {
  if (!canvasRef.value) return
  canvasRef.value.width = canvasRef.value.clientWidth || window.innerWidth
  canvasRef.value.height = canvasRef.value.clientHeight || window.innerHeight
}

function setupRound(roundNum) {
  currentRound.value = roundNum
  currentEquation.value = createEquation(roundNum)
  const pool = generateCardPool(currentEquation.value)

  const { w, h } = getStageDimensions()

  cards.value = pool.map((item, idx) => {
    const layout = CARD_HOME_LAYOUT[idx] || { xPct: 28 + idx * 14, yPct: 54 }
    const homeX = (layout.xPct / 100) * w
    const homeY = (layout.yPct / 100) * h
    return {
      id: item.id,
      value: item.value,
      homeX,
      homeY,
      currentX: homeX,
      currentY: homeY,
      isGrabbed: false,
    }
  })

  slot1Card.value = null
  slot2Card.value = null
  grabbedCard.value = null
  hoveringCardId.value = null
  grabProgress.value = 0
  hoverGrabCounter = 0
  slot1SnapDwell = 0
  slot2SnapDwell = 0
  slot1Dwell = 0
  slot2Dwell = 0
  slot1MustLeave = false
  slot2MustLeave = false
  grabCooldownFrames = 0
  unslotProgress.value = 0
  isChecking.value = false
  roundFinished.value = false

  feedback.value = equationOperator.value === '+'
    ? `Encuentra dos números que sumados den ${equationTarget.value}`
    : `Encuentra dos números que restados den ${equationTarget.value}`
  feedbackType.value = 'normal'
}

function pickHandLandmark(mapped, indexIdx, wristIdx) {
  const indexPt = mapped[indexIdx]
  if (indexPt && (indexPt.visibility ?? 1) > 0.2) return indexPt
  const wristPt = mapped[wristIdx]
  if (wristPt && (wristPt.visibility ?? 1) > 0.2) return wristPt
  return null
}

function getHandPosition() {
  const mapped = bodyState.mapped
  const { h, rect } = getStageDimensions()

  if (!mapped || !mapped.length) {
    smoothHand.initialized = false
    smoothHand.activeSide = null
    return { x: 0, y: 0, active: false, rect }
  }

  const leftPt = pickHandLandmark(mapped, 19, 15)
  const rightPt = pickHandLandmark(mapped, 20, 16)

  let chosen = null
  let chosenSide = null

  if ((grabbedCard.value || hoveringCardId.value) && smoothHand.activeSide) {
    if (smoothHand.activeSide === 'left' && leftPt) {
      chosen = leftPt
      chosenSide = 'left'
    } else if (smoothHand.activeSide === 'right' && rightPt) {
      chosen = rightPt
      chosenSide = 'right'
    }
  }

  if (!chosen) {
    if (leftPt && rightPt) {
      if (leftPt.y < rightPt.y - 24) {
        chosen = leftPt
        chosenSide = 'left'
      } else if (rightPt.y < leftPt.y - 24) {
        chosen = rightPt
        chosenSide = 'right'
      } else {
        chosen = isLeftHanded.value ? leftPt : rightPt
        chosenSide = isLeftHanded.value ? 'left' : 'right'
      }
    } else if (leftPt) {
      chosen = leftPt
      chosenSide = 'left'
    } else if (rightPt) {
      chosen = rightPt
      chosenSide = 'right'
    }
  }

  if (!chosen) {
    smoothHand.initialized = false
    smoothHand.activeSide = null
    return { x: 0, y: 0, active: false, rect }
  }

  const targetX = chosen.x - rect.left
  const targetY = chosen.y - rect.top

  if (!smoothHand.initialized) {
    smoothHand.x = targetX
    smoothHand.y = targetY
    smoothHand.initialized = true
  } else {
    smoothHand.x += (targetX - smoothHand.x) * 0.55
    smoothHand.y += (targetY - smoothHand.y) * 0.55
  }
  smoothHand.activeSide = chosenSide

  return {
    x: smoothHand.x,
    y: smoothHand.y,
    h,
    rect,
    side: chosenSide,
    active: true,
  }
}

function interactionLoop() {
  const hand = getHandPosition()

  if (cards.value.length && !isChecking.value && !roundFinished.value) {
    updateCardPhysics(hand)
  }

  drawHandOverlay(hand)
  animFrameId = requestAnimationFrame(interactionLoop)
}

function getSlotCenter(slotRefEl, rect) {
  const r = slotRefEl?.getBoundingClientRect()
  if (!r) return null
  return {
    x: r.left + r.width / 2 - rect.left,
    y: r.top + r.height / 2 - rect.top,
  }
}

function updateCardPhysics(hand) {
  const { h, rect } = getStageDimensions()
  const s1Center = getSlotCenter(slot1Ref.value, rect)
  const s2Center = getSlotCenter(slot2Ref.value, rect)

  if (grabCooldownFrames > 0) {
    grabCooldownFrames--
  }

  slot1Hover.value = false
  slot2Hover.value = false
  unslotProgress.value = 0

  if (hand.active) {
    if (slot1MustLeave && (!s1Center || Math.hypot(hand.x - s1Center.x, hand.y - s1Center.y) > 135)) {
      slot1MustLeave = false
    }
    if (slot2MustLeave && (!s2Center || Math.hypot(hand.x - s2Center.x, hand.y - s2Center.y) > 135)) {
      slot2MustLeave = false
    }
  }

  if (grabbedCard.value) {
    const card = grabbedCard.value
    card.currentX += (hand.x - card.currentX) * 0.5
    card.currentY += (hand.y - card.currentY) * 0.5

    if (s1Center && !slot1Card.value) {
      const dist1 = Math.hypot(hand.x - s1Center.x, hand.y - s1Center.y)
      if (dist1 < SLOT_SNAP_RADIUS) {
        slot1Hover.value = true
        slot1SnapDwell++
        if (slot1SnapDwell >= REQUIRED_SNAP_FRAMES) {
          slot1SnapDwell = 0
          placeInSlot(card, 1)
          return
        }
      } else {
        slot1SnapDwell = 0
      }
    } else {
      slot1SnapDwell = 0
    }

    if (s2Center && !slot2Card.value) {
      const dist2 = Math.hypot(hand.x - s2Center.x, hand.y - s2Center.y)
      if (dist2 < SLOT_SNAP_RADIUS) {
        slot2Hover.value = true
        slot2SnapDwell++
        if (slot2SnapDwell >= REQUIRED_SNAP_FRAMES) {
          slot2SnapDwell = 0
          placeInSlot(card, 2)
          return
        }
      } else {
        slot2SnapDwell = 0
      }
    } else {
      slot2SnapDwell = 0
    }

    if (!hand.active) {
      lostHandFrames++
      if (lostHandFrames > 24) {
        releaseCard(card)
        lostHandFrames = 0
      }
    } else {
      lostHandFrames = 0
      const isRestingHand = hand.y > h * 0.88
      if (isRestingHand) {
        releaseCard(card)
      }
    }
  } else if (hand.active) {
    if (grabCooldownFrames > 0) {
      hoveringCardId.value = null
      hoverGrabCounter = 0
      grabProgress.value = 0
    } else {
      let closestCard = null
      let closestDist = Infinity

      for (const card of cards.value) {
        if (card.id === slot1Card.value?.id || card.id === slot2Card.value?.id) continue

        const dist = Math.hypot(hand.x - card.currentX, hand.y - card.currentY)
        if (dist < CARD_GRAB_RADIUS && dist < closestDist) {
          closestDist = dist
          closestCard = card
        }
      }

      if (closestCard) {
        if (hoveringCardId.value === closestCard.id) {
          hoverGrabCounter++
          grabProgress.value = Math.min(1, hoverGrabCounter / REQUIRED_GRAB_FRAMES)
          if (hoverGrabCounter >= REQUIRED_GRAB_FRAMES) {
            grabCard(closestCard)
            hoveringCardId.value = null
            hoverGrabCounter = 0
            grabProgress.value = 0
          }
        } else {
          hoveringCardId.value = closestCard.id
          hoverGrabCounter = 1
          grabProgress.value = hoverGrabCounter / REQUIRED_GRAB_FRAMES
        }
      } else {
        hoveringCardId.value = null
        hoverGrabCounter = 0
        grabProgress.value = 0
      }
    }

    if (s1Center && slot1Card.value && !slot1MustLeave) {
      const dist1 = Math.hypot(hand.x - s1Center.x, hand.y - s1Center.y)
      if (dist1 < 90) {
        slot1Dwell++
        unslotProgress.value = Math.min(1, slot1Dwell / REQUIRED_UNSLOT_FRAMES)
        if (slot1Dwell >= REQUIRED_UNSLOT_FRAMES) {
          removeSlot(1)
          slot1Dwell = 0
          unslotProgress.value = 0
        }
      } else {
        slot1Dwell = 0
      }
    } else {
      slot1Dwell = 0
    }

    if (s2Center && slot2Card.value && !slot2MustLeave) {
      const dist2 = Math.hypot(hand.x - s2Center.x, hand.y - s2Center.y)
      if (dist2 < 90) {
        slot2Dwell++
        unslotProgress.value = Math.min(1, slot2Dwell / REQUIRED_UNSLOT_FRAMES)
        if (slot2Dwell >= REQUIRED_UNSLOT_FRAMES) {
          removeSlot(2)
          slot2Dwell = 0
          unslotProgress.value = 0
        }
      } else {
        slot2Dwell = 0
      }
    } else {
      slot2Dwell = 0
    }
  }

  for (const card of cards.value) {
    if (!card.isGrabbed && (card.id !== slot1Card.value?.id && card.id !== slot2Card.value?.id)) {
      card.currentX += (card.homeX - card.currentX) * 0.15
      card.currentY += (card.homeY - card.currentY) * 0.15
    }
  }
}

function grabCard(card) {
  if (isChecking.value || roundFinished.value) return
  slot1SnapDwell = 0
  slot2SnapDwell = 0
  grabbedCard.value = card
  card.isGrabbed = true
  playSelectTone()
}

function releaseCard(card) {
  if (!card) return
  card.isGrabbed = false
  grabbedCard.value = null
  slot1SnapDwell = 0
  slot2SnapDwell = 0
  grabCooldownFrames = 35

  const { rect } = getStageDimensions()
  const s1Center = getSlotCenter(slot1Ref.value, rect)
  const s2Center = getSlotCenter(slot2Ref.value, rect)

  const cardCenterX = card.currentX
  const cardCenterY = card.currentY

  if (s1Center && !slot1Card.value) {
    const dist1 = Math.hypot(cardCenterX - s1Center.x, cardCenterY - s1Center.y)
    if (dist1 < 130) {
      placeInSlot(card, 1)
      return
    }
  }

  if (s2Center && !slot2Card.value) {
    const dist2 = Math.hypot(cardCenterX - s2Center.x, cardCenterY - s2Center.y)
    if (dist2 < 130) {
      placeInSlot(card, 2)
      return
    }
  }

  playClickTone()
}

function placeInSlot(card, slotNum) {
  playPopTone()
  if (slotNum === 1) {
    slot1Card.value = card
    slot1MustLeave = true
    slot1Dwell = 0
  }
  if (slotNum === 2) {
    slot2Card.value = card
    slot2MustLeave = true
    slot2Dwell = 0
  }

  card.isGrabbed = false
  grabbedCard.value = null
  hoveringCardId.value = null
  hoverGrabCounter = 0
  grabProgress.value = 0
  slot1SnapDwell = 0
  slot2SnapDwell = 0
  unslotProgress.value = 0
  grabCooldownFrames = 45

  if (slot1Card.value && slot2Card.value) {
    evaluateRound()
  }
}

function handleCardClick(card) {
  if (isChecking.value || roundFinished.value) return

  if (grabbedCard.value?.id === card.id) {
    releaseCard(card)
    return
  }

  playSelectTone()
  if (!slot1Card.value) {
    placeInSlot(card, 1)
  } else if (!slot2Card.value) {
    placeInSlot(card, 2)
  }
}

function removeSlot(slotNum) {
  if (isChecking.value || roundFinished.value) return
  playClickTone()
  grabCooldownFrames = 45
  if (slotNum === 1 && slot1Card.value) {
    const card = slot1Card.value
    card.currentX = card.homeX
    card.currentY = card.homeY
    slot1Card.value = null
    slot1MustLeave = false
  } else if (slotNum === 2 && slot2Card.value) {
    const card = slot2Card.value
    card.currentX = card.homeX
    card.currentY = card.homeY
    slot2Card.value = null
    slot2MustLeave = false
  }
}

function evaluateRound() {
  isChecking.value = true
  const v1 = slot1Card.value.value
  const v2 = slot2Card.value.value
  const op = equationOperator.value
  const target = equationTarget.value

  const isOk = validateSolution(v1, v2, op, target)

  if (isOk) {
    feedbackType.value = 'success'
    feedback.value = `¡Excelente trabajo! ${v1} ${op} ${v2} = ${target}`
    solved.value += 1
    score.value += 100
    playSuccessChime()

    checkTimeout = setTimeout(() => {
      if (currentRound.value < TOTAL_ROUNDS) {
        setupRound(currentRound.value + 1)
      } else {
        roundFinished.value = true
        playFanfareTune()
        recordMath(recorder.stop(), 'FINALIZADA')
        emit('finish', { score: score.value, rounds: TOTAL_ROUNDS })
      }
    }, 1800)
  } else {
    solutionErrors.value += 1
    feedbackType.value = 'error'
    feedback.value = `${v1} ${op} ${v2} no da ${target}. ¡Intenta de nuevo!`
    playPopTone()

    checkTimeout = setTimeout(() => {
      if (slot1Card.value) {
        slot1Card.value.currentX = slot1Card.value.homeX
        slot1Card.value.currentY = slot1Card.value.homeY
      }
      if (slot2Card.value) {
        slot2Card.value.currentX = slot2Card.value.homeX
        slot2Card.value.currentY = slot2Card.value.homeY
      }
      slot1Card.value = null
      slot2Card.value = null
      isChecking.value = false
      feedback.value = 'Prueba con otra combinación de números'
      feedbackType.value = 'normal'
    }, 1500)
  }
}

function drawHandOverlay(hand) {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)

  const rect = hand.rect || { left: 0, top: 0 }
  const mapped = bodyState.mapped
  if (mapped && mapped.length) {
    const handIndices = [19, 20]
    handIndices.forEach((idx) => {
      const pt = mapped[idx]
      if (pt && (pt.visibility ?? 1) > 0.25) {
        const px = pt.x - rect.left
        const py = pt.y - rect.top
        ctx.save()
        ctx.beginPath()
        ctx.arc(px, py, 16, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(16, 185, 129, 0.18)'
        ctx.fill()
        ctx.lineWidth = 2
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)'
        ctx.stroke()
        ctx.restore()
      }
    })
  }

  if (hand.active) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(hand.x, hand.y, 30, 0, Math.PI * 2)
    ctx.fillStyle = grabbedCard.value ? 'rgba(245, 158, 11, 0.32)' : 'rgba(16, 185, 129, 0.28)'
    ctx.fill()
    ctx.lineWidth = 3.5
    ctx.strokeStyle = grabbedCard.value ? '#F59E0B' : '#10B981'
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(hand.x, hand.y, 9, 0, Math.PI * 2)
    ctx.fillStyle = '#FFFFFF'
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = grabbedCard.value ? '#B45309' : '#047857'
    ctx.stroke()
    ctx.restore()
  }

  if (hand.active && hoveringCardId.value && grabProgress.value > 0) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(hand.x, hand.y, 44, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * grabProgress.value)
    ctx.strokeStyle = '#F59E0B'
    ctx.lineWidth = 6
    ctx.lineCap = 'round'
    ctx.stroke()
    ctx.restore()
  }

  if (hand.active && unslotProgress.value > 0) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(hand.x, hand.y, 44, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * unslotProgress.value)
    ctx.strokeStyle = '#EF4444'
    ctx.lineWidth = 6
    ctx.lineCap = 'round'
    ctx.stroke()
    ctx.restore()
  }

  if (hand.active && grabbedCard.value) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(hand.x, hand.y, 42, 0, Math.PI * 2)
    ctx.strokeStyle = '#F59E0B'
    ctx.lineWidth = 4
    ctx.setLineDash([6, 6])
    ctx.stroke()
    ctx.restore()
  }
}

function handleExit() {
  playClickTone()
  emit('exit')
}
</script>

<template>
  <div class="math-game-root">
    <canvas ref="canvasRef" class="hand-interaction-canvas"></canvas>

    <header class="game-hud-bar">
      <button type="button" class="btn-round-action btn-back" @click="handleExit" title="Salir">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M19 12H5M12 19l-7-7 7-7"/>
        </svg>
      </button>

      <div class="hud-center-pill" :class="feedbackType">
        <span class="hud-round-tag">Ronda {{ currentRound }} de {{ TOTAL_ROUNDS }}</span>
        <span class="hud-instruction">{{ feedback }}</span>
      </div>

      <div class="hud-score-card">
        <span class="score-label">Puntaje</span>
        <strong class="score-digits">{{ score }}</strong>
      </div>
    </header>

    <section class="equation-board motriz-card" :class="{ 'board-success': feedbackType === 'success', 'board-error': feedbackType === 'error' }">
      <div
        ref="slot1Ref"
        class="target-slot"
        :class="{ 'slot-active-hover': slot1Hover, 'slot-has-number': slot1Card }"
        @click="slot1Card && removeSlot(1)"
      >
        <div v-if="slot1Card" class="slotted-content">
          <span class="slotted-digit">{{ slot1Card.value }}</span>
          <span class="remove-cross">×</span>
        </div>
        <span v-else class="slot-empty-mark">?</span>
      </div>

      <div class="equation-math-op">
        <span>{{ equationOperator }}</span>
      </div>

      <div
        ref="slot2Ref"
        class="target-slot"
        :class="{ 'slot-active-hover': slot2Hover, 'slot-has-number': slot2Card }"
        @click="slot2Card && removeSlot(2)"
      >
        <div v-if="slot2Card" class="slotted-content">
          <span class="slotted-digit">{{ slot2Card.value }}</span>
          <span class="remove-cross">×</span>
        </div>
        <span v-else class="slot-empty-mark">?</span>
      </div>

      <div class="equation-math-equals">
        <span>=</span>
      </div>

      <div class="target-result-pill">
        <span class="result-digit">{{ equationTarget }}</span>
      </div>
    </section>

    <div
      v-for="card in cards"
      :key="card.id"
      v-show="card.id !== slot1Card?.id && card.id !== slot2Card?.id"
      class="giant-number-button"
      :class="{ 'button-grabbed': card.isGrabbed, 'button-charging': hoveringCardId === card.id }"
      :style="{
        left: `${card.currentX}px`,
        top: `${card.currentY}px`,
      }"
      @click="handleCardClick(card)"
    >
      <span class="button-digit">{{ card.value }}</span>
      <span v-if="card.isGrabbed" class="grabbed-badge">¡Agarrado!</span>
    </div>
  </div>
</template>

<style scoped>
.math-game-root {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: calc(100vh - 96px);
  overflow: hidden;
  background: transparent !important;
  user-select: none;
}

.hand-interaction-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 40;
}

.game-hud-bar {
  position: absolute;
  top: 16px;
  left: 24px;
  right: 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  z-index: 20;
}

.btn-back {
  width: 60px;
  height: 60px;
  flex-shrink: 0;
}

.hud-center-pill {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 28px;
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(12px);
  border: 2.5px solid var(--motriz-card-border);
  border-radius: 9999px;
  box-shadow: 0 8px 24px rgba(70, 30, 20, 0.12);
  transition: all 0.25s ease;
}

.hud-center-pill.success {
  background: #ECFDF5;
  border-color: #10B981;
}

.hud-center-pill.error {
  background: #FEF2F2;
  border-color: #EF4444;
  animation: hudShake 0.35s ease-in-out;
}

.hud-round-tag {
  background: var(--motriz-red-primary);
  color: #FFFFFF;
  font-weight: 800;
  font-size: 0.95rem;
  padding: 4px 14px;
  border-radius: 9999px;
  white-space: nowrap;
}

.hud-instruction {
  font-size: 1.25rem;
  font-weight: 800;
  color: var(--motriz-text-main);
  white-space: nowrap;
}

.hud-center-pill.success .hud-instruction {
  color: #065F46;
}

.hud-center-pill.error .hud-instruction {
  color: #991B1B;
}

.hud-score-card {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  padding: 8px 22px;
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(12px);
  border: 2.5px solid var(--motriz-card-border);
  border-radius: 20px;
  box-shadow: 0 8px 24px rgba(70, 30, 20, 0.12);
  flex-shrink: 0;
}

.score-label {
  font-size: 0.78rem;
  font-weight: 800;
  text-transform: uppercase;
  color: var(--motriz-text-muted);
}

.score-digits {
  font-size: 1.6rem;
  font-weight: 900;
  color: var(--motriz-amber);
}

.equation-board {
  position: absolute;
  top: 96px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 22px;
  padding: 20px 36px;
  background: rgba(255, 253, 249, 0.92);
  backdrop-filter: blur(16px);
  border: 3.5px solid var(--motriz-card-border);
  border-radius: 36px;
  box-shadow: 0 14px 34px rgba(70, 30, 20, 0.16);
  z-index: 15;
  transition: all 0.25s ease;
}

.equation-board.board-success {
  border-color: #10B981;
  box-shadow: 0 0 36px rgba(16, 185, 129, 0.45);
}

.equation-board.board-error {
  border-color: #EF4444;
  box-shadow: 0 0 30px rgba(239, 68, 68, 0.35);
  animation: hudShake 0.4s ease-in-out;
}

.target-slot {
  width: 140px;
  height: 140px;
  border-radius: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 4px dashed #B89C82;
  background: rgba(244, 237, 226, 0.9);
  cursor: pointer;
  position: relative;
  transition: all 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275);
}

.target-slot:hover {
  transform: scale(1.04);
  border-color: var(--motriz-red-primary);
}

.target-slot.slot-active-hover {
  border-style: solid;
  border-color: var(--motriz-gold);
  background: #FFFBEB;
  box-shadow: 0 0 28px rgba(245, 158, 11, 0.6);
  transform: scale(1.08);
}

.target-slot.slot-has-number {
  border-style: solid;
  border-color: var(--motriz-red-primary);
  background: linear-gradient(180deg, #FFFFFF 0%, #FBF3E8 100%);
  box-shadow: 0 8px 22px rgba(140, 29, 44, 0.2);
}

.slotted-content {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  position: relative;
}

.slotted-digit {
  font-size: 4rem;
  font-weight: 900;
  color: var(--motriz-red-primary);
}

.remove-cross {
  position: absolute;
  top: 6px;
  right: 10px;
  font-size: 1.3rem;
  font-weight: 900;
  color: var(--motriz-text-muted);
}

.slot-empty-mark {
  font-size: 3.5rem;
  font-weight: 800;
  color: var(--motriz-text-light);
}

.equation-math-op,
.equation-math-equals {
  font-size: 4rem;
  font-weight: 900;
  color: var(--motriz-red-primary);
}

.target-result-pill {
  width: 140px;
  height: 140px;
  border-radius: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(180deg, #A82435 0%, #8C1D2C 100%);
  border: 4px solid #6E1220;
  box-shadow: var(--motriz-pill-shadow);
}

.result-digit {
  font-size: 4rem;
  font-weight: 900;
  color: #FFFFFF;
  text-shadow: 0 3px 6px rgba(0, 0, 0, 0.4);
}

.giant-number-button {
  position: absolute;
  width: 140px;
  height: 140px;
  margin-left: -70px;
  margin-top: -70px;
  border-radius: 30px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98) 0%, rgba(248, 239, 228, 0.98) 100%);
  backdrop-filter: blur(10px);
  border: 4.5px solid #DECBB7;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 10;
  box-shadow:
    inset 0 3px 3px rgba(255, 255, 255, 1),
    0 12px 28px rgba(70, 30, 20, 0.22);
  transition: transform 0.15s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}

.giant-number-button:hover {
  border-color: var(--motriz-red-primary);
  box-shadow:
    inset 0 3px 3px rgba(255, 255, 255, 1),
    0 16px 36px rgba(140, 29, 44, 0.32);
}

.giant-number-button.button-charging {
  border-color: var(--motriz-gold);
  transform: scale(1.08);
  box-shadow: 0 0 24px rgba(245, 158, 11, 0.5);
}

.giant-number-button.button-grabbed {
  border-color: var(--motriz-gold);
  background: #FFFBEB;
  transform: scale(1.18);
  box-shadow:
    0 0 32px rgba(245, 158, 11, 0.7),
    0 18px 36px rgba(70, 30, 20, 0.3);
  z-index: 30;
}

.button-digit {
  font-size: 4.2rem;
  font-weight: 900;
  color: var(--motriz-red-primary);
  line-height: 1;
}

.grabbed-badge {
  font-size: 0.78rem;
  font-weight: 900;
  color: var(--motriz-amber);
  text-transform: uppercase;
  margin-top: 4px;
}

@keyframes hudShake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-10px); }
  75% { transform: translateX(10px); }
}

@media (max-width: 900px) {
  .target-slot,
  .target-result-pill,
  .giant-number-button {
    width: 105px;
    height: 105px;
  }
  .giant-number-button {
    margin-left: -52px;
    margin-top: -52px;
  }
  .slotted-digit,
  .result-digit,
  .button-digit {
    font-size: 3rem;
  }
  .equation-math-op,
  .equation-math-equals {
    font-size: 3rem;
  }
}
</style>
