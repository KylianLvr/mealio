import { describe, expect, test } from 'bun:test'
import {
  enregistrerMenu, lireIngredients, listerRecettes, ouvrirBase, recettesDeLaSemaine, recettesSansIngredients,
} from '../server/utils/base'
import type { Menu, RecetteMenu } from '../server/utils/hellofresh'
import {
  ADRESSE_JOW, ADRESSE_MENU, actualiserReserve, adresseMarmiton, ajouterAutresSites, adresseFiche, debutDeSemaine, doitActualiser, lireDerniereActualisation, type Outils,
} from '../server/utils/reserve'

function recette(id: string, minutes = 25): RecetteMenu {
  return {
    id, nom: `Recette ${id}`, sousTitre: null, url: `https://hf.test/recipes/${id}`, image: null,
    minutes, difficulte: 1, type: minutes <= 20 ? 'rapide' : 'classique', etiquettes: ['Famille'],
  }
}

function pageMenu(semaine: string, recettes: RecetteMenu[]): string {
  const courses = recettes.map((r) => ({
    recipe: { id: r.id, name: r.nom, websiteUrl: r.url, totalTime: `PT${r.minutes}M`, tags: [] },
  }))
  const donnees = { props: { pageProps: { ssrPayload: { activeWeek: semaine, courses } } } }
  return `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(donnees)}</script>`
}

function pageFiche(lignes: string[]): string {
  return `<script type="application/ld+json">${JSON.stringify({ '@type': 'Recipe', 'recipeYield': 2, 'recipeIngredient': lignes })}</script>`
}

/** De faux outils : aucune page n'est vraiment téléchargée. */
function fauxOutils(pages: Record<string, string>, maintenant = new Date('2026-12-04T10:00:00')) {
  const demandes: string[] = []
  const pauses: number[] = []
  const outils: Outils = {
    telecharger: async (adresse) => {
      demandes.push(adresse)
      const page = pages[adresse]
      if (page === undefined) throw new Error(`page absente : ${adresse}`)
      return page
    },
    pause: async (ms) => { pauses.push(ms) },
    maintenant: () => maintenant,
  }
  return { outils, demandes, pauses }
}

describe('doitActualiser', () => {
  const vendredi = new Date('2026-12-04T10:00:00')
  test('la semaine commence le lundi à minuit', () => {
    // La semaine Mealio commence le dimanche à 18 h (heure de la mise à jour automatique).
    expect(debutDeSemaine(vendredi)).toEqual(new Date('2026-11-29T18:00:00'))
    expect(debutDeSemaine(new Date('2026-12-06T17:59:00'))).toEqual(new Date('2026-11-29T18:00:00'))
    expect(debutDeSemaine(new Date('2026-12-06T18:00:00'))).toEqual(new Date('2026-12-06T18:00:00'))
    expect(debutDeSemaine(new Date('2026-12-07T09:00:00'))).toEqual(new Date('2026-12-06T18:00:00'))
  })
  test('oui si jamais actualisée ou date illisible', () => {
    expect(doitActualiser(null, vendredi)).toBe(true)
    expect(doitActualiser('n\'importe quoi', vendredi)).toBe(true)
  })
  test('non si déjà actualisée cette semaine', () => {
    expect(doitActualiser(new Date('2026-11-30T08:00:00').toISOString(), vendredi)).toBe(false)
    // Mise à jour du dimanche soir : rien à refaire le lundi.
    expect(doitActualiser(new Date('2026-12-06T20:00:00').toISOString(), new Date('2026-12-07T09:00:00'))).toBe(false)
  })
  test('oui si la dernière actualisation date de la semaine d\'avant', () => {
    expect(doitActualiser(new Date('2026-11-29T17:00:00').toISOString(), vendredi)).toBe(true)
  })
})

describe('adresseFiche', () => {
  test('demande la fiche en français', () => {
    expect(adresseFiche('https://www.hellofresh.be/recipes/farfalle-abc')).toBe('https://www.hellofresh.be/recipes/farfalle-abc?locale=fr-BE')
    expect(adresseFiche('https://www.hellofresh.be/recipes/farfalle-abc?locale=nl-BE')).toBe('https://www.hellofresh.be/recipes/farfalle-abc?locale=fr-BE')
  })
})

