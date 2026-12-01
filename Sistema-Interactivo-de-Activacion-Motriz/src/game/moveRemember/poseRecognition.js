const joints = {
  left: [11, 13, 15, 23],
  right: [12, 14, 16, 24],
}

const vector = (from, to) => ({ x: to.x - from.x, y: to.y - from.y })
const dot = (a, b) => a.x * b.x + a.y * b.y
const length = (a) => Math.hypot(a.x, a.y)

function angle(a, b) {
  const cosine = dot(a, b) / (length(a) * length(b))
  return Math.acos(Math.max(-1, Math.min(1, cosine))) * 180 / Math.PI
}

function measureArm(landmarks, side, aspect) {
  const points = joints[side].map((index) => landmarks?.[index])
  if (points.some((point) => !point || !(point.visibility >= 0.5)
    || !(point.x > 0 && point.x < 1 && point.y > 0 && point.y < 1))) return null

  const [shoulder, elbow, wrist, hip] = points.map(({ x, y }) => ({ x: x * aspect, y }))
  const torso = vector(shoulder, hip)
  const upperArm = vector(shoulder, elbow)
  const forearm = vector(elbow, wrist)
  const torsoLength = length(torso)
  if (torsoLength < 0.05 || length(upperArm) < torsoLength * 0.15
    || length(forearm) < torsoLength * 0.12) return null

  const otherShoulder = landmarks[side === 'left' ? joints.right[0] : joints.left[0]]
  const outward = Math.sign(shoulder.x - otherShoulder?.x * aspect)
  if (!outward) return null

  const elevation = angle(torso, upperArm)
  const elbowAngle = angle(vector(elbow, shoulder), forearm)
  const wristAboveElbow = -dot(forearm, torso) / torsoLength ** 2

  return {
    elevation,
    lift: elevation >= 45 && wristAboveElbow >= 0.06,
    lateral: elevation >= 65 && elevation <= 108 && elbowAngle >= 155
      && outward * (wrist.x - shoulder.x) >= torsoLength * 0.48,
    hip: length(vector(hip, wrist)) <= torsoLength * 0.30 && elbowAngle <= 145
      && outward * (elbow.x - wrist.x) >= torsoLength * 0.08,
    down: elevation <= 28 && elbowAngle >= 145,
  }
}

const visible = (p, confidence = 0.5) => p && p.visibility >= confidence && p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1

function measureCrossedArms(landmarks, point, torso, shoulderCenter, hipCenter) {
  // Al cruzar los brazos, una muñeca puede quedar detrás del otro antebrazo.
  // El índice de la mano ofrece una alternativa visible, sin inventar puntos ocultos.
  const hand = (wrist, index) => visible(landmarks[wrist], 0.35) ? point(wrist)
    : visible(landmarks[index], 0.35) ? point(index) : null
  const leftHand = hand(15, 19)
  const rightHand = hand(16, 20)
  if (!leftHand || !rightHand || ![13, 14].every(i => visible(landmarks[i], 0.35))) return null

  const across = vector(point(12), point(11))
  const shoulderWidth = length(across)
  if (shoulderWidth < torso * 0.15) return null
  const down = vector(shoulderCenter, hipCenter)
  const height = p => dot(vector(shoulderCenter, p), down) / length(down)
  const side = p => dot(vector(shoulderCenter, p), across) / shoulderWidth
  const onChest = p => height(p) >= -torso * 0.15 && height(p) <= torso * 0.65
    && Math.abs(side(p)) <= shoulderWidth * 0.8

  return onChest(leftHand) && onChest(rightHand)
    // Las muñecas no siempre pasan completamente al lado opuesto del pecho.
    && side(leftHand) <= shoulderWidth * 0.15 && side(rightHand) >= -shoulderWidth * 0.15
    && side(point(13)) - side(leftHand) >= shoulderWidth * 0.08
    && side(rightHand) - side(point(14)) >= shoulderWidth * 0.08
    && height(point(13)) >= height(leftHand) - torso * 0.08
    && height(point(14)) >= height(rightHand) - torso * 0.08
}

