import { ref, shallowRef, watch } from 'vue'
import { useCamera } from './useCamera'
import {
  HAND_CONNECTIONS,
  countAllFingers,
  initializeHandDetector,
} from '../services/handDetector'

let cachedHandDetector = null

export function useHandDetection() {
  const { stream } = useCamera()

  const isLoading = ref(false)
  const detectorError = ref('')
  const handDetected = ref(false)
  const totalFingers = ref(0)
  const perHand = shallowRef([])

  let videoEl = null
  let rafId = null
  let lastTs = 0
  let running = false

  function mapPoint(pt, canvasWidth, canvasHeight) {
    const vw = videoEl?.videoWidth || 1280
    const vh = videoEl?.videoHeight || 720
    const videoAspect = vw / vh
    const canvasAspect = canvasWidth / canvasHeight

    let scaleX = 1
    let scaleY = 1
    let offsetX = 0
    let offsetY = 0

    if (videoAspect > canvasAspect) {
      scaleX = videoAspect / canvasAspect
      offsetX = (scaleX - 1) / 2
    } else {
      scaleY = canvasAspect / videoAspect
      offsetY = (scaleY - 1) / 2
    }

    const mirroredX = (1 - pt.x) * scaleX - offsetX
    const mappedY = pt.y * scaleY - offsetY
    return {
      x: mirroredX * canvasWidth,
      y: mappedY * canvasHeight,
    }
  }

  function drawHands(ctx, width, height, highlightMatched = false) {
    if (!perHand.value.length) return

    ctx.save()
    const lineColor = highlightMatched
      ? 'rgba(34, 197, 94, 0.95)'
      : 'rgba(245, 158, 11, 0.92)'
    const dotColor = highlightMatched ? '#16A34A' : '#8C1D2C'

    for (const hand of perHand.value) {
      const pts = hand.landmarks.map((pt) => mapPoint(pt, width, height))

      ctx.strokeStyle = lineColor
      ctx.lineWidth = 4
      ctx.lineCap = 'round'
      for (const [a, b] of HAND_CONNECTIONS) {
        if (!pts[a] || !pts[b]) continue
        ctx.beginPath()
        ctx.moveTo(pts[a].x, pts[a].y)
        ctx.lineTo(pts[b].x, pts[b].y)
        ctx.stroke()
      }

      for (let i = 0; i < pts.length; i++) {
        const isTip = [4, 8, 12, 16, 20].includes(i)
        ctx.beginPath()
        ctx.arc(pts[i].x, pts[i].y, isTip ? 7 : 4.5, 0, Math.PI * 2)
        ctx.fillStyle = isTip ? '#FFFDF9' : dotColor
        ctx.fill()
        ctx.lineWidth = 2
        ctx.strokeStyle = dotColor
        ctx.stroke()
      }
    }
    ctx.restore()
  }

  function loop() {
    if (!running) return

    if (
      cachedHandDetector &&
      videoEl &&
      videoEl.readyState >= 2 &&
      videoEl.videoWidth > 0
    ) {
      const now = performance.now()
      if (now > lastTs) {
        lastTs = now
        try {
          const result = cachedHandDetector.detectForVideo(videoEl, now)
          const landmarksList = result?.landmarks || []
          if (landmarksList.length > 0) {
            const counted = countAllFingers(landmarksList)
            handDetected.value = true
            totalFingers.value = counted.totalFingers
            perHand.value = counted.perHand
          } else {
            handDetected.value = false
            totalFingers.value = 0
            perHand.value = []
          }
        } catch {
          // Ignorar frame transitorio
        }
      }
    }

    rafId = requestAnimationFrame(loop)
  }

  async function start() {
    if (running) return
    running = true
    detectorError.value = ''

    if (!videoEl) {
      videoEl = document.createElement('video')
      videoEl.playsInline = true
      videoEl.muted = true
    }

    if (stream.value) {
      videoEl.srcObject = stream.value
      videoEl.play().catch(() => {})
    }

    if (!cachedHandDetector) {
      isLoading.value = true
      try {
        cachedHandDetector = await initializeHandDetector()
      } catch (err) {
        console.error('Error iniciando detector de manos:', err)
        detectorError.value = 'No se pudo iniciar la detección de dedos.'
      } finally {
        isLoading.value = false
      }
    }

    if (running) {
      rafId = requestAnimationFrame(loop)
    }
  }

  function stop() {
    running = false
    if (rafId) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
    if (videoEl) {
      videoEl.srcObject = null
    }
    handDetected.value = false
    totalFingers.value = 0
    perHand.value = []
  }

  watch(stream, (nextStream) => {
    if (running && videoEl && nextStream) {
      videoEl.srcObject = nextStream
      videoEl.play().catch(() => {})
    }
  })

  return {
    isLoading,
    detectorError,
    handDetected,
    totalFingers,
    perHand,
    start,
    stop,
    drawHands,
  }
}
