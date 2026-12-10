// Fait revisiter par Claude les recettes HelloFresh de la semaine qui demandent
// des ingrédients trop précis (voir server/utils/revision.ts). Lancé après la
// mise à jour du dimanche ; sans la commande « claude » sur la machine, ne fait rien.
//   bun scripts/revisiter.ts            les recettes de la semaine pas encore relues
//   bun scripts/revisiter.ts --refaire  relit aussi celles déjà relues
//   bun scripts/revisiter.ts --essai    montre ce qui serait envoyé, sans appeler Claude
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  type Base, enregistrerRevision, lireDetails, lireIntrouvables, lireRevisions, lireReglage, ouvrirBase, recettesDeLaSemaine, recettesRelues,
} from '../server/utils/base'
import { lireLignesParRecette, preparerChoix } from '../server/utils/chiffrage'
import {
  type RecetteARevisiter, SCHEMA_REPONSE, construireDemande, construireRevision, ingredientsDifficiles, lireReponse,
} from '../server/utils/revision'

const PAR_LOT = 6
const LIMITE = Number(process.env.MEALIO_LIMITE) || Infinity
const MODELE = process.env.MEALIO_MODELE || 'sonnet'

export function trouverClaude(): string | null {
  const chemins = [process.env.MEALIO_CLAUDE, join(homedir(), '.local/bin/claude'), '/opt/homebrew/bin/claude', '/usr/local/bin/claude']
  return chemins.find((c): c is string => !!c && existsSync(c)) ?? null
}

/** Appelle Claude sans aucun outil : il ne peut que répondre du texte. */
function demanderAClaude(claude: string, demande: string): Promise<string> {
  return new Promise((reussir, echouer) => {
    const enfant = spawn(claude, [
      '-p', '--model', MODELE, '--tools', '', '--strict-mcp-config', '--no-session-persistence',
      '--output-format', 'json', '--json-schema', JSON.stringify(SCHEMA_REPONSE),
    ], { stdio: ['pipe', 'pipe', 'pipe'], cwd: homedir() })
    let sortie = ''
    let erreurs = ''
    const minuterie = setTimeout(() => enfant.kill(), 8 * 60_000)
    enfant.stdout.on('data', (d) => { sortie += d })
    enfant.stderr.on('data', (d) => { erreurs += d })
    enfant.on('error', echouer)
    enfant.on('close', (code) => {
      clearTimeout(minuterie)
      if (code === 0) reussir(sortie)
      else echouer(new Error(`claude a répondu ${code} : ${(erreurs || sortie).slice(0, 300)}`))
    })
    enfant.stdin.end(demande)
  })
}

export interface BilanRevisite { relues: number, revisitees: number, inchangees: number, enEchec: number }

export async function revisiter(base: Base, options: { refaire?: boolean, essai?: boolean } = {}): Promise<BilanRevisite> {
  const bilan: BilanRevisite = { relues: 0, revisitees: 0, inchangees: 0, enEchec: 0 }
  const semaine = lireReglage(base, 'reserve.semaine')
  if (!semaine) return bilan
  const deLaSemaine = recettesDeLaSemaine(base, semaine)
  const relues = options.refaire ? new Set<string>() : recettesRelues(base)
  const choisir = preparerChoix(base)
  const originales = lireLignesParRecette(base, true)
  // Une recette déjà relue est reprise si elle contient un ingrédient resté introuvable sur Collect&Go.
  const introuvables = lireIntrouvables(base)
  const revisions = lireRevisions(base)
  const aReprendre = (id: string) => [...(originales.get(id) ?? []), ...(revisions.get(id)?.ingredients ?? [])]
    .some((l) => introuvables.includes(l.nom) && !(revisions.get(id)?.changements ?? []).some((c) => c.avant === l.nom))
  const recettes = base.prepare("select id, nom, portions from recettes where source = 'hellofresh' and ingredients_lus_le is not null order by nom")
    .all() as { id: string, nom: string, portions: number | null }[]

  const aEnvoyer: RecetteARevisiter[] = []
  for (const r of recettes) {
    if (!deLaSemaine.has(r.id) || (relues.has(r.id) && !aReprendre(r.id))) continue
    const lignes = originales.get(r.id) ?? []
    const difficiles = ingredientsDifficiles(lignes, choisir, introuvables)
    bilan.relues++
    if (difficiles.length === 0) {
      // Rien de trop précis : pas besoin de Claude.
      if (!options.essai) enregistrerRevision(base, r.id, null, new Date())
      bilan.inchangees++
      continue
    }
    aEnvoyer.push({
      id: r.id, nom: r.nom, portions: r.portions ?? 2,
      ingredients: lignes.map((l) => ({ nom: l.nom, quantite: l.quantite, unite: l.unite })),
      etapes: (lireDetails(base, r.id)?.etapes ?? []).map((e) => e.consignes.join('\n')),
      difficiles,
    })
  }
  aEnvoyer.splice(LIMITE)
  if (options.essai) {
    for (const r of aEnvoyer) console.log(`- ${r.nom} : ${r.difficiles.join(' ; ')}`)
    console.log(`${aEnvoyer.length} recettes à revisiter, ${bilan.inchangees} bonnes telles quelles.`)
    return bilan
  }
  const claude = trouverClaude()
  if (!claude) {
    console.log('Commande « claude » introuvable : les recettes restent telles quelles.')
    return bilan
  }

  for (let debut = 0; debut < aEnvoyer.length; debut += PAR_LOT) {
    const lot = aEnvoyer.slice(debut, debut + PAR_LOT)
    try {
      const reponse = lireReponse(await demanderAClaude(claude, construireDemande(lot, introuvables)))
      for (const recette of lot) {
        const sienne = reponse?.recettes.find((x) => x?.id === recette.id)
        if (!sienne || !Array.isArray(sienne.remplacements)) {
          bilan.enEchec++ // pas enregistrée : elle sera retentée la prochaine fois
          continue
        }
        // Claude a jugé que tout se trouve en rayon, ou rien d'utilisable : la recette reste telle quelle.
        const revision = construireRevision(recette, originales.get(recette.id) ?? [], sienne)
        enregistrerRevision(base, recette.id, revision, new Date())
        if (revision) bilan.revisitees++
        else bilan.inchangees++
      }
    } catch (erreur) {
      bilan.enEchec += lot.length
      console.error(`Lot en échec : ${erreur instanceof Error ? erreur.message : erreur}`)
    }
    console.log(`${Math.min(debut + PAR_LOT, aEnvoyer.length)} / ${aEnvoyer.length}`)
  }
  return bilan
}

if (import.meta.main) {
  const donnees = process.env.MEALIO_DONNEES || join(import.meta.dir, '..', 'data')
  mkdirSync(donnees, { recursive: true })
  const bilan = await revisiter(ouvrirBase(join(donnees, 'mealio.db')), {
    refaire: process.argv.includes('--refaire'), essai: process.argv.includes('--essai'),
  })
  console.log(`Revisite : ${bilan.revisitees} revisitées, ${bilan.inchangees} bonnes telles quelles, ${bilan.enEchec} en échec.`)
}
