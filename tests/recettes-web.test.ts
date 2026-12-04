import { describe, expect, test } from 'bun:test'
import { decouperIngredientLibre, liensJow, liensMarmiton, lireRecetteWeb, recetteConvient } from '../server/utils/recettes-web'

const d = (ligne: string) => {
  const i = decouperIngredientLibre(ligne)
  return [i.quantite, i.unite, i.nom]
}

describe('lignes d\'ingrédients écrites librement', () => {
  test('Marmiton : « 1.5 kg de courgettes », « 250 g de lardons », « 1 oeuf »', () => {
    expect(d('1.5 kg de courgettes')).toEqual([1.5, 'kg', 'Courgettes'])
    expect(d('250 g de lardons')).toEqual([250, 'g', 'Lardons'])
    expect(d('1 oeuf')).toEqual([1, null, 'Oeuf'])
    expect(d('2 cuillères à soupe d\'huile d\'olive')).toEqual([2, 'cs', 'Huile d\'olive'])
    expect(d('1 pincée de sel')).toEqual([1, 'pincée', 'Sel'])
  })
  test('Jow : « 1/2 gou. Ail », « 8 càs Parmesan (râpé) », « 1   Aubergine »', () => {
    expect(d('1/2 gou. Ail')).toEqual([0.5, 'pièce', 'Ail'])
    expect(d('8 càs Parmesan (râpé)')).toEqual([8, 'cs', 'Parmesan'])
    expect(d('1   Aubergine')).toEqual([1, null, 'Aubergine'])
    expect(d('250 g Sauce tomate (basilic)')).toEqual([250, 'g', 'Sauce tomate'])
  })
  test('fractions et conversions', () => {
    expect(d('1 1/2 cs de miel')).toEqual([1.5, 'cs', 'Miel'])
    expect(d('½ citron')).toEqual([0.5, null, 'Citron'])
    expect(d('2 dl de lait')).toEqual([200, 'ml', 'Lait'])
    expect(d('1 verre de vin blanc')).toEqual([200, 'ml', 'Vin blanc'])
  })
  test('sans quantité', () => {
    expect(d('Sel, poivre')).toEqual([null, null, 'Sel, poivre'])
  })
})

function page(recette: object, enveloppe: 'graph' | 'direct' = 'direct'): string {
  const donnees = enveloppe === 'graph' ? { '@context': 'https://schema.org', '@graph': [{ '@type': 'WebPage' }, recette] } : recette
  return `<script type="application/ld+json">${JSON.stringify(donnees)}</script>`
}

const JOW = {
  '@type': 'Recipe', 'name': 'Aubergines à la parmigiana', 'description': 'Un classique italien.',
  'image': ['https://static.jow.fr/1024x1024/recipes/x.jpg'], 'totalTime': 'PT30M', 'recipeYield': ['2', 'portions'],
  'recipeCategory': 'Gratin', 'recipeCuisine': 'Italienne',
  'aggregateRating': { ratingValue: '4.5', ratingCount: '694' },
  'nutrition': { calories: '559 kcal', proteinContent: '34 g' },
  'recipeIngredient': ['1   Aubergine', '1/2 gou. Ail', '250 g Sauce tomate (basilic)', '2   Mozzarella (boule)'],
  'recipeInstructions': [{ '@type': 'HowToStep', 'text': 'Préchauffez le four.\n*Consultez nos tips pour cette étape' }, { '@type': 'HowToStep', 'text': 'Enfournez.' }],
}

describe('lireRecetteWeb', () => {
  test('lit une recette Jow', () => {
    const r = lireRecetteWeb(page(JOW), 'jow', 'https://jow.fr/recipes/aubergines-a-la-parmigiana-81gm')!
    expect(r).toMatchObject({
      id: 'jow:aubergines-a-la-parmigiana-81gm', nom: 'Aubergines à la parmigiana', sousTitre: 'Un classique italien.',
      image: 'https://static.jow.fr/1024x1024/recipes/x.jpg', minutes: 30, type: 'classique', portions: 2,
      note: 4.5, avis: 694, etiquettes: ['Italienne'],
    })
    expect(r.ingredients.map((i) => i.nom)).toEqual(['Aubergine', 'Ail', 'Sauce tomate', 'Mozzarella'])
    expect(r.details.etapes).toEqual([
      { numero: 1, consignes: ['Préchauffez le four.'], photos: [] },
      { numero: 2, consignes: ['Enfournez.'], photos: [] },
    ])
    expect(r.details.nutrition).toEqual([{ nom: 'Calories', valeur: 559, unite: 'kcal' }, { nom: 'Protéines', valeur: 34, unite: 'g' }])
  })
  test('lit une recette Marmiton rangée dans un @graph', () => {
    const r = lireRecetteWeb(page({
      '@type': 'Recipe', 'name': 'Courgettes à la carbonara', 'recipeCategory': 'Plat principal', 'totalTime': 'PT20M',
      'recipeYield': '6 personnes', 'image': ['https://assets.afcdn.com/recipe/x.jpg'],
      'aggregateRating': { ratingValue: 4.8, reviewCount: 46 }, 'keywords': 'courgette, lardons, Très facile, Bon marché, rapide',
      'recipeIngredient': ['1.5 kg de courgettes', '250 g de lardons', '150 g de crème fraîche', '1 oeuf'],
      'recipeInstructions': [{ '@type': 'HowToStep', 'text': 'Lavez.' }],
    }, 'graph'), 'marmiton', 'https://www.marmiton.org/recettes/recette_courgettes-a-la-carbonara_20714.aspx')!
    expect(r).toMatchObject({ id: 'marmiton:20714', portions: 6, note: 4.8, avis: 46, type: 'rapide' })
    expect(r.etiquettes).toEqual(['Très facile', 'Bon marché', 'Rapide'])
  })
  test('rend null sans recette', () => {
    expect(lireRecetteWeb('<html></html>', 'jow', 'u')).toBeNull()
  })
})

