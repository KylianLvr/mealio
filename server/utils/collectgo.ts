// Les vrais prix Colruyt : ceux de ton propre panier Collect&Go. L'agent qui
// remplit le panier termine par un récapitulatif, une ligne par ligne de la
// liste ; Mealio le lit ici (aucun appel réseau) pour retenir chaque prix réel
// et ce qui était introuvable.
import { taillePaquet } from './cout'
import { motsCles } from './rapprochement'

/** Un repère court et stable pour une ligne de la liste, tiré de ses ingrédients. */
export function repereLigne(ingredients: string[]): string {
  let h = 2166136261
  for (const c of [...ingredients].sort().join('|')) {
    h ^= c.codePointAt(0)!
    h = Math.imul(h, 16777619) >>> 0
  }
  return h.toString(36).padStart(7, '0').slice(-4)
}

/** Ce que l'agent doit écrire à la fin, pour que Mealio retienne les vrais prix. */
export const CONSIGNE_RECAP = [
  'À la fin, donne-moi le total du panier et la liste de ce que tu as remplacé ou sauté.',
  'Termine ensuite par un bloc « RÉCAPITULATIF MEALIO », une ligne par ligne de ma liste, exactement sous cette forme (le repère est le code entre crochets au début de la ligne) :',
  'MEALIO;repère;nom exact du produit mis au panier;contenu d\'un paquet (ex. 300 g, 1 l, 6 pièces);nombre de paquets;prix d\'un paquet en euros',
  'ou, si tu n\'as rien trouvé : MEALIO;repère;INTROUVABLE',
  'et une dernière ligne : MEALIO;TOTAL;montant des produits en euros, hors frais de service et de livraison',
].join('\n')

export interface LigneRecap {
  repere: string
  /** null si l'agent n'a rien trouvé. */
  produit: { nom: string, contenu: string, nombre: number, prix: number } | null
}

export interface Recap {
  lignes: LigneRecap[]
  total: number | null
}

/** Le premier nombre d'un champ (« 1,35 € », « 11,84 »). */
const nombre = (texte: string) => Number((/\d+(?:[.,]\d+)?/.exec(texte)?.[0] ?? '').replace(',', '.') || Number.NaN)

/** Lit le bloc de récapitulatif dans le texte de l'agent. Les lignes mal formées sont ignorées. */
export function lireRecap(texte: string): Recap {
  const recap: Recap = { lignes: [], total: null }
  const vus = new Set<string>()
  // Une entrée commence à chaque « MEALIO; » : le texte collé arrive parfois sur une seule ligne.
  for (const brute of texte.split(/(?=MEALIO\s*[;|])/i)) {
    const ligne = (brute.split('\n')[0] ?? '').replace(/[`*]+\s*$/, '').trim()
    if (!/^MEALIO\s*[;|]/i.test(ligne)) continue
    // Avec des points-virgules, une barre dans un nom de produit (« Grenaille | rouge ») n'est pas un séparateur.
    const champs = ligne.split(ligne.includes(';') ? /\s*;\s*/ : /\s*\|\s*/).slice(1)
    const repere = (champs[0] ?? '').replace(/[[\]]/g, '').toLowerCase()
    if (repere === 'total') {
      const total = nombre(champs[1] ?? '')
      if (total > 0 && total < 2000) recap.total = Math.round(total * 100) / 100
      continue
    }
    if (!/^[a-z0-9]{4}$/.test(repere)) continue
    // Une ligne de la liste peut donner plusieurs produits différents ; le même produit répété est ignoré.
    const cle = `${repere}|${(champs[1] ?? '').trim().toLowerCase()}`
    if (vus.has(cle) || (vus.has(repere) && /^introuvable/i.test(champs[1] ?? ''))) continue
    if (/^introuvable/i.test(champs[1] ?? '')) {
      vus.add(repere)
      vus.add(cle)
      recap.lignes.push({ repere, produit: null })
      continue
    }
    const [, nom, contenu, quantite, prix] = champs
    const p = nombre(prix ?? '')
    const n = Math.round(nombre(quantite ?? '1')) || 1
    if (!nom || nom.length < 2 || nom.length > 120 || /[<>]|https?:/i.test(nom) || !(p > 0 && p < 500) || n < 1 || n > 50) continue
    vus.add(repere)
    vus.add(cle)
    recap.lignes.push({ repere, produit: { nom: nom.trim(), contenu: (contenu ?? '').trim().slice(0, 40), nombre: n, prix: Math.round(p * 100) / 100 } })
  }
  return recap
}

/** Le prix au kilo, au litre ou à la pièce d'un produit réel, quand son contenu se lit (« 300 g », « 6 pièces »). */
export function prixDeBaseReel(contenu: string, prix: number): { prixDeBase: number | null, uniteDeBase: 'kg' | 'l' | 'pièce' | null } {
  const taille = taillePaquet({ conditionnement: contenu.replace(/\bpi[eè]ce\b/i, 'pièces'), prix: null, prixDeBase: null, uniteDeBase: null } as any)
  if (!taille || !(taille.valeur > 0)) return { prixDeBase: null, uniteDeBase: null }
  return { prixDeBase: Math.round((prix / taille.valeur) * 100) / 100, uniteDeBase: taille.unite }
}

/**
 * Quand l'agent a mis plusieurs produits pour une même ligne de la liste (la ligne
 * regroupait des ingrédients différents), rend pour chaque produit les ingrédients
 * qui lui reviennent : celui dont le nom partage le plus de mots. Sans mot commun,
 * l'ingrédient va au premier produit.
 */
export function repartirIngredients(ingredients: string[], produits: string[]): string[][] {
  const parts: string[][] = produits.map(() => [])
  if (!produits.length) return parts
  const mots = produits.map((p) => new Set(motsCles(p)))
  for (const ingredient of ingredients) {
    let meilleur = 0
    let score = 0
    mots.forEach((m, i) => {
      const communs = motsCles(ingredient).filter((mot) => m.has(mot)).length
      if (communs > score) [meilleur, score] = [i, communs]
    })
    parts[meilleur]!.push(ingredient)
  }
  return parts
}
