import { describe, expect, test } from 'bun:test'
import type { Produit } from '../server/utils/base'
import { type Choix, type LigneRecette, besoinLigne, chiffrerRecette, coutLigne, taillePaquet } from '../server/utils/cout'

function produit(champs: Partial<Produit>): Produit {
  return {
    magasin: 'aldi', id: '1', nom: 'Produit', marque: null, conditionnement: null,
    prix: null, prixDeBase: null, uniteDeBase: null, poidsPieceG: null, rayon: null, prixCorrige: false, ...champs,
  }
}

const creme = produit({ nom: 'Crème épaisse', conditionnement: '250 g', prix: 1, prixDeBase: 4, uniteDeBase: 'kg' })
const huile = produit({ nom: 'Huile d\'olive', conditionnement: '500 ml', prix: 5, prixDeBase: 10, uniteDeBase: 'l' })
const oignon = produit({ magasin: 'estimation', nom: 'Oignon', prixDeBase: 1.5, uniteDeBase: 'kg', poidsPieceG: 120 })
const oeufs = produit({ nom: 'Œufs', conditionnement: '6 pcs', prix: 1.8, prixDeBase: 0.3, uniteDeBase: 'pièce' })
const poulet = produit({ nom: 'Filet de poulet', conditionnement: '500 g', prix: 5, prixDeBase: 10, uniteDeBase: 'kg' })
const concentre = produit({ nom: 'Concentré de tomate', conditionnement: '70 g', prix: 0.5 })

describe('coutLigne', () => {
  test('des grammes sur un produit au kilo', () => {
    expect(coutLigne({ quantite: 100, unite: 'g' }, creme)).toEqual({ cout: 0.4, fiabilite: 'ok' })
  })
  test('des cuillères sur un produit au litre', () => {
    const resultat = coutLigne({ quantite: 2, unite: 'cs' }, huile)!
    expect(resultat.cout).toBeCloseTo(0.3)
    expect(resultat.fiabilite).toBe('ok')
  })
  test('un volume sur un produit au kilo est approximatif (un litre compté comme un kilo)', () => {
    expect(coutLigne({ quantite: 100, unite: 'ml' }, creme)).toEqual({ cout: 0.4, fiabilite: 'approximatif' })
  })
  test('des pièces avec un poids connu', () => {
    const resultat = coutLigne({ quantite: 2, unite: 'pièce' }, oignon)!
    expect(resultat.cout).toBeCloseTo(0.36)
    expect(resultat.fiabilite).toBe('ok')
  })
  test('des pièces sur un produit vendu à la pièce', () => {
    const resultat = coutLigne({ quantite: 2, unite: 'pièce' }, oeufs)!
    expect(resultat.cout).toBeCloseTo(0.6)
    expect(resultat.fiabilite).toBe('ok')
  })
  test('des pièces sans poids connu : poids supposé, donc approximatif', () => {
    const resultat = coutLigne({ quantite: 2, unite: 'pièce' }, poulet)!
    expect(resultat.cout).toBeCloseTo(3)
    expect(resultat.fiabilite).toBe('approximatif')
  })
  test('sans unité ni prix au kilo, on compte des paquets', () => {
    expect(coutLigne({ quantite: 1, unite: null }, concentre)).toEqual({ cout: 0.5, fiabilite: 'approximatif' })
  })
  test('un poids sur un produit au paquet : la fraction du paquet si sa taille est écrite', () => {
    const resultat = coutLigne({ quantite: 35, unite: 'g' }, concentre)!
    expect(resultat.cout).toBeCloseTo(0.25)
    expect(resultat.fiabilite).toBe('ok')
    const sansTaille = produit({ nom: 'Mystère', conditionnement: 'pièce', prix: 2 })
    expect(coutLigne({ quantite: 35, unite: 'g' }, sansTaille)).toEqual({ cout: 2, fiabilite: 'approximatif' })
  })
  test('« à votre convenance » ne coûte rien', () => {
    expect(coutLigne({ quantite: null, unite: null }, creme)).toEqual({ cout: 0, fiabilite: 'ok' })
  })
  test('un produit sans aucun prix ne peut pas être chiffré', () => {
    expect(coutLigne({ quantite: 100, unite: 'g' }, produit({}))).toBeNull()
    expect(coutLigne({ quantite: 1, unite: 'paquet' }, produit({}))).toBeNull()
  })
})

