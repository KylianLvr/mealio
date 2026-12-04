import { describe, expect, test } from 'bun:test'
import { libelleSemaine, lundiDeLaSemaine } from '../app/utils/semaines'

describe('libellés des semaines', () => {
  test('le lundi d\'une semaine ISO', () => {
    expect(lundiDeLaSemaine('2026-W50')?.toISOString().slice(0, 10)).toBe('2026-12-07')
    expect(lundiDeLaSemaine('2026-W01')?.toISOString().slice(0, 10)).toBe('2025-12-29')
    expect(lundiDeLaSemaine('n\'importe quoi')).toBeNull()
  })
  test('du samedi au vendredi, comme HelloFresh (« Menu du 5 déc. au 11 déc. »)', () => {
    expect(libelleSemaine('2026-W50')).toBe('du 5 au 11 déc.')
    expect(libelleSemaine('2026-W49')).toBe('du 28 nov. au 4 déc.')
    expect(libelleSemaine('2027-W01')).toBe('du 2 au 8 janv.')
    expect(libelleSemaine('bizarre')).toBe('bizarre')
  })
})
