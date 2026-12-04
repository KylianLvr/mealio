// La fiche complète d'une recette : photo, chiffres clés, ingrédients avec photo,
// quantité adaptée et prix, étapes avec photos, nutrition, allergènes, ustensiles.
import { lireDetails } from '../../utils/base'
import { chiffrerUneRecette, lirePersonnes } from '../../utils/chiffrage'
import { laBase } from '../../utils/service'

export default defineEventHandler((event) => {
  const base = laBase()
  const id = getRouterParam(event, 'id', { decode: true }) ?? ''
  const personnes = lirePersonnes(getQuery(event).personnes)
  const recette = base.prepare(
    'select id, nom, sous_titre, image, minutes, portions, etiquettes, source, note, avis from recettes where id = ?',
  ).get(id) as any
  const chiffree = chiffrerUneRecette(base, id, personnes)
  if (!recette || !chiffree) throw createError({ statusCode: 404, message: 'Recette inconnue.' })
  return {
    id: recette.id,
    nom: recette.nom,
    sousTitre: recette.sous_titre,
    image: recette.image,
    minutes: recette.minutes,
    etiquettes: JSON.parse(recette.etiquettes),
    source: recette.source,
    note: recette.note,
    avis: recette.avis,
    personnes,
    ...chiffree,
    details: lireDetails(base, id),
  }
})