describe('taillePaquet', () => {
  test('déduite du prix du paquet et du prix au kilo', () => {
    expect(taillePaquet(creme)).toEqual({ valeur: 0.25, unite: 'kg' })
    expect(taillePaquet(oeufs)!.valeur).toBeCloseTo(6)
  })
  test('lue sur l\'étiquette quand il n\'y a pas de prix au kilo', () => {
    expect(taillePaquet(produit({ conditionnement: '2 x 250 g', prix: 3 }))).toEqual({ valeur: 0.5, unite: 'kg' })
    expect(taillePaquet(produit({ conditionnement: '75 cl', prix: 3 }))).toEqual({ valeur: 0.75, unite: 'l' })
    expect(taillePaquet(produit({ conditionnement: '1,5 l', prix: 3 }))).toEqual({ valeur: 1.5, unite: 'l' })
    expect(taillePaquet(produit({ conditionnement: '6 pcs', prix: 3 }))).toEqual({ valeur: 6, unite: 'pièce' })
  })
  test('inconnue pour un produit vendu au poids ou sans étiquette lisible', () => {
    expect(taillePaquet(oignon)).toBeNull()
    expect(taillePaquet(produit({ conditionnement: 'le kg', prix: 3 }))).toBeNull()
  })
})

describe('besoinLigne', () => {
  test('exprime le besoin dans l\'unité où le produit est vendu', () => {
    expect(besoinLigne({ quantite: 100, unite: 'g' }, creme)).toEqual({ quantite: 0.1, unite: 'kg', fiabilite: 'ok' })
    expect(besoinLigne({ quantite: 2, unite: 'pièce' }, oeufs)).toEqual({ quantite: 2, unite: 'pièce', fiabilite: 'ok' })
    expect(besoinLigne({ quantite: 1, unite: null }, concentre)).toEqual({ quantite: 1, unite: 'paquet', fiabilite: 'approximatif' })
    expect(besoinLigne({ quantite: null, unite: null }, creme)).toEqual({ quantite: 0, unite: 'kg', fiabilite: 'ok' })
  })
})

describe('chiffrerRecette', () => {
  const lignes: LigneRecette[] = [
    { brut: '100 g Crème épaisse', nom: 'Crème épaisse', quantite: 100, unite: 'g' },
    { brut: '1 pièce(s) Oignon', nom: 'Oignon', quantite: 1, unite: 'pièce' },
    { brut: '1 cs Huile d\'olive', nom: 'Huile d\'olive', quantite: 1, unite: 'cs' },
    { brut: '1 sachet(s) Sumac', nom: 'Sumac', quantite: 1, unite: 'sachet' },
    { brut: 'à votre convenance Poivre et sel', nom: 'Poivre et sel', quantite: null, unite: null },
  ]
  const choix: Record<string, Choix> = {
    'Crème épaisse': { statut: 'valide', produit: creme },
    'Oignon': { statut: 'provisoire', produit: oignon },
    'Huile d\'olive': { statut: 'placard', produit: huile },
  }
  const choisir = (nom: string): Choix => choix[nom] ?? { statut: 'manquant', produit: null }

  test('additionne les lignes et compte ce qui manque ou reste incertain', () => {
    const recette = chiffrerRecette(lignes, 2, 2, choisir)
    expect(recette.total).toBe(0.58) // 0,40 de crème + 0,18 d'oignon
    expect(recette.manquants).toBe(1) // le sumac
    expect(recette.incertains).toBe(1) // l'oignon, au produit provisoire
    expect(recette.lignes.map((l) => [l.nom, l.statut, l.cout])).toEqual([
      ['Crème épaisse', 'valide', 0.4],
      ['Oignon', 'provisoire', 0.18],
      ['Huile d\'olive', 'placard', 0],
      ['Sumac', 'manquant', null],
      ['Poivre et sel', 'manquant', null],
    ])
  })

  test('adapte les quantités au nombre de personnes', () => {
    expect(chiffrerRecette(lignes, 2, 4, choisir).total).toBe(1.16)
    expect(chiffrerRecette(lignes, 2, 1, choisir).total).toBe(0.29)
  })

  test('un ingrédient sans quantité et sans produit ne compte pas comme manquant', () => {
    const recette = chiffrerRecette([lignes[4]!], 2, 2, choisir)
    expect(recette).toMatchObject({ total: 0, manquants: 0, incertains: 0 })
  })
})

