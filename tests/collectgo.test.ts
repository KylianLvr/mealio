import { describe, expect, test } from 'bun:test'
import {
  enregistrerFiche, enregistrerMenu, enregistrerProduitReel, enregistrerRevision, lireIntrouvables, listerIngredientsDistincts,
  mettreAuPlacard, noterIntrouvables, ouvrirBase,
} from '../server/utils/base'
import { lireRecap, prixDeBaseReel, repartirIngredients, repereLigne } from '../server/utils/collectgo'

describe('récapitulatif de l\'agent', () => {
  test('le repère ne dépend pas de l\'ordre des ingrédients', () => {
    expect(repereLigne(['Riz', 'Ail'])).toBe(repereLigne(['Ail', 'Riz']))
    expect(repereLigne(['Riz'])).toMatch(/^[a-z0-9]{4}$/)
    expect(repereLigne(['Riz'])).not.toBe(repereLigne(['Ail']))
  })
  test('lit les lignes MEALIO au milieu du texte de l\'agent', () => {
    const recap = lireRecap([
      'J\'ai rempli le panier. Total : 30,70 €.',
      'RÉCAPITULATIF MEALIO',
      'MEALIO;ab12;Boni steak de bœuf;300 g;1;6,49',
      '- MEALIO | cd34 | Everyday riz long grain | 1 kg | 2 | 1.29 €',
      'MEALIO;ef56;INTROUVABLE',
      'MEALIO;ab12;Boni steak de bœuf;300 g;1;6,49',
      'MEALIO;ab12;INTROUVABLE',
      'MEALIO;zz99;<script>;1 kg;1;3',
      'MEALIO;gh78;Sans prix;1 kg;1;gratuit',
      'MEALIO;TOTAL;30,70',
    ].join('\n'))
    expect(recap.total).toBe(30.7)
    expect(recap.lignes).toEqual([
      { repere: 'ab12', produit: { nom: 'Boni steak de bœuf', contenu: '300 g', nombre: 1, prix: 6.49 } },
      { repere: 'cd34', produit: { nom: 'Everyday riz long grain', contenu: '1 kg', nombre: 2, prix: 1.29 } },
      { repere: 'ef56', produit: null },
    ])
  })
  test('lit aussi un récapitulatif collé sur une seule ligne', () => {
    const recap = lireRecap('RÉCAPITULATIF MEALIO MEALIO;qa82;EVERYDAY Ail 250g;250 g;1;1,35 MEALIO;dbch;Oignons (vrac);1 pièce;1;0,19 MEALIO;TOTAL;11,84\n\nLes conchiglie, 2,49 €.')
    expect(recap.total).toBe(11.84)
    expect(recap.lignes.map((l) => [l.repere, l.produit?.nom, l.produit?.prix])).toEqual([['qa82', 'EVERYDAY Ail 250g', 1.35], ['dbch', 'Oignons (vrac)', 0.19]])
  })
  test('prix au kilo, au litre ou à la pièce d\'après le contenu', () => {
    expect(prixDeBaseReel('300 g', 6.49)).toEqual({ prixDeBase: 21.63, uniteDeBase: 'kg' })
    expect(prixDeBaseReel('6 pièces', 2.4)).toEqual({ prixDeBase: 0.4, uniteDeBase: 'pièce' })
    expect(prixDeBaseReel('1 pièce', 0.89)).toEqual({ prixDeBase: 0.89, uniteDeBase: 'pièce' })
    expect(prixDeBaseReel('le paquet', 2)).toEqual({ prixDeBase: null, uniteDeBase: null })
  })
})

