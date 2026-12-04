// « J'ai fait mes courses » : les restes des produits qui se gardent vont au garde-manger.
import { marquerCoursesFaites } from '../../utils/semaine'
import { laBase } from '../../utils/service'

export default defineEventHandler(() => {
  const gardes = marquerCoursesFaites(laBase(), new Date())
  if (gardes === null) throw createError({ statusCode: 409, message: 'Valide d\'abord ta sélection (ou c\'est déjà fait).' })
  return { gardes }
})
