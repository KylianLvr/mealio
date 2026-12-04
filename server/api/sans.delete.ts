// Revenir sur un « je m'en passe ».
import { nePlusSePasserDe } from '../utils/base'
import { laBase } from '../utils/service'

export default defineEventHandler((event) => {
  const ingredient = String(getQuery(event).ingredient ?? '')
  if (!ingredient) throw createError({ statusCode: 400, message: 'Il faut un ingrédient.' })
  nePlusSePasserDe(laBase(), ingredient)
  return { ok: true }
})
