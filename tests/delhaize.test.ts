import { describe, expect, test } from 'bun:test'
import {
  ecrireMagasinChoisi, enregistrerFiche, enregistrerMenu, enregistrerProduits, listerIngredientsDistincts,
  listerProduitsAvecPrix, mettreAuPlacard, ouvrirBase, validerLien,
} from '../server/utils/base'
import { actualiserCatalogueDelhaize, lireEtatCatalogueDelhaize } from '../server/utils/catalogue'
import { corpsRecherche, extraireProduitsDelhaize, lirePrixDeBase, termeDeRecherche } from '../server/utils/delhaize'
import { decouperIngredient } from '../server/utils/hellofresh'

const LARDONS = {
  code: 'F1', name: 'Lardons | Fumés', manufacturerName: 'Delhaize',
  price: { value: 1.91, supplementaryPriceLabel1: '7,64 €/kg', supplementaryPriceLabel2: '250 gr' },
}
const COURGETTE = {
  code: 'F2', name: 'Courgette', manufacturerName: null,
  price: { value: 0.85, supplementaryPriceLabel1: '0,85 €/pc', supplementaryPriceLabel2: '1 pc' },
}
const reponse = (produits: unknown[]) => JSON.stringify({ data: { productSearch: { products: produits } } })

describe('lecture Delhaize', () => {
  test('la question porte le terme cherché et le nom d\'opération', () => {
    const corps = JSON.parse(corpsRecherche('lardons', 4))
    expect(corps.variables).toMatchObject({ searchQuery: 'lardons', pageSize: 4, lang: 'fr' })
    expect(corps.query).toContain(`query ${corps.operationName}(`)
  })
  test('le terme cherché perd les précisions entre crochets', () => {
    expect(termeDeRecherche('Beurre [végétal]')).toBe('Beurre')
    expect(termeDeRecherche('Miel [ou alternative vegan]')).toBe('Miel')
  })
  test('prix au kilo, au litre, à la pièce', () => {
    expect(lirePrixDeBase('7,64 €/kg')).toEqual({ prix: 7.64, unite: 'kg' })
    expect(lirePrixDeBase('2,10 €/l')).toEqual({ prix: 2.1, unite: 'l' })
    expect(lirePrixDeBase('0,85 €/pc')).toEqual({ prix: 0.85, unite: 'pièce' })
    expect(lirePrixDeBase('1.234,50 €/kg')).toEqual({ prix: 1234.5, unite: 'kg' })
    expect(lirePrixDeBase('3 €/lavage')).toBeNull()
    expect(lirePrixDeBase(null)).toBeNull()
  })
  test('lit les produits et nettoie nom et format', () => {
    expect(extraireProduitsDelhaize(reponse([LARDONS, COURGETTE, LARDONS, { code: 'x' }]))).toEqual([
      { id: 'F1', nom: 'Lardons Fumés', marque: 'Delhaize', conditionnement: '250 g', prix: 1.91, prixDeBase: 7.64, uniteDeBase: 'kg' },
      { id: 'F2', nom: 'Courgette', marque: null, conditionnement: '1 pc', prix: 0.85, prixDeBase: 0.85, uniteDeBase: 'pièce' },
    ])
  })
  test('une réponse d\'erreur ou inconnue lève une exception', () => {
    expect(() => extraireProduitsDelhaize(JSON.stringify({ errors: [{ message: 'non' }] }))).toThrow('refusé la recherche : non')
    expect(() => extraireProduitsDelhaize('{}')).toThrow('non reconnue')
  })
})

function baseAvecRecette() {
  const base = ouvrirBase(':memory:')
  const maintenant = new Date('2026-12-04T10:00:00')
  enregistrerMenu(base, { semaine: '2026-W50', recettes: [
    { id: 'a', nom: 'A', sousTitre: null, url: 'u', image: null, minutes: 20, difficulte: 1, type: 'rapide', etiquettes: [] },
  ] })
  enregistrerFiche(base, 'a', { portions: 2, ingredients: ['200 g Lardons', '1 pièce(s) Courgette', '1 cs Huile'].map(decouperIngredient) }, maintenant)
  enregistrerProduits(base, 'aldi', 'viande/porc', [
    { id: 'A1', nom: 'Lardons', marque: null, conditionnement: '200 g', prix: 1.5, prixDeBase: 7.5, uniteDeBase: 'kg' },
  ], maintenant)
  mettreAuPlacard(base, 'Huile', maintenant)
  return { base, maintenant }
}

describe('catalogue Delhaize', () => {
  test('une recherche par ingrédient hors placard, avec une pause entre deux', async () => {
    const { base, maintenant } = baseAvecRecette()
    const termes: string[] = []
    const pauses: number[] = []
    const bilan = await actualiserCatalogueDelhaize(base, {
      chercher: async (corps) => {
        const terme = JSON.parse(corps).variables.searchQuery
        termes.push(terme)
        return reponse(terme === 'Lardons' ? [LARDONS] : [COURGETTE])
      },
      pause: async (ms) => { pauses.push(ms) },
      maintenant: () => maintenant,
    }, 1500)
    expect(termes.sort()).toEqual(['Courgette', 'Lardons'])
    expect(pauses).toEqual([1500])
    expect(bilan).toMatchObject({ rayonsLus: 2, rayonsEnEchec: 0, produits: 2, avecPrix: 2 })
    expect(lireEtatCatalogueDelhaize(base).derniereActualisation).toBe(maintenant.toISOString())
  })

  test('si toutes les recherches échouent, l\'actualisation est en échec', async () => {
    const { base, maintenant } = baseAvecRecette()
    await expect(actualiserCatalogueDelhaize(base, {
      chercher: async () => { throw new Error('réseau') },
      pause: async () => {},
      maintenant: () => maintenant,
    }, 0)).rejects.toThrow('aucune recherche')
    expect(lireEtatCatalogueDelhaize(base).derniereActualisation).toBeNull()
  })

  test('chaque magasin voit ses produits et garde ses propres choix', async () => {
    const { base, maintenant } = baseAvecRecette()
    enregistrerProduits(base, 'delhaize', 'delhaize', extraireProduitsDelhaize(reponse([LARDONS])), maintenant)

    expect(listerProduitsAvecPrix(base).map((p) => p.magasin)).toEqual(['aldi']) // Colruyt par défaut : base Aldi
    expect(validerLien(base, 'Lardons', 'aldi', 'A1', maintenant)).toBe(true)
    expect(validerLien(base, 'Lardons', 'delhaize', 'F1', maintenant)).toBe(false) // pas un produit pour Colruyt

    ecrireMagasinChoisi(base, 'delhaize')
    expect(listerProduitsAvecPrix(base).map((p) => p.magasin)).toEqual(['delhaize'])
    expect(listerIngredientsDistincts(base).find((i) => i.nom === 'Lardons')!.lien).toBeNull()
    expect(validerLien(base, 'Lardons', 'delhaize', 'F1', maintenant)).toBe(true)

    ecrireMagasinChoisi(base, 'aldi')
    expect(listerIngredientsDistincts(base).find((i) => i.nom === 'Lardons')!.lien?.id).toBe('A1')
  })
})