describe('chiffrage à partir de la base', () => {
  async function preparer() {
    const { enregistrerFiche, enregistrerMenu, enregistrerProduits, mettreAuPlacard, ouvrirBase, validerLien } = await import('../server/utils/base')
    const { decouperIngredient } = await import('../server/utils/hellofresh')
    const base = ouvrirBase(':memory:')
    const maintenant = new Date('2026-12-04T10:00:00')
    enregistrerMenu(base, { semaine: '2026-W50', recettes: [
      { id: 'a', nom: 'Pâtes à la crème', sousTitre: null, url: 'u', image: null, minutes: 20, difficulte: 1, type: 'rapide', etiquettes: [] },
    ] })
    enregistrerFiche(base, 'a', { portions: 2, ingredients: [
      '100 g Crème épaisse', '200 g Farfalle', '1 cs Huile d\'olive', '1 sachet(s) Sumac',
    ].map(decouperIngredient) }, maintenant)
    enregistrerProduits(base, 'aldi', 'r', [
      { id: '1', nom: 'Crème épaisse', marque: null, conditionnement: '250 g', prix: 1, prixDeBase: 4, uniteDeBase: 'kg' },
      { id: '2', nom: 'Crème épaisse de luxe', marque: null, conditionnement: '250 g', prix: 2, prixDeBase: 8, uniteDeBase: 'kg' },
      { id: '3', nom: 'Farfalle', marque: null, conditionnement: '500 g', prix: 1, prixDeBase: 2, uniteDeBase: 'kg' },
      { id: '4', nom: 'Huile d\'olive', marque: null, conditionnement: '500 ml', prix: 5, prixDeBase: 10, uniteDeBase: 'l' },
    ], maintenant)
    return { base, maintenant, mettreAuPlacard, validerLien }
  }

  test('sans aucun choix, le site prend ses meilleures propositions, marquées provisoires', async () => {
    const { chiffrerUneRecette, listerRecettesChiffrees } = await import('../server/utils/chiffrage')
    const { base } = await preparer()
    const recette = chiffrerUneRecette(base, 'a', 2)!
    expect(recette.lignes.map((l) => [l.nom, l.statut, l.cout])).toEqual([
      ['Crème épaisse', 'provisoire', 0.4],
      ['Farfalle', 'provisoire', 0.4],
      ['Huile d\'olive', 'provisoire', 0.15],
      ['Sumac', 'manquant', null],
    ])
    expect(recette).toMatchObject({ total: 0.95, manquants: 1, incertains: 3 })
    expect(listerRecettesChiffrees(base, 4)[0]!.cout).toEqual({ total: 1.9, manquants: 1, incertains: 3 })
  })

  test('tes choix passent avant les propositions, et le placard ne coûte rien', async () => {
    const { chiffrerUneRecette } = await import('../server/utils/chiffrage')
    const { base, maintenant, mettreAuPlacard, validerLien } = await preparer()
    validerLien(base, 'Crème épaisse', 'aldi', '2', maintenant)
    mettreAuPlacard(base, 'Huile d\'olive', maintenant)
    const recette = chiffrerUneRecette(base, 'a', 2)!
    expect(recette.lignes.map((l) => [l.nom, l.statut, l.cout])).toEqual([
      ['Crème épaisse', 'valide', 0.8],
      ['Farfalle', 'provisoire', 0.4],
      ['Huile d\'olive', 'placard', 0],
      ['Sumac', 'manquant', null],
    ])
    expect(recette).toMatchObject({ total: 1.2, manquants: 1, incertains: 1 })
  })

  test('une recette inconnue rend null, et le nombre de personnes est borné', async () => {
    const { chiffrerUneRecette, lirePersonnes } = await import('../server/utils/chiffrage')
    const { base } = await preparer()
    expect(chiffrerUneRecette(base, 'inconnue', 2)).toBeNull()
    expect([lirePersonnes('4'), lirePersonnes(undefined), lirePersonnes('0'), lirePersonnes('99'), lirePersonnes('abc')]).toEqual([4, 2, 2, 2, 2])
  })
})

