// Tous les ingrédients des recettes, avec leur produit s'ils sont reliés,
// sinon les trois produits les plus ressemblants.
import { listerIngredientsDistincts, listerProduitsAvecPrix } from '../utils/base'
import { indexer, proposer } from '../utils/rapprochement'
import { laBase } from '../utils/service'

export default defineEventHandler(() => {
  const base = laBase()
  const index = indexer(listerProduitsAvecPrix(base))
  const ingredients = listerIngredientsDistincts(base).map((ingredient) => ({
    ...ingredient,
    propositions: ingredient.lien ? [] : proposer(ingredient.nom, index, 3).map((p) => p.produit),
  }))
  return {
    total: ingredients.length,
    relies: ingredients.filter((i) => i.lien).length,
    ingredients,
  }
})
