import { describe, expect, test } from 'bun:test'
import type { RecetteACuisiner } from '../server/utils/achats'
import type { Produit } from '../server/utils/base'
import { classerCandidats } from '../server/utils/choix'
import type { Choix, LigneRecette } from '../server/utils/cout'

function produit(nom: string, conditionnement: string, prix: number, prixDeBase: number): Produit {
  return {
    magasin: 'aldi', id: nom, nom, marque: null, conditionnement, prix, prixDeBase, uniteDeBase: 'kg',
    poidsPieceG: null, rayon: null, prixCorrige: false,
  }
}
const PRODUITS: Record<string, Produit> = {
  Crème: produit('Crème', '250 g', 1, 4),
  Farfalle: produit('Farfalle', '500 g', 1, 2),
  Saumon: produit('Saumon', '250 g', 6, 24),
  Riz: produit('Riz', '1 kg', 2, 2),
}
const choisir = (nom: string): Choix => (PRODUITS[nom] ? { statut: 'valide', produit: PRODUITS[nom]! } : { statut: 'manquant', produit: null })
const ligne = (quantite: number, nom: string): LigneRecette => ({ brut: `${quantite} g ${nom}`, nom, quantite, unite: 'g' })
const recette = (id: string, lignes: LigneRecette[]): RecetteACuisiner => ({ id, nom: id, portions: 2, lignes })

const pates = recette('pates', [ligne(100, 'Crème'), ligne(200, 'Farfalle')]) // 1 crème + 1 farfalle = 2 €
const gratin = recette('gratin', [ligne(150, 'Crème'), ligne(200, 'Farfalle')]) // pareil seul, mais partage les deux paquets
const saumon = recette('saumon', [ligne(250, 'Saumon'), ligne(150, 'Riz')]) // 6 + 2 = 8 €
const TOUTES = [pates, gratin, saumon]

describe('classerCandidats', () => {
  test('sans sélection : les moins chères d\'abord, et à prix égal celle qui gaspille le moins', () => {
    const c = classerCandidats(TOUTES, [], 2, 50, choisir)
    expect(c).toMatchObject({ total: 0, reste: 50 })
    // Même prix (2 €), mais le gratin utilise plus de crème : il laisse moins de restes.
    expect(c.propositions.map((p) => [p.id, p.coutAjout, p.partages])).toEqual([['gratin', 2, 0], ['pates', 2, 0], ['saumon', 8, 0]])
  })

  test('une recette qui réutilise les paquets entamés ne coûte presque rien à ajouter', () => {
    const c = classerCandidats(TOUTES, ['pates'], 2, 50, choisir)
    expect(c.total).toBe(2)
    expect(c.propositions[0]).toMatchObject({ id: 'gratin', coutAjout: 0, coutSeule: 2, partages: 2, dansLeBudget: true })
    expect(c.propositions[0]!.restesUtilises.map((r) => r.produit)).toEqual(['Crème', 'Farfalle'])
    expect(c.propositions.map((p) => p.id)).not.toContain('pates')
  })

  test('les recettes qui dépassent le budget restant passent en fin de liste, marquées', () => {
    const c = classerCandidats(TOUTES, ['pates'], 2, 6, choisir)
    expect(c.reste).toBe(4)
    expect(c.propositions.map((p) => [p.id, p.dansLeBudget])).toEqual([['gratin', true], ['saumon', false]])
  })

  test('budget déjà dépassé : reste négatif, plus rien ne tient', () => {
    const c = classerCandidats(TOUTES, ['saumon'], 2, 5, choisir)
    expect(c.reste).toBe(-3)
    expect(c.propositions.every((p) => !p.dansLeBudget || p.coutAjout <= 0)).toBe(true)
  })

  test('une sélection inconnue est ignorée', () => {
    expect(classerCandidats(TOUTES, ['disparue'], 2, 50, choisir).total).toBe(0)
  })
})

describe('anti-gaspillage : finir les paquets entamés', () => {
  // La sélection laisse 150 g de crème dans le pot de 250 g.
  const finitLaCreme = recette('finit', [ligne(150, 'Crème')])
  // Même prix ajouté (un paquet de riz à 2 €), mais elle n'utilise que 50 g du kilo.
  const ouvreDuRiz = recette('ouvre', [ligne(50, 'Riz')])
  const finitEtAjoute = recette('mixte', [ligne(150, 'Crème'), ligne(400, 'Riz')])

  test('une recette qui finit les restes passe devant une recette au même prix qui en crée', () => {
    const c = classerCandidats([pates, finitLaCreme, ouvreDuRiz, finitEtAjoute], ['pates'], 2, 50, choisir)
    expect(c.propositions.map((p) => p.id)).toEqual(['finit', 'mixte', 'ouvre'])
  })

  test('elle dit quels restes elle utilise et de combien les restes changent', () => {
    const c = classerCandidats([pates, finitLaCreme, ouvreDuRiz], ['pates'], 2, 50, choisir)
    const finit = c.propositions.find((p) => p.id === 'finit')!
    expect(finit.restesUtilises).toEqual([{ produit: 'Crème', valeur: 0.6 }])
    expect(finit).toMatchObject({ coutAjout: 0, variationRestes: -0.6, note: -0.6 })
    const ouvre = c.propositions.find((p) => p.id === 'ouvre')!
    expect(ouvre).toMatchObject({ coutAjout: 2, restesUtilises: [], variationRestes: 1.9 })
  })

  test('la sélection liste ses restes, les plus gros d\'abord', () => {
    const c = classerCandidats([pates], ['pates'], 2, 50, choisir)
    expect(c.restes).toEqual([{ produit: 'Crème', valeur: 0.6 }, { produit: 'Farfalle', valeur: 0.6 }])
  })
})

describe('anti-gaspillage avec le garde-manger', () => {
  test('une recette qui utilise un reste du garde-manger passe en tête, et le dit', () => {
    const stock = new Map([['aldi|Saumon', { produit: PRODUITS.Saumon!, quantite: 0.25, unite: 'kg' as const }]])
    const c = classerCandidats(TOUTES, [], 2, 50, choisir, stock)
    expect(c.propositions[0]!.id).toBe('saumon')
    expect(c.propositions[0]!.restesUtilises[0]).toEqual({ produit: 'Saumon', valeur: 6 })
    expect(c.restes[0]).toEqual({ produit: 'Saumon', valeur: 6 })
  })
})