function measureBalance(landmarks, aspect) {
  if (![11, 12, 23, 24, 25, 26, 27, 28].every(i => visible(landmarks?.[i]))) return null
  const point = i => ({ x: landmarks[i].x * aspect, y: landmarks[i].y })
  const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
  const shoulderCenter = midpoint(point(11), point(12))
  const hipCenter = midpoint(point(23), point(24))
  const torso = length(vector(shoulderCenter, hipCenter))
  if (torso < 0.05) return null
  const crossed = measureCrossedArms(landmarks, point, torso, shoulderCenter, hipCenter)
  if (crossed === null) return null

  const legLength = Math.max(...[[23, 25, 27], [24, 26, 28]].map(([hip, knee, ankle]) =>
    length(vector(point(hip), point(knee))) + length(vector(point(knee), point(ankle)))))
  if (legLength < torso * 0.4) return null
  function raised(hip, knee, ankle, otherHip, otherKnee, otherAnkle) {
    const clearance = point(otherAnkle).y - point(ankle).y
    const relativeClearance = (point(otherAnkle).y - point(otherHip).y) - (point(ankle).y - point(hip).y)
    const kneeLift = (point(otherKnee).y - point(otherHip).y) - (point(knee).y - point(hip).y)
    const kneeAngle = angle(vector(point(knee), point(hip)), vector(point(knee), point(ankle)))
    // Admite rodilla al frente o flexión hacia atrás. Exige despegar el tobillo,
    // con umbrales proporcionales a la pierna y compensación de la altura de cadera.
    return clearance > legLength * 0.08 && relativeClearance > legLength * 0.1
      && (kneeLift > legLength * 0.04 || kneeAngle < 155)
  }
  const leftRaised = raised(23, 25, 27, 24, 26, 28)
  const rightRaised = raised(24, 26, 28, 23, 25, 27)
  return { crossed, leftRaised, rightRaised }
}

export function measurePose(landmarks, aspect) {
  if (!(aspect > 0)) return null
  const left = measureArm(landmarks, 'left', aspect)
  const right = measureArm(landmarks, 'right', aspect)
  const balance = measureBalance(landmarks, aspect)
  // Una postura cruzada puede tener segmentos de brazo muy cortos en proyección.
  // Su detección no depende de las reglas geométricas para brazos extendidos.
  return (left && right) || balance ? { left, right, balance } : null
}

export function hasPoseTracking(pose, movement) {
  if (!pose) return false
  return movement?.startsWith('crossed-arms-') || movement === 'full-body'
    ? Boolean(pose.balance) : Boolean(pose.left && pose.right)
}

const meetsTarget = (arm, target) => arm?.lift && (target === undefined || (target !== null && arm.elevation >= target - 5))

const rules = [
  ['crossed-arms-left-leg', ({ balance }) => balance?.crossed && balance.leftRaised],
  ['crossed-arms-right-leg', ({ balance }) => balance?.crossed && balance.rightRaised],
  ['both-arms-up', ({ left, right }, targets) => meetsTarget(left, targets.left) && meetsTarget(right, targets.right)],
  ['right-arm-up', ({ left, right }, targets) => left?.down && meetsTarget(right, targets.right)],
  ['left-arm-up', ({ left, right }, targets) => right?.down && meetsTarget(left, targets.left)],
  ['arms-open', ({ left, right }) => left?.lateral && right?.lateral],
  ['hands-on-hips', ({ left, right }) => left?.hip && right?.hip],
  ['rest', ({ left, right }) => left?.down && right?.down],
]

export function recognizePose(pose, targets = {}) {
  if (!pose) return null
  return rules.find(([, matches]) => matches(pose, targets))?.[0] ?? null
}

export function createPoseTracker(holdMs = 850) {
  let held = null
  let candidate
  let candidateSince
  let lastFrame

  function interrupt() {
    candidate = undefined
    lastFrame = undefined
  }

  function observe(pose, time, canCount) {
    if (lastFrame != null && time - lastFrame > 400) interrupt()
    lastFrame = time

    if (pose !== candidate) {
      candidate = pose
      candidateSince = time
    }

    if (pose === held) return null

    // Relaxing or transitioning releases the last pose after a short, visible change.
    const requiredMs = canCount ? holdMs : 300
    if (time - candidateSince < requiredMs) return null

    held = pose
    return canCount ? pose : null
  }

  return { observe, interrupt }
}
