import { describe, expect, test } from 'bun:test'
import type { Produit } from '../server/utils/base'
import { calculerAchats, type RecetteACuisiner } from '../server/utils/achats'
import type { Choix } from '../server/utils/cout'
import { semainesDeConservation } from '../server/utils/garde-manger'

const p = (nom: string, prix: number, conditionnement: string, prixDeBase: number, uniteDeBase: 'kg' | 'l', rayon: string): Produit =>
  ({ magasin: 'aldi', id: nom, nom, marque: null, conditionnement, prix, prixDeBase, uniteDeBase, poidsPieceG: null, rayon, prixCorrige: false })
const mayo = p('Mayonnaise', 2.78, '550 ml', 5.05, 'l', 'sauces-epices-et-conserves/sauces-vinaigrettes-et-vinaigres')
const steak = p('Steak irlandais', 8.69, '300 g', 28.97, 'kg', 'viande/viande-bovine')
const recette = (lignes: [string, number, string][]): RecetteACuisiner =>
  ({ id: 'r', nom: 'Bao', portions: 1, lignes: lignes.map(([nom, quantite, unite]) => ({ brut: nom, nom, quantite, unite })) })
const choisir = (aAcheter = false) => (nom: string): Choix =>
  ({ statut: 'provisoire', produit: nom === 'Mayonnaise' ? mayo : steak, aAcheter })

describe('condiments « sans doute chez toi » et viande à congeler', () => {
  test('une demi-cuillère de mayonnaise n\'achète pas un pot', () => {
    const a = calculerAchats([recette([['Mayonnaise', 1, 'cs'], ['Steak', 100, 'g']])], 1, choisir())
    const ligneMayo = a.lignes.find((l) => l.produit.nom === 'Mayonnaise')!
    expect(ligneMayo).toMatchObject({ chezToi: true, cout: 0, paquets: 0, valeurReste: 0 })
    expect(a.total).toBe(8.69)
  })
  test('beaucoup de mayonnaise, ou « je n\'en ai pas » : on l\'achète', () => {
    expect(calculerAchats([recette([['Mayonnaise', 200, 'ml']])], 1, choisir()).total).toBe(2.78)
    expect(calculerAchats([recette([['Mayonnaise', 1, 'cs']])], 1, choisir(true)).total).toBe(2.78)
  })
  test('le reste de steak est à congeler et va au garde-manger', () => {
    const ligne = calculerAchats([recette([['Steak', 100, 'g']])], 1, choisir()).lignes[0]!
    expect(ligne.aCongeler).toBe(true)
    expect(semainesDeConservation(steak)).toBe(12)
  })
})

describe('eau du robinet', () => {
  test('l\'eau d\'une recette n\'est jamais à acheter', async () => {
    const { estDeLEau } = await import('../server/utils/chiffrage')
    for (const nom of ['Eau', 'Eau pour les pommes de terre', 'eau chaude', 'Eau pour le riz']) expect([nom, estDeLEau(nom)]).toEqual([nom, true])
    for (const nom of ['Eau de coco', 'Eau gazeuse', 'Eau pétillante', 'Beurre', 'Bouillon dans l\'eau']) expect([nom, estDeLEau(nom)]).toEqual([nom, false])
  })
})