describe('enregistrerMenu', () => {
  test('compte les nouvelles recettes et garde la première semaine', () => {
    const base = ouvrirBase(':memory:')
    const semaine50: Menu = { semaine: '2026-W50', recettes: [recette('a'), recette('b')] }
    const semaine51: Menu = { semaine: '2026-W51', recettes: [recette('b'), recette('c')] }
    expect(enregistrerMenu(base, semaine50)).toBe(2)
    expect(enregistrerMenu(base, semaine51)).toBe(1)

    const b = base.prepare('select premiere_semaine, derniere_semaine from recettes where id = ?').get('b') as any
    expect(b.premiere_semaine).toBe('2026-W50')
    expect(b.derniere_semaine).toBe('2026-W51')
    expect(recettesSansIngredients(base)).toHaveLength(3)
  })
})

describe('actualiserReserve', () => {
  test('lit le menu puis la fiche de chaque recette', async () => {
    const base = ouvrirBase(':memory:')
    const { outils, demandes, pauses } = fauxOutils({
      [ADRESSE_MENU]: pageMenu('2026-W50', [recette('a', 15), recette('b', 30)]),
      'https://hf.test/recipes/a?locale=fr-BE': pageFiche(['180 g Farfalle', '½ pièce(s) Piment rouge']),
      'https://hf.test/recipes/b?locale=fr-BE': pageFiche(['1 cs Huile d\'olive']),
    })

    const bilan = await actualiserReserve(base, outils, 1500)

    expect(bilan).toEqual({ semaine: '2026-W50', nouvelles: 2, fichesLues: 2, fichesEnEchec: 0, autresSites: { jow: 0, marmiton: 0 } })
    expect(demandes.filter((d) => d.includes('hf.test') || d === ADRESSE_MENU)).toHaveLength(3)
    expect(pauses).toEqual([1500])
    expect(listerRecettes(base).map((r) => [r.id, r.nbIngredients, r.portions])).toEqual([['a', 2, 2], ['b', 1, 2]])
    expect(listerRecettes(base, 'rapide').map((r) => r.id)).toEqual(['a'])
    expect(lireIngredients(base, 'a')[1]).toEqual({ brut: '½ pièce(s) Piment rouge', quantite: 0.5, unite: 'pièce', nom: 'Piment rouge' })
    expect(lireDerniereActualisation(base)).toEqual({
      derniereActualisation: new Date('2026-12-04T10:00:00').toISOString(), semaine: '2026-W50',
    })
  })

  test('une fiche en échec n\'est pas proposée et sera retentée', async () => {
    const base = ouvrirBase(':memory:')
    const pages: Record<string, string> = {
      [ADRESSE_MENU]: pageMenu('2026-W50', [recette('a'), recette('b')]),
      'https://hf.test/recipes/a?locale=fr-BE': pageFiche(['180 g Farfalle']),
      // la fiche de « b » est absente : le téléchargement échoue
    }
    const premier = await actualiserReserve(base, fauxOutils(pages).outils, 0)
    expect(premier.fichesLues).toBe(1)
    expect(premier.fichesEnEchec).toBe(1)
    expect(listerRecettes(base).map((r) => r.id)).toEqual(['a'])

    pages['https://hf.test/recipes/b?locale=fr-BE'] = pageFiche(['1 cs Huile'])
    const { outils, demandes } = fauxOutils(pages)
    const second = await actualiserReserve(base, outils, 0)
    expect(second).toEqual({ semaine: '2026-W50', nouvelles: 0, fichesLues: 1, fichesEnEchec: 0, autresSites: { jow: 0, marmiton: 0 } })
    expect(demandes.filter((d) => d.includes('hf.test') || d === ADRESSE_MENU)).toEqual([ADRESSE_MENU, 'https://hf.test/recipes/b?locale=fr-BE'])
    expect(listerRecettes(base)).toHaveLength(2)
  })

  test('les recettes des semaines précédentes restent dans la réserve', async () => {
    const base = ouvrirBase(':memory:')
    const fiches = {
      'https://hf.test/recipes/a?locale=fr-BE': pageFiche(['1 g Sel']),
      'https://hf.test/recipes/b?locale=fr-BE': pageFiche(['1 g Sel']),
    }
    await actualiserReserve(base, fauxOutils({ ...fiches, [ADRESSE_MENU]: pageMenu('2026-W50', [recette('a')]) }).outils, 0)
    await actualiserReserve(base, fauxOutils({ ...fiches, [ADRESSE_MENU]: pageMenu('2026-W51', [recette('b')]) }).outils, 0)
    expect(listerRecettes(base).map((r) => [r.id, r.derniereSemaine])).toEqual([['b', '2026-W51'], ['a', '2026-W50']])
  })

  test('un menu illisible ne touche pas à la réserve', async () => {
    const base = ouvrirBase(':memory:')
    const { outils } = fauxOutils({ [ADRESSE_MENU]: '<html>AntiBot</html>' })
    await expect(actualiserReserve(base, outils, 0)).rejects.toThrow('bloc de données introuvable')
    expect(lireDerniereActualisation(base).derniereActualisation).toBeNull()
  })
})

