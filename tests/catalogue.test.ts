import { describe, expect, test } from 'bun:test'
import { ADRESSE_RAYONS, extraireProduits, extraireRayons } from '../server/utils/aldi'
import { compterProduits, ouvrirBase } from '../server/utils/base'
import { actualiserCatalogue, lireEtatCatalogue } from '../server/utils/catalogue'
import type { Outils } from '../server/utils/reserve'

function pageRayons(cles: string[]): string {
  return cles.map((cle) => `<a href="/fr/produits/${cle}.html">rayon</a>`).join('')
}

function pageProduits(fiches: unknown[] | null): string {
  const algoliaState = fiches === null ? null : { initialResults: { index: { results: [{ hits: fiches }] } } }
  const donnees = { props: { pageProps: { algoliaState } } }
  return `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(donnees)}</script>`
}

const CREME = {
  objectID: 4521,
  name: ' Crème légère ',
  brandName: 'MILSANI®',
  salesUnit: '250 ml',
  currentPrice: { priceValue: 0.75, basePrice: [{ basePriceValue: 3, basePriceScale: 'par l' }] },
}
const FENOUIL = { objectID: 9247, name: 'Fenouil', salesUnit: 'le kg', currentPrice: null }

describe('extraireRayons', () => {
  test('garde les sous-rayons, sans doublon, triés', () => {
    const html = pageRayons(['viande/volaille', 'pates-riz-et-cuisine-du-monde/riz-et-couscous', 'viande/volaille'])
      + '<a href="/fr/produits/viande.html">rayon principal</a>'
    expect(extraireRayons(html)).toEqual([
      { cle: 'pates-riz-et-cuisine-du-monde/riz-et-couscous', url: 'https://www.aldi.be/fr/produits/pates-riz-et-cuisine-du-monde/riz-et-couscous.html' },
      { cle: 'viande/volaille', url: 'https://www.aldi.be/fr/produits/viande/volaille.html' },
    ])
  })
  test('écarte les rayons qui ne servent pas à cuisiner', () => {
    const html = pageRayons(['menage/lessive', 'aliments-pour-animaux/nourriture-pour-chats', 'marques-aldi/milsani', 'viande/volaille'])
    expect(extraireRayons(html).map((r) => r.cle)).toEqual(['viande/volaille'])
  })
})

describe('extraireProduits', () => {
  test('lit le prix, le prix de base et nettoie le nom et la marque', () => {
    expect(extraireProduits(pageProduits([CREME]))).toEqual([{
      id: '4521', nom: 'Crème légère', marque: 'MILSANI', conditionnement: '250 ml',
      prix: 0.75, prixDeBase: 3, uniteDeBase: 'l',
    }])
  })
  test('un produit sans prix publié est gardé, avec un prix vide', () => {
    expect(extraireProduits(pageProduits([FENOUIL]))).toEqual([{
      id: '9247', nom: 'Fenouil', marque: null, conditionnement: 'le kg',
      prix: null, prixDeBase: null, uniteDeBase: null,
    }])
  })
  test('reconnaît les prix au kilo et à la pièce, ignore une échelle inconnue', () => {
    const avec = (echelle: string) => extraireProduits(pageProduits([{
      objectID: 1, name: 'Test', currentPrice: { priceValue: 2, basePrice: [{ basePriceValue: 8, basePriceScale: echelle }] },
    }]))[0]!
    expect(avec('par kg').uniteDeBase).toBe('kg')
    expect(avec('par pce').uniteDeBase).toBe('pièce')
    expect(avec('par lavage')).toMatchObject({ prix: 2, prixDeBase: null, uniteDeBase: null })
  })
  test('ignore les doublons et les fiches incomplètes', () => {
    expect(extraireProduits(pageProduits([CREME, CREME, { objectID: 7 }, { name: 'Sans numéro' }]))).toHaveLength(1)
  })
  test('une page de rayon sans produit rend une liste vide', () => {
    expect(extraireProduits(pageProduits(null))).toEqual([])
  })
  test('refuse une page qui n\'est pas une page Aldi', () => {
    expect(() => extraireProduits('<html>Accès refusé</html>')).toThrow('bloc de données introuvable')
  })
})

