import { ref, reactive, computed } from 'vue'
import { initializePoseDetector } from '../services/poseDetector'
import { buildBodyInteraction } from '../game/bodyCollision'
import { useHandCursor } from './useHandCursor'

// Global shared camera state so navigating between views does not reset or flicker the webcam
const stream = ref(null)
const secondaryStream = ref(null)
const secondaryCameraId = ref('')
const isSecondaryCameraActive = computed(() => Boolean(secondaryStream.value?.active))
const isCameraActive = ref(false)
const isLoadingDetector = ref(false)
const isDetectorReady = ref(false)
const cameraError = ref('')
const availableCameras = ref([])
const selectedCameraId = ref('')
const bodyDetected = ref(false)
const isAligned = ref(false) // Whether user is centered inside calibration silhouette
const alignmentScore = ref(0) // 0 to 100%

const bodyState = reactive({
  landmarks: null,
  videoAspect: 0,
  points: [],
  segments: [],
  mapped: [],
  centerPoint: { x: 0.5, y: 0.5 },
  headY: 0.2,
  feetY: 0.85,
  armSpan: 0.5,
})

let detector = null
let sharedVideoEl = null
let sharedSecondaryVideoEl = null
let lastVideoTimestamp = 0

export function useCamera() {
  async function refreshCameras() {
    if (!navigator.mediaDevices?.enumerateDevices) return []

    try {
      const devices = await navigator.mediaDevices.enumerateDevices()
      availableCameras.value = devices
        .filter((device) => device.kind === 'videoinput')
        .map((device, index) => ({
          deviceId: device.deviceId,
          label: device.label || `Cámara ${index + 1}`,
        }))

      const activeDeviceId = stream.value?.getVideoTracks?.()[0]?.getSettings?.().deviceId
      if (activeDeviceId) selectedCameraId.value = activeDeviceId
      return availableCameras.value
    } catch (error) {
      console.warn('No se pudieron enumerar las cámaras:', error)
      return []
    }
  }

  async function initCamera(videoElement) {
    if (videoElement) {
      sharedVideoEl = videoElement
    }

    const hasLiveTracks = stream.value?.getVideoTracks()?.some((t) => t.readyState === 'live')
    const activeDeviceId = stream.value?.getVideoTracks?.()[0]?.getSettings?.().deviceId
    const requestedDeviceMatches = !selectedCameraId.value || !activeDeviceId || activeDeviceId === selectedCameraId.value

    if (stream.value && stream.value.active && hasLiveTracks && sharedVideoEl && requestedDeviceMatches) {
      if (sharedVideoEl.srcObject !== stream.value) {
        sharedVideoEl.srcObject = stream.value
      }
      try {
        await sharedVideoEl.play()
      } catch (e) {
        // play might require interaction
      }
      isCameraActive.value = true
      return true
    }

    cameraError.value = ''
    isLoadingDetector.value = true

    try {
      if (!detector) {
        detector = await initializePoseDetector()
        isDetectorReady.value = true
      }

      if (!stream.value || !stream.value.active || !hasLiveTracks || !requestedDeviceMatches) {
        const mediaStream = await navigator.mediaDevices.getUserMedia({
          video: {
            ...(selectedCameraId.value ? { deviceId: { exact: selectedCameraId.value } } : { facingMode: 'user' }),
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        })
        const previousStream = stream.value
        if (sharedVideoEl) {
          sharedVideoEl.srcObject = mediaStream
          await sharedVideoEl.play()
        }
        stream.value = mediaStream
        if (previousStream && previousStream !== mediaStream) {
          previousStream.getTracks().forEach((track) => track.stop())
        }
        await refreshCameras()
      }

      if (sharedVideoEl && stream.value) {
        sharedVideoEl.srcObject = stream.value
        await sharedVideoEl.play()
      }

      isCameraActive.value = true
      return true
    } catch (err) {
      console.error('Error al inicializar cámara o detector:', err)
      if (err?.name === 'NotAllowedError') {
        cameraError.value = 'Permiso de cámara denegado. Por favor autoriza el acceso a la cámara.'
      } else if (err?.name === 'NotFoundError') {
        cameraError.value = 'No se encontró ninguna cámara disponible en tu dispositivo.'
      } else {
        cameraError.value = 'No se pudo inicializar la cámara o el reconocimiento corporal.'
      }
      return false
    } finally {
      isLoadingDetector.value = false
    }
  }

  async function switchCamera(deviceId) {
    if (!deviceId || deviceId === selectedCameraId.value) return true

    if (deviceId === secondaryCameraId.value && secondaryStream.value) {
      const previousPrimaryStream = stream.value
      const previousPrimaryId = selectedCameraId.value
      stream.value = secondaryStream.value
      selectedCameraId.value = deviceId
      secondaryStream.value = previousPrimaryStream
      secondaryCameraId.value = previousPrimaryId
      if (sharedVideoEl) {
        sharedVideoEl.srcObject = stream.value
        sharedVideoEl.play().catch(() => {})
      }
      if (sharedSecondaryVideoEl && secondaryStream.value) {
        sharedSecondaryVideoEl.srcObject = secondaryStream.value
        sharedSecondaryVideoEl.play().catch(() => {})
      }
      return true
    }

    const previousDeviceId = selectedCameraId.value
    selectedCameraId.value = deviceId
    const switched = await initCamera(sharedVideoEl)
    if (!switched) selectedCameraId.value = previousDeviceId
    return switched
  }

  async function setSecondaryCamera(deviceId) {
    if (!deviceId) {
      if (secondaryStream.value) secondaryStream.value.getTracks().forEach((track) => track.stop())
      secondaryStream.value = null
      secondaryCameraId.value = ''
      if (sharedSecondaryVideoEl) sharedSecondaryVideoEl.srcObject = null
      return true
    }

    if (deviceId === selectedCameraId.value) {
      cameraError.value = 'Selecciona una cámara distinta para la segunda vista.'
      return false
    }
    if (deviceId === secondaryCameraId.value && secondaryStream.value?.active) return true

    try {
      cameraError.value = ''
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: {
          deviceId: { exact: deviceId },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      })
      const previousStream = secondaryStream.value
      if (sharedSecondaryVideoEl) {
        sharedSecondaryVideoEl.srcObject = nextStream
        await sharedSecondaryVideoEl.play()
      }
      secondaryStream.value = nextStream
      secondaryCameraId.value = deviceId
      if (previousStream && previousStream !== nextStream) {
        previousStream.getTracks().forEach((track) => track.stop())
      }
      return true
    } catch (error) {
      console.error('Error al iniciar la segunda cámara:', error)
      cameraError.value = error?.name === 'NotAllowedError'
        ? 'Permiso denegado para la segunda cámara.'
        : error?.name === 'NotReadableError'
          ? 'La segunda cámara está ocupada por otra aplicación.'
          : 'No se pudo iniciar la segunda cámara.'
      return false
    }
  }

  function attachVideo(videoElement) {
    sharedVideoEl = videoElement
    if (sharedVideoEl && stream.value) {
      sharedVideoEl.srcObject = stream.value
      sharedVideoEl.play().catch(() => {})
    }
  }

  function attachSecondaryVideo(videoElement) {
    sharedSecondaryVideoEl = videoElement
    if (sharedSecondaryVideoEl && secondaryStream.value) {
      sharedSecondaryVideoEl.srcObject = secondaryStream.value
      sharedSecondaryVideoEl.play().catch(() => {})
    }
  }

  function processVideoFrame(video, width, height, timestamp) {
    if (!detector || !video || video.readyState < 2) return

    const isCursorVideo = video === sharedVideoEl || !sharedVideoEl?.isConnected
    try {
      // Enforce strictly monotonic increasing timestamp for MediaPipe PoseLandmarker
      let ts = typeof timestamp === 'number' && !isNaN(timestamp) && timestamp > 0 ? timestamp : performance.now()
      if (ts <= lastVideoTimestamp) {
        ts = lastVideoTimestamp + 1
      }
      lastVideoTimestamp = ts

      const result = detector.detectForVideo(video, ts)
      const landmarks = result?.landmarks?.[0]

      if (!landmarks || landmarks.length === 0) {
        bodyDetected.value = false
        isAligned.value = false
        alignmentScore.value = 0
        bodyState.landmarks = null
        bodyState.points = []
        bodyState.segments = []
        if (isCursorVideo) {
          const { updateHandCursor } = useHandCursor()
          updateHandCursor(null)
        }
        return
      }

      bodyState.videoAspect = video.videoHeight ? video.videoWidth / video.videoHeight : 0
      bodyState.landmarks = landmarks
      const interaction = buildBodyInteraction(landmarks, { width, height }, video)
      bodyState.points = interaction.points
      bodyState.segments = interaction.segments
      bodyState.mapped = interaction.mapped

      bodyDetected.value = interaction.points.length >= 6

      // Update virtual hand cursor for motion control & dwell click
      if (isCursorVideo) {
        const { updateHandCursor } = useHandCursor()
        const { left, top } = video.getBoundingClientRect()
        updateHandCursor(interaction.mapped, left, top)
      }

      // Key landmarks (MediaPipe Pose):
      // 0: nose, 11: left shoulder, 12: right shoulder, 23: left hip, 24: right hip, 27: left ankle, 28: right ankle
      const nose = landmarks[0]
      const leftShoulder = landmarks[11]
      const rightShoulder = landmarks[12]
      const leftHip = landmarks[23]
      const rightHip = landmarks[24]

      if (nose && leftShoulder && rightShoulder && leftHip && rightHip) {
        const centerX = (leftShoulder.x + rightShoulder.x + leftHip.x + rightHip.x) / 4
        const centerY = (leftShoulder.y + rightShoulder.y + leftHip.y + rightHip.y) / 4
        bodyState.centerPoint = { x: centerX, y: centerY }
        bodyState.headY = nose.y

        // Alignment check (Screen 3: Colócate en el centro de la cámara)
        // Center of user should be roughly between 0.35 and 0.65 horizontally
        // and nose should be in top third (0.10 to 0.45)
        const isCenteredX = centerX >= 0.35 && centerX <= 0.65
        const isGoodHeight = nose.y >= 0.1 && nose.y <= 0.5
        const shouldersWidth = Math.abs(leftShoulder.x - rightShoulder.x)
        const isGoodDistance = shouldersWidth >= 0.12 && shouldersWidth <= 0.45

        if (isCenteredX && isGoodHeight && isGoodDistance) {
          isAligned.value = true
          alignmentScore.value = 100
        } else {
          isAligned.value = false
          let score = 30
          if (isCenteredX) score += 35
          if (isGoodHeight) score += 20
          if (isGoodDistance) score += 15
          alignmentScore.value = score
        }
      }
    } catch (e) {
      console.warn('Error detectando pose en frame:', e)
      // Auto-recreate detector if corrupted or closed
      if (e?.message?.includes?.('closed') || e?.message?.includes?.('monotonically')) {
        detector = null
        initializePoseDetector().then((d) => {
          detector = d
          isDetectorReady.value = true
        })
      }
    }
  }

  function stopCamera() {
    if (stream.value) {
      stream.value.getTracks().forEach((track) => track.stop())
      stream.value = null
    }
    if (secondaryStream.value) {
      secondaryStream.value.getTracks().forEach((track) => track.stop())
      secondaryStream.value = null
      secondaryCameraId.value = ''
    }
    isCameraActive.value = false
  }

  return {
    stream,
    secondaryStream,
    secondaryCameraId,
    isSecondaryCameraActive,
    isCameraActive,
    isLoadingDetector,
    isDetectorReady,
    cameraError,
    availableCameras,
    selectedCameraId,
    bodyDetected,
    isAligned,
    alignmentScore,
    bodyState,
    initCamera,
    refreshCameras,
    switchCamera,
    setSecondaryCamera,
    attachVideo,
    attachSecondaryVideo,
    processVideoFrame,
    stopCamera,
  }
}