describe('prix réels dans la base', () => {
  const preparer = () => {
    const base = ouvrirBase(':memory:')
    enregistrerMenu(base, { semaine: '2026-W50', recettes: [{ id: 'r', nom: 'R', sousTitre: null, url: 'u', image: null, minutes: 20, difficulte: 1, type: 'rapide', etiquettes: [] }] })
    enregistrerFiche(base, 'r', { portions: 2, ingredients: [{ brut: 'Steak', nom: 'Steak', quantite: 200, unite: 'g' }], details: null }, new Date())
    return base
  }
  test('le produit réel est relié à l\'ingrédient, avec son vrai prix', () => {
    const base = preparer()
    expect(enregistrerProduitReel(base, ['Steak', 'Inconnu'], { nom: 'Boni steak de bœuf', contenu: '300 g', prix: 6.49, prixDeBase: 21.63, uniteDeBase: 'kg' }, new Date())).toBe(1)
    expect(listerIngredientsDistincts(base).find((i) => i.nom === 'Steak')!.lien)
      .toMatchObject({ nom: 'Boni steak de bœuf', prix: 6.49, prixDeBase: 21.63, rayon: 'collect-and-go' })
  })
  test('un ingrédient d\'une recette revisitée peut aussi être relié ou mis au placard', () => {
    const base = preparer()
    enregistrerRevision(base, 'r', { ingredients: [{ brut: '1 cc Curry en poudre', nom: 'Curry en poudre', quantite: 1, unite: 'cc' }], etapes: [], changements: [] }, new Date())
    expect(mettreAuPlacard(base, 'Curry en poudre', new Date())).toBe(true)
    expect(listerIngredientsDistincts(base).find((i) => i.nom === 'Curry en poudre')!.auPlacard).toBe(true)
  })
  test('les introuvables s\'accumulent sans doublon', () => {
    const base = preparer()
    noterIntrouvables(base, ['Sumac'])
    noterIntrouvables(base, ['Sumac', 'Labné'])
    expect(lireIntrouvables(base)).toEqual(['Labné', 'Sumac'])
  })
})

describe('plusieurs produits pour une même ligne de la liste', () => {
  const texte = 'MEALIO;prnh;LIMA Avoine Cuisine Bio 200ml;200 ml;1;1,19 MEALIO;prnh;EVERYDAY crème 30%mg brique 20cl;20 cl;1;0,79 '
    + 'MEALIO;prnh;BORGO CASALE crème de balsamique 250ml;250 ml;1;2,99 MEALIO;prnh;LIMA Avoine Cuisine Bio 200ml;200 ml;1;1,19 MEALIO;TOTAL;4,97'
  test('les produits différents sont tous gardés, le même répété ne l\'est pas', () => {
    expect(lireRecap(texte).lignes.map((l) => l.produit?.nom)).toEqual([
      'LIMA Avoine Cuisine Bio 200ml', 'EVERYDAY crème 30%mg brique 20cl', 'BORGO CASALE crème de balsamique 250ml',
    ])
  })
  test('chaque ingrédient va au produit qui lui ressemble', () => {
    const produits = lireRecap(texte).lignes.map((l) => l.produit!.nom)
    expect(repartirIngredients(['Oatly crème d\'avoine BIO', 'Crème liquide', 'Crème balsamique'], produits))
      .toEqual([['Oatly crème d\'avoine BIO'], ['Crème liquide'], ['Crème balsamique']])
  })
  test('un seul produit, ou aucun mot commun : tout va au premier', () => {
    expect(repartirIngredients(['Cresson', 'Mesclun'], ['BONI roquette sachet 100g'])).toEqual([['Cresson', 'Mesclun']])
    expect(repartirIngredients(['Cresson'], ['Roquette', 'Mâche'])).toEqual([['Cresson'], []])
  })
})

describe('nom de produit contenant une barre', () => {
  test('avec des points-virgules, la barre reste dans le nom', () => {
    expect(lireRecap('MEALIO;4w85;BONI Grenaille | rouge 1kg;1 kg;1;2,45').lignes[0])
      .toEqual({ repere: '4w85', produit: { nom: 'BONI Grenaille | rouge 1kg', contenu: '1 kg', nombre: 1, prix: 2.45 } })
  })
})