describe('bouillon : des cubes, pas des litres', () => {
  test('150 ml de bouillon = 3 g de cube (un cube de 10 g pour 500 ml)', async () => {
    const { normaliserLigne } = await import('../server/utils/cout')
    expect(normaliserLigne('Bouillon de légumes à faible teneur en sel', { quantite: 150, unite: 'ml' })).toEqual({ quantite: 3, unite: 'g' })
    expect(normaliserLigne('Bouillon de bœuf', { quantite: 0.5, unite: 'l' })).toEqual({ quantite: 10, unite: 'g' })
    expect(normaliserLigne('Cube de bouillon', { quantite: 1, unite: 'pièce' })).toEqual({ quantite: 1, unite: 'pièce' })
    expect(normaliserLigne('Lait', { quantite: 150, unite: 'ml' })).toEqual({ quantite: 150, unite: 'ml' })
  })
  test('trois recettes à 150 ml de bouillon tiennent dans un seul paquet de 12 cubes', async () => {
    const { calculerAchats } = await import('../server/utils/achats')
    const cubes = produit({ nom: 'Cubes de bouillon, 12 pcs', conditionnement: '12 x 10 g', prix: 2.4, prixDeBase: 20, uniteDeBase: 'kg' })
    const recette = (id: string) => ({ id, nom: id, portions: 2, lignes: [{ brut: '150 ml Bouillon', nom: 'Bouillon de légumes', quantite: 150, unite: 'ml' }] })
    const achats = calculerAchats([recette('a'), recette('b'), recette('c')], 2, () => ({ statut: 'valide', produit: cubes, aAcheter: true }))
    expect(achats.lignes[0]).toMatchObject({ paquets: 1, cout: 2.4 })
  })
})

describe('unités de la box sur un vrai produit au poids', () => {
  const reel = (nom: string, conditionnement: string, prix: number, kilos: number) =>
    produit({ magasin: 'perso', nom, conditionnement, prix, prixDeBase: Math.round(prix / kilos * 100) / 100, uniteDeBase: 'kg' })
  test('« 1 Concentré de tomate » ne dépasse pas une boîte de 70 g', () => {
    expect(besoinLigne({ quantite: 1, unite: null }, reel('Concentré de tomates 70g', '70 g', 0.39, 0.07))!.quantite).toBeCloseTo(0.07)
  })
  test('un « tube » de la box fait 25 g, pas un pot entier', () => {
    expect(besoinLigne({ quantite: 2, unite: 'tube' }, reel('Beurre de cacahuètes 350g', '350 g', 4.09, 0.35))!.quantite).toBeCloseTo(0.05)
  })
  test('sans unité, une pièce de viande reste à 150 g', () => {
    expect(besoinLigne({ quantite: 1, unite: null }, reel('Filet de poulet 450g', '450 g', 6.63, 0.45))!.quantite).toBeCloseTo(0.15)
  })
})