describe('recetteConvient : plat du quotidien, simple, bien noté', () => {
  const base = lireRecetteWeb(page(JOW), 'jow', 'https://jow.fr/recipes/a')!
  test('une bonne recette Jow convient', () => expect(recetteConvient(base)).toBe(true))
  test('refusée : trop longue, trop d\'ingrédients, mal notée, sans photo, dessert', () => {
    expect(recetteConvient({ ...base, minutes: 60 })).toBe(false)
    expect(recetteConvient({ ...base, ingredients: Array(13).fill(base.ingredients[0]!) })).toBe(false)
    expect(recetteConvient({ ...base, note: 3.5 })).toBe(false)
    expect(recetteConvient({ ...base, avis: 3 })).toBe(false)
    expect(recetteConvient({ ...base, image: null })).toBe(false)
    expect(recetteConvient({ ...base, categorie: 'Dessert' })).toBe(false)
    expect(recetteConvient({ ...base, nom: 'Langouste barbecue' })).toBe(false)
    expect(recetteConvient({ ...base, nom: 'Tarte au chocolat' })).toBe(false)
    expect(recetteConvient({ ...base, nom: 'Risotto comté & saucisse - Cookeo' })).toBe(false)
    expect(recetteConvient({ ...base, nom: 'Marinade pour brochettes de poulet' })).toBe(false)
    expect(recetteConvient({ ...base, nom: 'Dip au fromage frais & saumon fumé' })).toBe(false)
  })
  test('Marmiton : seulement les plats principaux', () => {
    expect(recetteConvient({ ...base, source: 'marmiton', categorie: 'Plat principal' })).toBe(true)
    expect(recetteConvient({ ...base, source: 'marmiton', categorie: 'Entrée' })).toBe(false)
  })
})

describe('listes de recettes', () => {
  test('plan du site Jow et page de catégorie Marmiton', () => {
    expect(liensJow('<loc>https://jow.fr/recipes/a-1</loc><loc>https://jow.fr/blog/x</loc><loc>https://jow.fr/recipes/a-1</loc>'))
      .toEqual(['https://jow.fr/recipes/a-1'])
    expect(liensMarmiton('<a href="/recettes/recette_gratin_123.aspx">x</a><a href="/recettes/recette_gratin_123.aspx">'))
      .toEqual(['https://www.marmiton.org/recettes/recette_gratin_123.aspx'])
  })
})

describe('cas lus sur les vrais sites', () => {
  test('abréviations Jow et précisions Marmiton', () => {
    expect(d('1  Pinc. Muscade')).toEqual([1, 'pincée', 'Muscade'])
    expect(d('0.1  Bou. Basilic')).toEqual([0.1, 'bouquet', 'Basilic'])
    expect(d('1  Tran. Pain de campagne')).toEqual([1, 'tranche', 'Pain de campagne'])
    expect(d('1  Quartiers Citron jaune')).toEqual([0.25, null, 'Citron jaune'])
    expect(d('1 Lieu noir d\'environ 400 g')).toEqual([1, null, 'Lieu noir'])
    expect(d('1 Filet de saumon frais coupé en dés')).toEqual([1, null, 'Filet de saumon frais'])
    expect(d('10 cl Crème fraîche épaisse ou liquide')).toEqual([10, 'cl', 'Crème fraîche épaisse'])
  })
  test('nom Marmiton sans « : la meilleure recette » et photo Jow en paysage', () => {
    const r = lireRecetteWeb(page({ ...JOW, name: 'Saumon Gravlax : recette facile : la meilleure recette',
      image: ['https://static.jow.fr/1024x1024/a.jpg', 'https://static.jow.fr/1024x768/a.jpg.webp', 'https://static.jow.fr/1024x768/a.jpg'] }), 'jow', 'u')!
    expect(r.nom).toBe('Saumon Gravlax')
    expect(r.image).toBe('https://static.jow.fr/1024x768/a.jpg')
  })
})

describe('précisions qui changent le produit', () => {
  test('morceau, poudre, bouteille, gramme oublié', () => {
    expect(d('2 Poulet (pilon)')).toEqual([2, null, 'Pilon de poulet'])
    expect(d('1 pinc. Ail (semoule)')).toEqual([1, 'pincée', 'Ail en poudre'])
    expect(d('100 g Brocoli (frais)')).toEqual([100, 'g', 'Brocoli'])
    expect(d('1 bouteille de cidre brut')).toEqual([750, 'ml', 'Cidre brut'])
    expect(d('70 concentré de tomates')).toEqual([70, 'g', 'Concentré de tomates'])
    expect(d('12 olives')).toEqual([12, null, 'Olives'])
  })
})
