// « Mettre un prix » pour un ingrédient introuvable : crée un produit à ce prix et le relie.
import { creerProduitPerso } from '../../utils/base'
import { laBase } from '../../utils/service'

export default defineEventHandler(async (event) => {
  const corps = await readBody<{ ingredient?: string, prix?: unknown } | null>(event)
  const prix = Number(String(corps?.prix ?? '').replace(',', '.'))
  if (!corps?.ingredient || !Number.isFinite(prix) || prix <= 0 || prix > 500) {
    throw createError({ statusCode: 400, message: 'Il faut un ingrédient et un prix valable.' })
  }
  if (!creerProduitPerso(laBase(), corps.ingredient, Math.round(prix * 100) / 100, new Date())) {
    throw createError({ statusCode: 404, message: 'Ingrédient inconnu.' })
  }
  return { ok: true }
})
