// « Je m'en passe » : l'ingrédient ne sera ni acheté ni compté.
import { sePasserDe } from '../utils/base'
import { laBase } from '../utils/service'

export default defineEventHandler(async (event) => {
  const corps = await readBody<{ ingredient?: string } | null>(event)
  if (!corps?.ingredient) throw createError({ statusCode: 400, message: 'Il faut un ingrédient.' })
  if (!sePasserDe(laBase(), corps.ingredient, new Date())) throw createError({ statusCode: 404, message: 'Ingrédient inconnu.' })
  return { ok: true }
})