describe('semaines des recettes', () => {
  test('une recette garde toutes ses semaines, les plus récentes d\'abord', async () => {
    const { listerSemaines, recettesDeLaSemaine } = await import('../server/utils/base')
    const base = ouvrirBase(':memory:')
    enregistrerMenu(base, { semaine: '2026-W50', recettes: [recette('a'), recette('b')] })
    enregistrerMenu(base, { semaine: '2026-W51', recettes: [recette('b'), recette('c')] })
    enregistrerMenu(base, { semaine: null, recettes: [recette('d')] })
    expect(listerSemaines(base)).toEqual([{ semaine: '2026-W51', nombre: 2 }, { semaine: '2026-W50', nombre: 2 }])
    expect([...recettesDeLaSemaine(base, '2026-W50')].sort()).toEqual(['a', 'b'])
    expect([...recettesDeLaSemaine(base, '2026-W51')].sort()).toEqual(['b', 'c'])
  })
})

describe('ajouterAutresSites : Jow et Marmiton', () => {
  const recetteWeb = (nom: string, categorie: string, minutes = 20) => `<script type="application/ld+json">${JSON.stringify({
    '@type': 'Recipe', name: nom, recipeCategory: categorie, totalTime: `PT${minutes}M`, recipeYield: '2',
    image: 'https://img.test/x.jpg', aggregateRating: { ratingValue: 4.6, reviewCount: 120 },
    recipeIngredient: ['200 g de riz', '2 filets de poulet', '1 oignon'], recipeInstructions: [{ '@type': 'HowToStep', text: 'Cuire.' }],
  })}</script>`
  const listeMarmiton = '<a href="/recettes/recette_poulet-riz_11.aspx"></a><a href="/recettes/recette_tarte_12.aspx"></a>'
  const pages: Record<string, string> = {
    [ADRESSE_JOW]: '<loc>https://jow.fr/recipes/poulet-curry-a1</loc><loc>https://jow.fr/recipes/gateau-b2</loc><loc>https://jow.fr/recipes/rago-c3</loc>',
    'https://jow.fr/recipes/poulet-curry-a1': recetteWeb('Poulet curry', 'Protéines Animales + Féculent'),
    'https://jow.fr/recipes/gateau-b2': recetteWeb('Gâteau', 'Gâteau'),
    'https://jow.fr/recipes/rago-c3': recetteWeb('Ragoût', 'Mijoté', 120),
    'https://www.marmiton.org/recettes/recette_poulet-riz_11.aspx': recetteWeb('Poulet riz : la meilleure recette', 'Plat principal'),
    'https://www.marmiton.org/recettes/recette_tarte_12.aspx': recetteWeb('Tarte', 'Dessert'),
  }
  for (let page = 1; page <= 30; page++) pages[adresseMarmiton(page)] = listeMarmiton

  test('ajoute les plats qui conviennent à la semaine et retient ceux écartés', async () => {
    const base = ouvrirBase(':memory:')
    const { outils, demandes } = fauxOutils(pages)
    const ajoutees = await ajouterAutresSites(base, '2026-W50', outils, 0)
    expect(ajoutees).toEqual({ jow: 1, marmiton: 1 })
    expect([...recettesDeLaSemaine(base, '2026-W50')].sort()).toEqual(['jow:poulet-curry-a1', 'marmiton:11'])
    const marmiton = listerRecettes(base).find((r) => r.id === 'marmiton:11')!
    expect(marmiton).toMatchObject({ nom: 'Poulet riz', source: 'marmiton', note: 4.6, avis: 120, nbIngredients: 3, portions: 2 })

    // La semaine suivante : les pages écartées ou déjà connues ne sont pas relues.
    demandes.length = 0
    expect(await ajouterAutresSites(base, '2026-W51', outils, 0)).toEqual({ jow: 0, marmiton: 0 })
    expect(demandes.filter((d) => d.includes('/recipes/') || d.includes('recette_'))).toEqual([])
  })

  test('un site qui ne répond pas ne bloque rien', async () => {
    const base = ouvrirBase(':memory:')
    expect(await ajouterAutresSites(base, '2026-W50', fauxOutils({}).outils, 0)).toEqual({ jow: 0, marmiton: 0 })
  })
})
