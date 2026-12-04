// « Je n'en ai pas » : un condiment compté « sans doute chez toi » passe dans la liste
// à acheter (acheter: true), ou y retourne (acheter: false).
import { marquerAAcheter } from '../utils/base'
import { laBase } from '../utils/service'

export default defineEventHandler(async (event) => {
  const { cle, acheter } = await readBody<{ cle?: string, acheter?: boolean }>(event)
  if (!cle || !/^[\w-]+\|.+$/.test(cle)) throw createError({ statusCode: 400, message: 'Produit inconnu.' })
  marquerAAcheter(laBase(), cle, acheter !== false)
  return { ok: true }
})
