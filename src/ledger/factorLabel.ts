// What a factor is called where one posting is tagged with it.

import type { Factor } from '../data/factors'

export const factorLabel = (factors: readonly Factor[], factorId: string) => {
  const f = factors.find((x) => x.id === factorId)
  return f ? `${f.name}, ${f.region}` : factorId
}
