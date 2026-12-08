export interface PenguinMatrix {
  matrix: PenguinMatrixItem[]
  /** OBS's global drop multiplier; rows are not pre-scaled by it. Absent upstream. */
  multiplier?: number
}

/** The matrix's multiplier when it is a finite number >= 0, else 1 */
export function matrixMultiplier(matrix: { multiplier?: unknown }): number {
  const m = matrix.multiplier
  return typeof m === 'number' && Number.isFinite(m) && m >= 0 ? m : 1
}

export interface PenguinMatrixItem {
  stageId: string
  itemId: string
  times: number
  quantity: number
  stdDev: number
  start: number
  end: number | null
}
