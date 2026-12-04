import { describe, expect, test } from 'bun:test'
import type { Produit } from '../server/utils/base'
import { indexer } from '../server/utils/rapprochement'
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
