import { describe, expect, test } from 'bun:test'
import {
  corrigerProduit, ecrireMagasinChoisi, enregistrerProduits, lireMagasinChoisi, listerProduitsAvecPrix, ouvrirBase,
} from '../server/utils/base'

function preparer() {
  const base = ouvrirBase(':memory:')
  const maintenant = new Date('2026-12-04T10:00:00')
  enregistrerProduits(base, 'aldi', 'r', [
    { id: '1', nom: 'Crème', marque: null, conditionnement: '250 g', prix: 1, prixDeBase: 4, uniteDeBase: 'kg' },
    { id: '2', nom: 'Concentré', marque: null, conditionnement: '70 g', prix: 0.5, prixDeBase: null, uniteDeBase: null },
    { id: '3', nom: 'Fenouil', marque: null, conditionnement: 'le kg', prix: null, prixDeBase: null, uniteDeBase: null },
  ], maintenant)
  const lire = (id: string) => listerProduitsAvecPrix(base).find((p) => p.id === id)
  return { base, maintenant, lire }
}

describe('corrections de prix', () => {
  test('Colruyt est le magasin par défaut, et le choix est retenu', () => {
    const { base } = preparer()
    expect(lireMagasinChoisi(base)).toBe('colruyt')
    ecrireMagasinChoisi(base, 'aldi')
    expect(lireMagasinChoisi(base)).toBe('aldi')
  })

  test('un prix au kilo corrigé change aussi le prix du paquet', () => {
    const { base, maintenant, lire } = preparer()
    expect(corrigerProduit(base, 'aldi', '1', { prix: 6 }, maintenant)).toBe(true)
    expect(lire('1')).toMatchObject({ prixDeBase: 6, prix: 1.5, prixCorrige: true })
  })

  test('sans prix au kilo, la correction remplace le prix du paquet', () => {
    const { base, maintenant, lire } = preparer()
    corrigerProduit(base, 'aldi', '2', { prix: 0.8 }, maintenant)
    expect(lire('2')).toMatchObject({ prix: 0.8, prixCorrige: true })
  })

  test('un produit sans prix devient utilisable une fois corrigé', () => {
    const { base, maintenant, lire } = preparer()
    expect(lire('3')).toBeUndefined()
    corrigerProduit(base, 'aldi', '3', { prix: 2.5 }, maintenant)
    expect(lire('3')).toMatchObject({ prix: 2.5 })
  })

  test('le poids d\'une pièce se corrige sans toucher au prix, et null efface', () => {
    const { base, maintenant, lire } = preparer()
    corrigerProduit(base, 'aldi', '1', { prix: 6 }, maintenant)
    corrigerProduit(base, 'aldi', '1', { poidsPieceG: 90 }, maintenant)
    expect(lire('1')).toMatchObject({ prixDeBase: 6, poidsPieceG: 90 })
    corrigerProduit(base, 'aldi', '1', { prix: null, poidsPieceG: null }, maintenant)
    expect(lire('1')).toMatchObject({ prixDeBase: 4, prix: 1, poidsPieceG: null, prixCorrige: false })
  })

  test('chez Aldi lui-même, les prix lus priment sur tes corrections', () => {
    const { base, maintenant, lire } = preparer()
    corrigerProduit(base, 'aldi', '1', { prix: 6 }, maintenant)
    ecrireMagasinChoisi(base, 'aldi')
    expect(lire('1')).toMatchObject({ prixDeBase: 4, prixCorrige: false })
  })

  test('refuse un produit inconnu', () => {
    const { base, maintenant } = preparer()
    expect(corrigerProduit(base, 'aldi', 'zz', { prix: 1 }, maintenant)).toBe(false)
  })
})

describe('écart Colruyt appris de tes vrais paniers', () => {
  test('sans panier, aucun écart ; avec des paniers, le rapport réel / estimé', async () => {
    const { ecartColruyt, enregistrerPanierReel, lirePaniersReels } = await import('../server/utils/base')
    const { base, maintenant } = preparer()
    expect(ecartColruyt(base)).toBe(1)
    expect(enregistrerPanierReel(base, 57.83, 73.44, maintenant)).toBe(1.27)
    expect(enregistrerPanierReel(base, 50, 60, maintenant)).toBe(1.238) // (73,44 + 60) / (57,83 + 50)
    expect(enregistrerPanierReel(base, 0, 60, maintenant)).toBe(1.238) // ignoré
    expect(lirePaniersReels(base)).toHaveLength(2)
  })

  test('appliqué aux prix Aldi et estimés pour Colruyt, pas à tes prix ni chez Aldi', async () => {
    const { enregistrerPanierReel } = await import('../server/utils/base')
    const { base, maintenant, lire } = preparer()
    enregistrerPanierReel(base, 100, 125, maintenant) // +25 %
    expect(lire('1')).toMatchObject({ prix: 1.25, prixDeBase: 5 })
    corrigerProduit(base, 'aldi', '2', { prix: 0.8 }, maintenant)
    expect(lire('2')).toMatchObject({ prix: 0.8 }) // ton prix : pas d'écart
    ecrireMagasinChoisi(base, 'aldi')
    expect(lire('1')).toMatchObject({ prix: 1, prixDeBase: 4 }) // chez Aldi : prix lus
  })
})
