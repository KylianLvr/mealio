import { describe, expect, test } from 'bun:test'
import { type RecetteACuisiner, calculerAchats } from '../server/utils/achats'
import type { Produit } from '../server/utils/base'
import type { Choix, LigneRecette } from '../server/utils/cout'
import { type Candidat, composerMenu, hasard } from '../server/utils/menu'

function produit(champs: Partial<Produit>): Produit {
  return {
    magasin: 'aldi', id: champs.nom ?? '1', nom: 'Produit', marque: null, conditionnement: null,
    prix: null, prixDeBase: null, uniteDeBase: null, poidsPieceG: null, rayon: null, prixCorrige: false, ...champs,
  }
}

const PRODUITS: Record<string, Produit> = {
  'Crème': produit({ nom: 'Crème', conditionnement: '250 g', prix: 1, prixDeBase: 4, uniteDeBase: 'kg', rayon: 'laitiers' }),
  'Farfalle': produit({ nom: 'Farfalle', conditionnement: '500 g', prix: 1, prixDeBase: 2, uniteDeBase: 'kg', rayon: 'pates' }),
  'Oignon': produit({ magasin: 'estimation', nom: 'Oignon', prixDeBase: 1.5, uniteDeBase: 'kg', poidsPieceG: 120, rayon: 'frais' }),
  'Concentré': produit({ nom: 'Concentré', conditionnement: '70 g', prix: 0.5, rayon: 'conserves' }),
  'Saumon': produit({ nom: 'Saumon', conditionnement: '250 g', prix: 6, prixDeBase: 24, uniteDeBase: 'kg', rayon: 'poisson' }),
  'Riz': produit({ nom: 'Riz', conditionnement: '1 kg', prix: 2, prixDeBase: 2, uniteDeBase: 'kg', rayon: 'pates' }),
  'Safran': produit({ nom: 'Safran', conditionnement: '100 g', prix: 30, prixDeBase: 300, uniteDeBase: 'kg', rayon: 'epices' }),
}
const AU_PLACARD = new Set(['Huile'])
const PROVISOIRES = new Set(['Farfalle'])

function choisir(nom: string): Choix {
  if (AU_PLACARD.has(nom)) return { statut: 'placard', produit: null }
  const trouve = PRODUITS[nom]
  if (!trouve) return { statut: 'manquant', produit: null }
  return { statut: PROVISOIRES.has(nom) ? 'provisoire' : 'valide', produit: trouve }
}

function ligne(quantite: number | null, unite: string | null, nom: string): LigneRecette {
  return { brut: `${quantite ?? ''} ${unite ?? ''} ${nom}`.trim(), nom, quantite, unite }
}

function recette(id: string, lignes: LigneRecette[], type: Candidat['type'] = 'rapide'): Candidat {
  return { id, nom: `Recette ${id}`, portions: 2, lignes, type, complete: lignes.every((l) => l.quantite === null || choisir(l.nom).statut !== 'manquant') }
}

const patesCreme = recette('pates', [ligne(100, 'g', 'Crème'), ligne(200, 'g', 'Farfalle'), ligne(1, 'pièce', 'Oignon'), ligne(1, 'cs', 'Huile')])
const gratin = recette('gratin', [ligne(150, 'g', 'Crème'), ligne(2, 'pièce', 'Oignon')])
const saumon = recette('saumon', [ligne(250, 'g', 'Saumon'), ligne(150, 'g', 'Riz')], 'classique')
const mystere = recette('mystere', [ligne(100, 'g', 'Riz'), ligne(1, 'sachet', 'Sumac')])

