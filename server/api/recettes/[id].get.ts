// La fiche complète d'une recette : photo, chiffres clés, ingrédients avec photo,
// quantité adaptée et prix, étapes avec photos, nutrition, allergènes, ustensiles.
import { lireDetails, lireRevisions } from '../../utils/base'
import { chiffrerUneRecette, lirePersonnes } from '../../utils/chiffrage'
import { laBase } from '../../utils/service'

export default defineEventHandler((event) => {
  const base = laBase()
  const id = getRouterParam(event, 'id', { decode: true }) ?? ''
  const personnes = lirePersonnes(getQuery(event).personnes)
  const recette = base.prepare(
    'select id, nom, sous_titre, image, minutes, portions, etiquettes, source, note, avis from recettes where id = ?',
  ).get(id) as any
  // « ?originale=1 » montre la recette telle que le site l'a publiée, sans la revisite.
  const originale = getQuery(event).originale === '1'
  const revision = lireRevisions(base).get(id) ?? null
  const chiffree = chiffrerUneRecette(base, id, personnes, originale)
  const details = lireDetails(base, id)
  if (details && revision && !originale && revision.etapes.length === details.etapes?.length) {
    details.etapes = details.etapes.map((e, i) => ({ ...e, consignes: revision.etapes[i]!.split('\n').map((l) => l.trim()).filter(Boolean) }))
  }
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
    details,
    revisitee: !!revision && !originale,
    aUneRevision: !!revision,
    changements: revision?.changements ?? [],
  }
})
