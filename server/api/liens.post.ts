// Valide le produit choisi pour un ingrédient. Le site retient ce choix.
import { validerLien } from '../utils/base'
import { laBase } from '../utils/service'

export default defineEventHandler(async (event) => {
  const corps = await readBody<{ ingredient?: string, magasin?: string, produitId?: string } | null>(event)
  if (!corps?.ingredient || !corps.magasin || !corps.produitId) {
    throw createError({ statusCode: 400, message: 'Il faut un ingrédient, un magasin et un produit.' })
  }
  if (!validerLien(laBase(), corps.ingredient, corps.magasin, corps.produitId, new Date())) {
    throw createError({ statusCode: 404, message: 'Ingrédient ou produit inconnu.' })
  }
  return { ok: true }
})
