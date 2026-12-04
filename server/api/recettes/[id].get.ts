// Le détail chiffré d'une recette : chaque ingrédient, son produit et son coût.
import { chiffrerUneRecette, lirePersonnes } from '../../utils/chiffrage'
import { laBase } from '../../utils/service'

export default defineEventHandler((event) => {
  const recette = chiffrerUneRecette(laBase(), getRouterParam(event, 'id') ?? '', lirePersonnes(getQuery(event).personnes))
  if (!recette) throw createError({ statusCode: 404, message: 'Recette inconnue.' })
  return recette
})
