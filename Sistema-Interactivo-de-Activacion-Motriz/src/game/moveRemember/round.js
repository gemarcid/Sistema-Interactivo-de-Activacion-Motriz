export const movements = [
  { id: 'crossed-arms-left-leg', label: 'Brazos cruzados sobre el pecho y pierna izquierda arriba', arms: 'M28 35 24 48 49 38 M52 35 56 48 31 38', legs: 'M40 35V60 M40 60 26 65 31 75 M40 60 50 81' },
  { id: 'crossed-arms-right-leg', label: 'Brazos cruzados sobre el pecho y pierna derecha arriba', arms: 'M28 35 24 48 49 38 M52 35 56 48 31 38', legs: 'M40 35V60 M40 60 30 81 M40 60 54 65 49 75' },
  { id: 'right-arm-up', label: 'Brazo derecho arriba', arms: 'M28 35 24 54 25 68 M52 35 65 15 67 5' },
  { id: 'left-arm-up', label: 'Brazo izquierdo arriba', arms: 'M28 35 15 15 13 5 M52 35 56 54 55 68' },
  { id: 'both-arms-up', label: 'Ambos brazos arriba', arms: 'M28 35 15 15 13 5 M52 35 65 15 67 5' },
  { id: 'arms-open', label: 'Brazos abiertos lateralmente', arms: 'M28 35 16 35 5 36 M52 35 64 35 75 36' },
  { id: 'hands-on-hips', label: 'Manos a la cintura', arms: 'M28 35 17 50 33 58 M52 35 63 50 47 58' },
  { id: 'rest', label: 'Posición de descanso', arms: 'M28 35 24 54 25 68 M52 35 56 54 55 68' },
]

export const ROUND_LENGTH = 4

export function generateSequence(random = Math.random) {
  const available = movements.map(({ id }) => id)
  return Array.from({ length: ROUND_LENGTH }, () => {
    const index = Math.floor(random() * available.length)
    return available.splice(index, 1)[0]
  })
}

export function scoreRound(total, correct, orderErrors, hintsUsed) {
  return {
    correct,
    orderErrors,
    incomplete: total - correct,
    hintsUsed,
    perfect: correct === total && orderErrors === 0,
  }
}