/** De faux outils dont l'horloge avance d'une seconde à chaque lecture de l'heure. */
function fauxOutils(pages: Record<string, string>, depart = '2026-12-04T10:00:00') {
  let instant = new Date(depart).getTime()
  const pauses: number[] = []
  const outils: Outils = {
    telecharger: async (adresse) => {
      const page = pages[adresse]
      if (page === undefined) throw new Error(`page absente : ${adresse}`)
      return page
    },
    pause: async (ms) => { pauses.push(ms) },
    maintenant: () => new Date(instant += 1000),
  }
  return { outils, pauses }
}

const URL_CREME = 'https://www.aldi.be/fr/produits/produits-laitiers-oeufs-et-beurre/beurre-margarine-et-creme.html'
const URL_LEGUMES = 'https://www.aldi.be/fr/produits/pommes-de-terre-fruits-et-legumes/legumes-frais.html'
const RAYONS = pageRayons([
  'produits-laitiers-oeufs-et-beurre/beurre-margarine-et-creme',
  'pommes-de-terre-fruits-et-legumes/legumes-frais',
])

describe('actualiserCatalogue', () => {
  test('lit chaque rayon et compte les produits avec prix', async () => {
    const base = ouvrirBase(':memory:')
    const { outils, pauses } = fauxOutils({
      [ADRESSE_RAYONS]: RAYONS, [URL_CREME]: pageProduits([CREME]), [URL_LEGUMES]: pageProduits([FENOUIL]),
    })
    const bilan = await actualiserCatalogue(base, outils, 1500)
    expect(bilan).toEqual({ rayonsLus: 2, rayonsEnEchec: 0, produits: 2, avecPrix: 1, retires: 0 })
    expect(pauses).toEqual([1500, 1500])
    expect(lireEtatCatalogue(base)).toMatchObject({ total: 2, avecPrix: 1 })
    expect(lireEtatCatalogue(base).derniereActualisation).not.toBeNull()
  })

  test('met à jour un prix qui a changé', async () => {
    const base = ouvrirBase(':memory:')
    const pages = { [ADRESSE_RAYONS]: RAYONS, [URL_CREME]: pageProduits([CREME]), [URL_LEGUMES]: pageProduits([]) }
    await actualiserCatalogue(base, fauxOutils(pages).outils, 0)
    const plusChere = { ...CREME, currentPrice: { priceValue: 0.85, basePrice: [{ basePriceValue: 3.4, basePriceScale: 'par l' }] } }
    await actualiserCatalogue(base, fauxOutils({ ...pages, [URL_CREME]: pageProduits([plusChere]) }, '2026-12-11T10:00:00').outils, 0)
    const ligne = base.prepare('select prix, prix_base from produits where id = ?').get('4521') as any
    expect(ligne).toEqual({ prix: 0.85, prix_base: 3.4 })
  })

  test('retire un produit qui a quitté l\'assortiment', async () => {
    const base = ouvrirBase(':memory:')
    const pages = { [ADRESSE_RAYONS]: RAYONS, [URL_CREME]: pageProduits([CREME]), [URL_LEGUMES]: pageProduits([FENOUIL]) }
    await actualiserCatalogue(base, fauxOutils(pages).outils, 0)
    const bilan = await actualiserCatalogue(base, fauxOutils({ ...pages, [URL_LEGUMES]: pageProduits([]) }, '2026-12-11T10:00:00').outils, 0)
    expect(bilan.retires).toBe(1)
    expect(compterProduits(base, 'aldi')).toEqual({ total: 1, avecPrix: 1 })
  })

  test('un rayon en panne ne fait disparaître aucun produit', async () => {
    const base = ouvrirBase(':memory:')
    const pages: Record<string, string> = { [ADRESSE_RAYONS]: RAYONS, [URL_CREME]: pageProduits([CREME]), [URL_LEGUMES]: pageProduits([FENOUIL]) }
    await actualiserCatalogue(base, fauxOutils(pages).outils, 0)
    delete pages[URL_LEGUMES]
    const bilan = await actualiserCatalogue(base, fauxOutils(pages, '2026-12-11T10:00:00').outils, 0)
    expect(bilan).toMatchObject({ rayonsLus: 1, rayonsEnEchec: 1, retires: 0, produits: 2 })
  })

  test('une page de rayons illisible ne touche à rien', async () => {
    const base = ouvrirBase(':memory:')
    await expect(actualiserCatalogue(base, fauxOutils({ [ADRESSE_RAYONS]: '<html>Accès refusé</html>' }).outils, 0))
      .rejects.toThrow('aucun rayon trouvé')
    expect(lireEtatCatalogue(base).derniereActualisation).toBeNull()
  })
})
