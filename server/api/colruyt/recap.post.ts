// Lit le récapitulatif que l'agent a écrit après avoir rempli le panier Collect&Go :
// retient le vrai prix de chaque produit, ce qui était introuvable, et le total réel.
import { ecartColruyt, enregistrerPanierReel, enregistrerProduitReel, noterIntrouvables } from '../../utils/base'
import { lireRecap, prixDeBaseReel, repereLigne } from '../../utils/collectgo'
import { finDuJournalAside } from '../../utils/mac'
import { lireSemaine, vueSemaine } from '../../utils/semaine'
import { laBase } from '../../utils/service'

export default defineEventHandler(async (event) => {
  const corps = await readBody<{ texte?: unknown, aside?: boolean } | null>(event)
  // « aside » : on lit la réponse dans le journal de l'agent, sans rien avoir à coller.
  // Seules les lignes « MEALIO;… » sont retenues ; le reste du texte n'est gardé nulle part.
  const texte = corps?.aside ? finDuJournalAside() : typeof corps?.texte === 'string' ? corps.texte.slice(0, 200_000) : ''
  const recap = lireRecap(texte)
  if (!recap.lignes.length && recap.total === null) {
    throw createError({ statusCode: 400, message: corps?.aside
      ? 'Pas de récapitulatif dans la réponse d\'Aside : attends qu\'il ait fini, ou colle sa réponse ici.'
      : 'Aucune ligne « MEALIO;… » trouvée dans ce texte.' })
  }
  const base = laBase()
  if (lireSemaine(base).reglages.magasin !== 'colruyt') throw createError({ statusCode: 409, message: 'Seulement pour Colruyt.' })
  const vue = vueSemaine(base)
  // Pour apprendre l'écart Colruyt/Aldi, on ne compare que les lignes présentes des deux côtés
  // (estimées d'après Aldi et réellement achetées), avant que les vrais prix ne changent le calcul.
  const estimees = new Map(vue.achats.lignes
    .filter((l) => l.cout > 0 && (l.produit.magasin === 'aldi' || l.produit.magasin === 'estimation'))
    .map((l) => [repereLigne(l.ingredients), l.cout]))
  const ecartAvant = ecartColruyt(base)
  let estime = 0
  let reel = 0
  let comparees = 0
  const parRepere = new Map(vue.achats.lignes.map((l) => [repereLigne(l.ingredients), l.ingredients]))
  // Les ingrédients sans prix (« à chercher en plus ») ont aussi leur repère.
  for (const m of vue.achats.manquants) parRepere.set(repereLigne([m.ingredient]), [m.ingredient])
  const maintenant = new Date()
  let prix = 0
  let inconnues = 0
  const introuvables: string[] = []
  for (const ligne of recap.lignes) {
    const ingredients = parRepere.get(ligne.repere)
    if (!ingredients) {
      inconnues++
      continue
    }
    if (!ligne.produit) {
      introuvables.push(...ingredients)
      continue
    }
    const { nom, contenu, prix: prixPaquet } = ligne.produit
    const estimation = estimees.get(ligne.repere)
    if (estimation !== undefined) {
      estime += estimation / ecartAvant
      reel += ligne.produit.nombre * prixPaquet
      comparees++
    }
    if (enregistrerProduitReel(base, ingredients, { nom, contenu, prix: prixPaquet, ...prixDeBaseReel(contenu, prixPaquet) }, maintenant)) prix++
  }
  if (introuvables.length) noterIntrouvables(base, introuvables)
  const ecart = comparees >= 3 && estime > 0
    ? enregistrerPanierReel(base, Math.round(estime * 100) / 100, Math.round(reel * 100) / 100, maintenant)
    : null
  return { prix, introuvables, inconnues, total: recap.total, ecart }
})
