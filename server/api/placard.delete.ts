// Sort un ingrédient du placard : il redevient un achat à prévoir.
import { sortirDuPlacard } from '../utils/base'
import { laBase } from '../utils/service'

export default defineEventHandler((event) => {
  const ingredient = String(getQuery(event).ingredient ?? '')
  if (!ingredient) throw createError({ statusCode: 400, message: 'Il faut un ingrédient.' })
  sortirDuPlacard(laBase(), ingredient)
  return { ok: true }
})
