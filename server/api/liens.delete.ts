// Défait le lien d'un ingrédient, pour en choisir un autre.
import { retirerLien } from '../utils/base'
import { laBase } from '../utils/service'

export default defineEventHandler((event) => {
  const ingredient = String(getQuery(event).ingredient ?? '')
  if (!ingredient) throw createError({ statusCode: 400, message: 'Il faut un ingrédient.' })
  retirerLien(laBase(), ingredient)
  return { ok: true }
})
