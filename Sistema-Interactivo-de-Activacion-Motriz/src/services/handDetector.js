import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'

const VERSION = '0.10.35'
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`
const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
]

export async function initializeHandDetector() {
  const vision = await FilesetResolver.forVisionTasks(WASM_URL)

  const commonOptions = {
    baseOptions: {
      modelAssetPath: HAND_MODEL_URL,
    },
    runningMode: 'VIDEO',
    numHands: 2,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  }

  try {
    return await HandLandmarker.createFromOptions(vision, {
      ...commonOptions,
      baseOptions: {
        ...commonOptions.baseOptions,
        delegate: 'GPU',
      },
    })
  } catch (gpuError) {
    console.warn('No se pudo iniciar HandLandmarker con GPU. Se usará CPU.', gpuError)
    return await HandLandmarker.createFromOptions(vision, commonOptions)
  }
}

function dist(a, b) {
  return Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.y ?? 0) - (b?.y ?? 0))
}

/**
 * Cuenta los dedos extendidos de una mano a partir de sus 21 landmarks.
 * Usa distancias relativas a la muñeca y palma para tolerar inclinación.
 */
export function countHandFingers(landmarks) {
  if (!landmarks || landmarks.length < 21) return 0

  const wrist = landmarks[0]
  const indexMcp = landmarks[5]
  const pinkyMcp = landmarks[17]
  let count = 0

  // Pulgar: punta (4) alejada del nudillo del meñique (17) y del índice (5) respecto a IP (3)
  const thumbTip = landmarks[4]
  const thumbIp = landmarks[3]
  if (
    dist(thumbTip, pinkyMcp) > dist(thumbIp, pinkyMcp) * 1.15 &&
    dist(thumbTip, indexMcp) > dist(thumbIp, indexMcp) * 0.95
  ) {
    count += 1
  }

  // Índice, medio, anular y meñique: punta más lejos de la muñeca que la articulación PIP
  const fingerPairs = [
    [8, 6],
    [12, 10],
    [16, 14],
    [20, 18],
  ]

  for (const [tipIdx, pipIdx] of fingerPairs) {
    if (dist(landmarks[tipIdx], wrist) > dist(landmarks[pipIdx], wrist) * 1.12) {
      count += 1
    }
  }

  return count
}

export function countAllFingers(landmarksList = []) {
  let totalFingers = 0
  const perHand = []

  for (const landmarks of landmarksList) {
    const count = countHandFingers(landmarks)
    totalFingers += count
    perHand.push({ count, landmarks })
  }

  return { totalFingers, perHand }
}