describe('calculerAchats', () => {
  test('compte des paquets entiers et laisse le placard de côté', () => {
    const achats = calculerAchats([patesCreme], 2, choisir)
    const parNom = Object.fromEntries(achats.lignes.map((l) => [l.produit.nom, l]))
    expect(parNom['Crème']).toMatchObject({ paquets: 1, cout: 1, coutUtilise: 0.4 })
    expect(parNom['Farfalle']).toMatchObject({ paquets: 1, cout: 1, coutUtilise: 0.4, provisoire: true })
    // Produit frais estimé au kilo : au moins l'achat minimum, pas seulement la part utilisée.
    expect(parNom['Oignon']).toMatchObject({ paquets: null, cout: 0.75, coutUtilise: 0.18, minimum: true })
    expect(parNom['Oignon']!.valeurReste).toBe(0.57)
    expect(achats.total).toBe(2.75)
    expect(achats.totalUtilise).toBe(0.98)
    expect(achats.placard).toEqual(['Huile'])
    expect(achats.manquants).toEqual([])
  })

  test('achat minimum d\'un produit frais estimé : un pot pour une herbe, 0,75 € pour un légume', async () => {
    const { achatMinimum } = await import('../server/utils/achats')
    expect(achatMinimum(50)).toBe(1) // herbe à 50 €/kg : un pot de 20 g
    expect(achatMinimum(1.5)).toBe(0.75)
    // Au-delà du minimum, on paie ce qu'on prend.
    const beaucoup = calculerAchats([patesCreme], 20, choisir).lignes.find((l) => l.produit.nom === 'Oignon')!
    expect(beaucoup.cout).toBe(beaucoup.coutUtilise)
    expect(beaucoup.minimum).toBeUndefined()
  })

  test('deux recettes se partagent le même pot', () => {
    const achats = calculerAchats([patesCreme, gratin], 2, choisir)
    const creme = achats.lignes.find((l) => l.produit.nom === 'Crème')!
    expect(creme.paquets).toBe(1) // 100 g + 150 g = un seul pot de 250 g
    expect(creme.recettes).toEqual(['Recette pates', 'Recette gratin'])
    expect(creme.cout).toBe(1)
    expect(creme.coutUtilise).toBe(1)
  })

  test('plus de monde, plus de paquets', () => {
    const creme = (personnes: number) => calculerAchats([patesCreme, gratin], personnes, choisir).lignes.find((l) => l.produit.nom === 'Crème')!
    expect(creme(4).paquets).toBe(2) // 500 g
    expect(creme(6).paquets).toBe(3) // 750 g
  })

  test('un produit au paquet sans prix au kilo : les fractions s\'additionnent', () => {
    const a = recette('a', [ligne(35, 'g', 'Concentré')])
    const b = recette('b', [ligne(30, 'g', 'Concentré')])
    const c = recette('c', [ligne(40, 'g', 'Concentré')])
    expect(calculerAchats([a, b], 2, choisir).lignes[0]).toMatchObject({ paquets: 1, cout: 0.5 })
    expect(calculerAchats([a, b, c], 2, choisir).lignes[0]).toMatchObject({ paquets: 2, cout: 1 })
  })

  test('un ingrédient sans produit est signalé, pas compté', () => {
    const achats = calculerAchats([mystere], 2, choisir)
    expect(achats.manquants).toEqual([{ recette: 'Recette mystere', ingredient: 'Sumac' }])
    expect(achats.lignes.map((l) => l.produit.nom)).toEqual(['Riz'])
  })

  test('les achats sont rangés par rayon', () => {
    const rayons = calculerAchats([patesCreme, saumon], 2, choisir).lignes.map((l) => l.produit.rayon)
    expect(rayons).toEqual([...rayons].sort())
  })
})

describe('hasard', () => {
  test('la même graine donne la même suite, une autre graine une autre suite', () => {
    const suite = (graine: number) => { const tirer = hasard(graine); return [tirer(), tirer(), tirer()] }
    expect(suite(7)).toEqual(suite(7))
    expect(suite(7)).not.toEqual(suite(8))
    expect(suite(7).every((n) => n >= 0 && n < 1)).toBe(true)
  })
})

