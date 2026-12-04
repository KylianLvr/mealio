// Range un ingrédient au placard : tu l'as toujours à la maison, il ne comptera pas dans le budget.
import { mettreAuPlacard } from '../utils/base'
import { laBase } from '../utils/service'

export default defineEventHandler(async (event) => {
  const corps = await readBody<{ ingredient?: string } | null>(event)
  if (!corps?.ingredient) throw createError({ statusCode: 400, message: 'Il faut un ingrédient.' })
  if (!mettreAuPlacard(laBase(), corps.ingredient, new Date())) {
    throw createError({ statusCode: 404, message: 'Ingrédient inconnu.' })
  }
  return { ok: true }
})
