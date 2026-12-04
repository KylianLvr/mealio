// Corrige le prix (ton vrai prix en magasin) et/ou le poids d'une pièce d'un produit.
// Envoyer null efface la correction ; ne pas envoyer un champ le laisse tel quel.
// Si la correction vient de la liste de courses, les ingrédients concernés sont
// aussi reliés à ce produit : sinon, le site pourrait en choisir un autre,
// devenu moins cher, et ta correction disparaîtrait de la liste.
import { corrigerProduit, validerLien } from '../../utils/base'
import { laBase } from '../../utils/service'

const lireNombre = (valeur: unknown, max: number): number | null | undefined => {
  if (valeur === undefined) return undefined
  if (valeur === null || valeur === '') return null
  const nombre = Number(String(valeur).replace(',', '.'))
  if (!Number.isFinite(nombre) || nombre <= 0 || nombre > max) {
    throw createError({ statusCode: 400, message: 'Valeur invalide.' })
  }
  return Math.round(nombre * 100) / 100
}

export default defineEventHandler(async (event) => {
  const corps = await readBody<{
    magasin?: string, id?: string, prix?: unknown, poidsPieceG?: unknown, ingredients?: unknown
  } | null>(event)
  if (!corps?.magasin || !corps.id) throw createError({ statusCode: 400, message: 'Il faut un produit.' })
  const base = laBase()
  const maintenant = new Date()
  const ok = corrigerProduit(base, corps.magasin, corps.id, {
    prix: lireNombre(corps.prix, 500),
    poidsPieceG: lireNombre(corps.poidsPieceG, 5000),
  }, maintenant)
  if (!ok) throw createError({ statusCode: 404, message: 'Produit inconnu.' })
  if (Array.isArray(corps.ingredients)) {
    for (const ingredient of corps.ingredients) {
      if (typeof ingredient === 'string') validerLien(base, ingredient, corps.magasin, corps.id, maintenant)
    }
  }
  return { ok: true }
})
