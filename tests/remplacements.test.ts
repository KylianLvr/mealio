import { describe, expect, test } from 'bun:test'
import type { Produit } from '../server/utils/base'
import { indexer, proposer } from '../server/utils/rapprochement'
import { proposerRemplacants, termesDeRemplacement } from '../server/utils/remplacements'

function produit(nom: string, rayon = 'r'): Produit {
  return { magasin: 'aldi', id: nom, nom, marque: null, conditionnement: null, prix: 1, prixDeBase: 2, uniteDeBase: 'kg', poidsPieceG: null, rayon, prixCorrige: false }
}
const index = indexer([
  produit('Lardons'), produit('Crevettes géantes'), produit('Hachis de poulet'), produit('Poulet à rôtir'),
  produit('Grana padano en bloc'), produit('Épices en sachet'), produit('Mélange de friandises', 'friandises-biscuits-et-chocolat/x'),
  produit('Harissa'), produit('Spaghettis'), produit('Sauce soja', 'sauces-epices-et-conserves/sauces-vinaigrettes-et-vinaigres'),
  produit('Vin rouge', 'vin/vin-rouge'), produit('Eau gazeuse au gingembre', 'eau-limonades-petillants/x'), produit('Gingembre frais'),
])
const premier = (ingredient: string) => proposerRemplacants(ingredient, index, 1)[0]?.produit.nom

describe('remplaçants', () => {
  test('table d\'équivalences de cuisine', () => {
    expect(premier('Guanciale')).toBe('Lardons')
    expect(premier('Parmigiano Reggiano AOP')).toBe('Grana padano en bloc')
    expect(premier('Casarecce')).toBe('Spaghettis')
  })
  test('le mot principal quand le nom diffère', () => {
    expect(premier('Grosses crevettes')).toBe('Crevettes géantes')
  })
  test('la viande hachée devient du « hachis », pas des épices', () => {
    expect(premier('Poulet haché aux épices méditerranéennes')).toBe('Hachis de poulet')
    expect(termesDeRemplacement('Poulet haché aux épices méditerranéennes')[0]).toBe('hachis poulet')
  })
  test('« Hello » est ignoré : Hello Harissa → Harissa', () => {
    expect(premier('Hello Harissa')).toBe('Harissa')
  })
  test('jamais de boisson ni de friandise en remplacement', () => {
    const noms = proposerRemplacants('Pâte de citronnelle, gingembre et ail', index, 4).map((p) => p.produit.nom)
    expect(noms).toContain('Gingembre frais')
    expect(noms).not.toContain('Eau gazeuse au gingembre')
    expect(proposerRemplacants('Sumac', index, 4).map((p) => p.produit.nom)).not.toContain('Mélange de friandises')
  })
  test('un rayon « sauces-vinaigrettes » n\'est pas pris pour du vin', () => {
    expect(premier('Ketjap')).toBe('Sauce soja')
    expect(proposerRemplacants('Sauce au vin rouge', index, 4).map((p) => p.produit.nom)).not.toContain('Vin rouge')
  })
  test('rien quand rien ne ressemble', () => {
    expect(proposerRemplacants('Xyzzy', index)).toEqual([])
  })
})

describe('précisions qui se contredisent', () => {
  const index2 = indexer([
    produit('Graines de grenade'), produit('Courge butternut'), produit('Haricots fins'), produit('Haricots rouges'),
    produit('Feta grecque'), produit('Fromage frais'), produit('Noisettes'), produit('Vinaigre d\'alcool'),
  ])
  const premier2 = (ingredient: string) => proposerRemplacants(ingredient, index2, 1)[0]?.produit.nom ?? '—'
  const direct = (ingredient: string) => proposer(ingredient, index2, 1)[0]?.produit.nom ?? '—'

  test('jamais de graines de grenade ni de courge entière pour des graines de courge', () => {
    expect(direct('Graines de courge')).toBe('—')
    expect(premier2('Graines de courge')).toBe('—')
  })
  test('des haricots rouges plutôt que des haricots verts pour des haricots noirs', () => {
    expect(direct('Haricots noirs')).toBe('—')
    expect(premier2('Haricots noirs')).toBe('Haricots rouges')
  })
  test('le fromage à la grecque est de la feta', () => {
    expect(direct('Fromage à la grecque')).toBe('Feta grecque')
  })
  test('une simple précision n\'empêche rien : noisettes grillées → noisettes', () => {
    expect(direct('Noisettes grillées')).toBe('Noisettes')
  })
  test('un vinaigre reste un vinaigre', () => {
    expect(premier2('Vinaigre balsamique noir')).toBe('Vinaigre d\'alcool')
  })
})
