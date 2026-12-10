// Lit le récapitulatif que l'agent a écrit après avoir rempli le panier Collect&Go :
// retient le vrai prix de chaque produit, ce qui était introuvable, et le total réel.
import { ecartColruyt, enregistrerProduitReel, enregistrerRapports, noterIntrouvables } from '../../utils/base'
import { lireRecap, prixDeBaseReel, repartirIngredients, repereLigne } from '../../utils/collectgo'
import { ESTIMATIONS_DE_DEPART } from '../../utils/frais'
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
  // Pour apprendre l'écart Colruyt/Aldi : le produit Aldi qui servait d'estimation, avec son prix
  // au kilo, au litre ou à la pièce sans l'écart déjà appliqué.
  const ecartAvant = ecartColruyt(base)
  const estimes = new Map(vue.achats.lignes
    .filter((l) => (l.produit.magasin === 'aldi' || l.produit.magasin === 'estimation') && l.produit.prixDeBase)
    .map((l) => [repereLigne(l.ingredients), { prix: l.produit.prixDeBase! / ecartAvant, unite: l.produit.uniteDeBase }]))
  const rapports: number[] = []
  const parRepere = new Map(vue.achats.lignes.map((l) => [repereLigne(l.ingredients), l.ingredients]))
  // Les ingrédients sans prix (« à chercher en plus ») ont aussi leur repère.
  for (const m of vue.achats.manquants) parRepere.set(repereLigne([m.ingredient]), [m.ingredient])
  const maintenant = new Date()
  let prix = 0
  let inconnues = 0
  const introuvables: string[] = []
  // Le poids d'une pièce (une gousse d'ail, une carotte) connu avant la lecture : le vrai produit en hérite.
  const poidsPiece = (repere: string, ingredients: string[]) =>
    vue.achats.lignes.find((l) => repereLigne(l.ingredients) === repere)?.produit.poidsPieceG
    ?? ESTIMATIONS_DE_DEPART.find((e) => ingredients.some((i) => i.toLowerCase() === e.nom.toLowerCase()))?.poidsPieceG
  const produitsDe = new Map<string, NonNullable<typeof recap.lignes[number]['produit']>[]>()
  for (const ligne of recap.lignes) {
    const ingredients = parRepere.get(ligne.repere)
    if (!ingredients) inconnues++
    else if (!ligne.produit) introuvables.push(...ingredients)
    else produitsDe.set(ligne.repere, [...(produitsDe.get(ligne.repere) ?? []), ligne.produit])
  }
  for (const [repere, produits] of produitsDe) {
    const ingredients = parRepere.get(repere)!
    const estime = estimes.get(repere)
    // Plusieurs produits pour une ligne : chacun reçoit les ingrédients qui lui ressemblent.
    const parts = repartirIngredients(ingredients, produits.map((p) => p.nom))
    produits.forEach((produit, i) => {
      if (!parts[i]!.length) return
      const reel = prixDeBaseReel(produit.contenu, produit.prix)
      // Même unité des deux côtés (kilo contre kilo) : le rapport dit si Colruyt est plus cher qu'Aldi.
      // Une ligne éclatée en plusieurs produits ne se compare pas : l'estimation n'en visait qu'un.
      if (produits.length === 1 && estime && reel.prixDeBase && reel.uniteDeBase === estime.unite) rapports.push(reel.prixDeBase / estime.prix)
      let poids = poidsPiece(repere, parts[i]!)
      // La recette compte des pièces (« 8 mini-tortillas ») et le produit se vend au poids : ce que l'agent
      // a mis au panier pour les couvrir donne le poids d'une pièce (jamais plus que la valeur par défaut).
      const besoins = vue.achats.lignes.find((l) => repereLigne(l.ingredients) === repere)?.besoins ?? []
      const pieces = besoins.every((b) => !b.unite || b.unite === 'pièce') ? besoins.reduce((s, b) => s + (b.quantite ?? 0), 0) : 0
      if (!poids && produits.length === 1 && pieces > 0 && reel.uniteDeBase === 'kg' && reel.prixDeBase) {
        const parPiece = Math.round((produit.prix / reel.prixDeBase) * produit.nombre * 1000 / pieces)
        if (parPiece >= 2 && parPiece < 150) poids = parPiece
      }
      if (enregistrerProduitReel(base, parts[i]!, { nom: produit.nom, contenu: produit.contenu, prix: produit.prix, ...reel }, maintenant, poids)) prix++
    })
  }
  if (introuvables.length) noterIntrouvables(base, introuvables)
  const ecart = enregistrerRapports(base, rapports)
  return { prix, introuvables, inconnues, total: recap.total, ecart }
})
