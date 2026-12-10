import { describe, expect, test } from 'bun:test'
import { ATTENTES_RESEAU_MS, attendreReseau } from '../server/utils/reseau'

describe('attendre le réseau avant la mise à jour', () => {
  test('réseau présent : aucun délai', async () => {
    const pauses: number[] = []
    expect(await attendreReseau(async () => true, async (ms) => pauses.push(ms))).toBe(true)
    expect(pauses).toEqual([])
  })

  test('réseau qui revient au troisième essai, erreurs comprises', async () => {
    const pauses: number[] = []
    let essais = 0
    const joignable = async () => {
      if (++essais === 1) throw new Error('getaddrinfo ENOTFOUND')
      return essais >= 3
    }
    expect(await attendreReseau(joignable, async (ms) => pauses.push(ms))).toBe(true)
    expect(pauses).toEqual([15_000, 30_000])
  })

  test('jamais de réseau : abandon après un peu plus de deux heures', async () => {
    let total = 0
    let essais = 0
    expect(await attendreReseau(async () => { essais++; return false }, async (ms) => { total += ms })).toBe(false)
    expect(essais).toBe(ATTENTES_RESEAU_MS.length + 1)
    expect(total).toBe(7_305_000)
  })
})
