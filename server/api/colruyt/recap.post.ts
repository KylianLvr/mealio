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
  // Le total estimé « base Aldi », avant que les vrais prix ne changent le calcul.
  const estimeAldi = Math.round((vue.achats.total / ecartColruyt(base)) * 100) / 100
  const parRepere = new Map(vue.achats.lignes.map((l) => [repereLigne(l.ingredients), l.ingredients]))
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
    if (enregistrerProduitReel(base, ingredients, { nom, contenu, prix: prixPaquet, ...prixDeBaseReel(contenu, prixPaquet) }, maintenant)) prix++
  }
  if (introuvables.length) noterIntrouvables(base, introuvables)
  const ecart = recap.total !== null && estimeAldi > 0 ? enregistrerPanierReel(base, estimeAldi, recap.total, maintenant) : null
  return { prix, introuvables, inconnues, total: recap.total, ecart }
})