describe('composerMenu', () => {
  const candidats = [patesCreme, gratin, saumon, mystere]
  const demande = { budget: 50, personnes: 2, repas: 2, types: [], graine: 1 }

  test('rend le nombre de repas demandé, sans doublon', () => {
    const menu = composerMenu(candidats, demande, choisir)
    expect(menu.recettes).toHaveLength(2)
    expect(new Set(menu.recettes).size).toBe(2)
    expect(menu.dansLeBudget).toBe(true)
  })

  test('évite une recette qui laisse presque tout un paquet cher', () => {
    // 1 g de safran oblige à acheter une boîte de 30 € : la recette n'est jamais retenue.
    const safran = recette('safran', [ligne(1, 'g', 'Safran'), ligne(150, 'g', 'Crème')])
    for (const graine of [1, 2, 3, 4, 5]) {
      expect(composerMenu([patesCreme, gratin, safran], { ...demande, budget: 100, graine }, choisir).recettes).not.toContain('safran')
    }
  })

  test('reste sous le budget quand c\'est possible', () => {
    // Le saumon (6 €) ne rentre pas dans 5 €.
    const menu = composerMenu(candidats, { ...demande, budget: 5 }, choisir)
    expect(menu.recettes).not.toContain('saumon')
    expect(menu.achats.total).toBeLessThanOrEqual(5)
  })

  test('signale un budget impossible à tenir', () => {
    const menu = composerMenu(candidats, { ...demande, budget: 1 }, choisir)
    expect(menu.dansLeBudget).toBe(false)
    expect(menu.recettes).toHaveLength(2)
  })

  test('respecte les types demandés', () => {
    const menu = composerMenu(candidats, { ...demande, repas: 1, types: ['classique'] }, choisir)
    expect(menu.recettes).toEqual(['saumon'])
  })

  test('garde les recettes verrouillées et écarte celles qu\'on remplace', () => {
    const menu = composerMenu(candidats, { ...demande, garder: ['saumon'], exclure: ['gratin'] }, choisir)
    expect(menu.recettes[0]).toBe('saumon')
    expect(menu.recettes).not.toContain('gratin')
    expect(menu.recettes).toHaveLength(2)
  })

  test('n\'utilise une recette incomplète que s\'il n\'y a pas assez de recettes complètes', () => {
    expect(composerMenu(candidats, { ...demande, repas: 3 }, choisir).recettes).not.toContain('mystere')
    expect(composerMenu(candidats, { ...demande, repas: 4 }, choisir).recettes).toContain('mystere')
  })

  test('une autre graine donne un autre menu', () => {
    // Huit recettes équivalentes (même produit, même gaspillage) : seule l'envie du jour les départage.
    const pareilles = Array.from({ length: 8 }, (_, i) => recette(`r${i}`, [ligne(250, 'g', 'Saumon')]))
    const menus = new Set([1, 2, 3, 4, 5, 6].map((graine) =>
      [...composerMenu(pareilles, { ...demande, repas: 3, graine }, choisir).recettes].sort().join(',')))
    expect(menus.size).toBeGreaterThan(1)
  })

  test('s\'il n\'y a pas assez de recettes, rend celles qui existent', () => {
    expect(composerMenu(candidats, { ...demande, repas: 9 }, choisir).recettes).toHaveLength(4)
  })
})

describe('besoins des recettes dans la liste d\'achats', () => {
  test('quantités par ingrédient, additionnées entre recettes', () => {
    const achats = calculerAchats([patesCreme, gratin], 4, choisir)
    const creme = achats.lignes.find((l) => l.produit.nom === 'Crème')!
    expect(creme.besoins).toEqual([{ ingredient: 'Crème', quantite: 500, unite: 'g' }]) // (100 + 150) × 2
  })
})

describe('garde-manger dans la liste d\'achats', () => {
  const stockDe = (nom: string, quantite: number) => new Map([[`aldi|${nom}`, { produit: PRODUITS[nom]!, quantite, unite: 'kg' as const }]])

  test('un reste suffisant : rien à acheter, et ce qui en reste est compté', () => {
    // pâtes : 100 g de crème ; il reste 200 g au garde-manger.
    const achats = calculerAchats([patesCreme], 2, choisir, stockDe('Crème', 0.2))
    const creme = achats.lignes.find((l) => l.produit.nom === 'Crème')!
    expect(creme).toMatchObject({ paquets: 0, cout: 0, coutUtilise: 0.4 })
    expect(creme.depuisStock).toBeCloseTo(0.1)
    expect(creme.resteApres).toBeCloseTo(0.1)
    expect(creme.valeurReste).toBe(0.4)
  })

  test('un reste insuffisant : on n\'achète que ce qui manque', () => {
    // gratin : 150 g de crème, 50 g au garde-manger → il manque 100 g → un pot de 250 g, il en restera 150 g.
    const achats = calculerAchats([gratin], 2, choisir, stockDe('Crème', 0.05))
    const creme = achats.lignes.find((l) => l.produit.nom === 'Crème')!
    expect(creme).toMatchObject({ paquets: 1, cout: 1 })
    expect(creme.resteApres).toBeCloseTo(0.15)
  })

  test('un reste que le menu n\'utilise pas reste compté à part', () => {
    const achats = calculerAchats([saumon], 2, choisir, stockDe('Crème', 0.2))
    expect(achats.stockNonUtilise.map((e) => [e.produit.nom, e.valeur])).toEqual([['Crème', 0.8]])
    expect(achats.valeurRestes).toBe(achats.lignes.reduce((s, l) => s + l.valeurReste, 0) + 0.8)
  })
})
