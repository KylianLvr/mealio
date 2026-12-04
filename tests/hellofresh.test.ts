import { describe, expect, test } from 'bun:test'
import {
  decouperIngredient, extraireFiche, extraireMenu, minutesDepuisDuree, typeDeRecette,
} from '../server/utils/hellofresh'

describe('minutesDepuisDuree', () => {
  test('lit les minutes et les heures', () => {
    expect(minutesDepuisDuree('PT25M')).toBe(25)
    expect(minutesDepuisDuree('PT1H10M')).toBe(70)
    expect(minutesDepuisDuree('PT2H')).toBe(120)
  })
  test('rend null quand la durée manque ou est illisible', () => {
    expect(minutesDepuisDuree(null)).toBeNull()
    expect(minutesDepuisDuree('')).toBeNull()
    expect(minutesDepuisDuree('bientôt')).toBeNull()
  })
})

describe('typeDeRecette', () => {
  test('classe selon le temps total', () => {
    expect(typeDeRecette(10)).toBe('rapide')
    expect(typeDeRecette(20)).toBe('rapide')
    expect(typeDeRecette(25)).toBe('classique')
    expect(typeDeRecette(35)).toBe('classique')
    expect(typeDeRecette(40)).toBe('longue')
  })
  test('sans temps connu, la recette est classique', () => {
    expect(typeDeRecette(null)).toBe('classique')
  })
})

describe('decouperIngredient', () => {
  test('quantité, unité et nom', () => {
    expect(decouperIngredient('180 g Farfalle')).toEqual({
      brut: '180 g Farfalle', quantite: 180, unite: 'g', nom: 'Farfalle',
    })
  })
  test('fraction seule', () => {
    const i = decouperIngredient('½ pièce(s) Piment rouge')
    expect(i.quantite).toBe(0.5)
    expect(i.unite).toBe('pièce')
    expect(i.nom).toBe('Piment rouge')
  })
  test('entier suivi d\'une fraction', () => {
    expect(decouperIngredient('1½ cs Huile d\'olive').quantite).toBe(1.5)
    expect(decouperIngredient('1 ½ cs Huile d\'olive').quantite).toBe(1.5)
  })
  test('nombre à virgule', () => {
    expect(decouperIngredient('0,5 sachet(s) Levure').quantite).toBe(0.5)
  })
  test('« à votre convenance » n\'a pas de quantité', () => {
    expect(decouperIngredient('à votre convenance Poivre et sel')).toEqual({
      brut: 'à votre convenance Poivre et sel', quantite: null, unite: null, nom: 'Poivre et sel',
    })
  })
  test('une ligne sans quantité est gardée telle quelle', () => {
    const i = decouperIngredient('Sel')
    expect(i.quantite).toBeNull()
    expect(i.nom).toBe('Sel')
  })
  test('quantité sans unité : le nom commence par une majuscule', () => {
    expect(decouperIngredient('1 Concentré de tomate')).toEqual({
      brut: '1 Concentré de tomate', quantite: 1, unite: null, nom: 'Concentré de tomate',
    })
    expect(decouperIngredient('½ Concentré de tomate').quantite).toBe(0.5)
  })
  test('unité sans quantité', () => {
    expect(decouperIngredient('pièce(s) Concombre')).toEqual({
      brut: 'pièce(s) Concombre', quantite: null, unite: 'pièce', nom: 'Concombre',
    })
  })
  test('traduit les unités restées en anglais', () => {
    expect(decouperIngredient('1 head Laitue').unite).toBe('pièce')
    expect(decouperIngredient('⅔ roll(s) Pâte feuilletée').unite).toBe('rouleau')
  })
})

function pageMenu(charge: unknown): string {
  const donnees = { props: { pageProps: { ssrPayload: charge } } }
  return `<html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(donnees)}</script></body></html>`
}

const PLAT = {
  recipe: {
    id: 'abc123',
    name: 'Farfalle crémeuses',
    headline: 'au poulet haché',
    websiteUrl: 'https://www.hellofresh.be/recipes/farfalle-abc123',
    imageLink: 'https://exemple.test/farfalle.jpg',
    totalTime: 'PT25M',
    prepTime: 'PT10M',
    difficulty: 1,
    tags: [{ name: 'Rapido' }, { name: 'dinner-bowls' }, { name: 'Végétarien' }, { name: 'Rapido' }],
  },
}

describe('extraireMenu', () => {
  test('lit les recettes et la semaine', () => {
    const menu = extraireMenu(pageMenu({ activeWeek: '2026-W50', courses: [PLAT] }))
    expect(menu.semaine).toBe('2026-W50')
    expect(menu.recettes).toEqual([{
      id: 'abc123',
      nom: 'Farfalle crémeuses',
      sousTitre: 'au poulet haché',
      url: 'https://www.hellofresh.be/recipes/farfalle-abc123',
      image: 'https://exemple.test/farfalle.jpg',
      minutes: 25,
      difficulte: 1,
      type: 'classique',
      etiquettes: ['Rapido', 'Végétarien'],
    }])
  })
  test('ignore les doublons et les plats incomplets', () => {
    const incomplet = { recipe: { id: 'x', name: 'Sans adresse' } }
    const menu = extraireMenu(pageMenu({ activeWeek: '2026-W50', courses: [PLAT, PLAT, incomplet, {}] }))
    expect(menu.recettes).toHaveLength(1)
  })
  test('refuse une page qui n\'est pas un menu', () => {
    expect(() => extraireMenu('<html>AntiBot</html>')).toThrow('bloc de données introuvable')
    expect(() => extraireMenu(pageMenu({ activeWeek: '2026-W50' }))).toThrow('liste des plats introuvable')
  })
})

function pageRecette(jsonLd: unknown): string {
  return `<html><head><script type="application/ld+json">${JSON.stringify(jsonLd)}</script></head></html>`
}

describe('extraireFiche', () => {
  test('lit les portions et les ingrédients', () => {
    const fiche = extraireFiche(pageRecette({
      '@type': 'Recipe', 'recipeYield': 2, 'recipeIngredient': ['180 g Farfalle', '1 pièce(s) Oignon'],
    }))
    expect(fiche?.portions).toBe(2)
    expect(fiche?.ingredients.map((i) => i.nom)).toEqual(['Farfalle', 'Oignon'])
  })
  test('trouve la recette rangée dans un @graph', () => {
    const fiche = extraireFiche(pageRecette({
      '@graph': [{ '@type': 'WebPage' }, { '@type': 'Recipe', 'recipeYield': '4 personnes', 'recipeIngredient': ['1 cs Huile'] }],
    }))
    expect(fiche?.portions).toBe(4)
  })
  test('passe par-dessus un bloc illisible', () => {
    const html = '<script type="application/ld+json">{pas du json</script>'
      + pageRecette({ '@type': 'Recipe', 'recipeIngredient': ['1 cs Huile'] })
    expect(extraireFiche(html)?.ingredients).toHaveLength(1)
  })
  test('rend null sans recette ou sans ingrédients', () => {
    expect(extraireFiche('<html></html>')).toBeNull()
    expect(extraireFiche(pageRecette({ '@type': 'Recipe', 'recipeIngredient': [] }))).toBeNull()
    expect(extraireFiche(pageRecette({ '@type': 'WebPage' }))).toBeNull()
  })
})
