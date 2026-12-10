// Mise à jour hebdomadaire de Mealio, sans ouvrir le site : nouveau menu
// HelloFresh, fiches des nouvelles recettes, puis prix du magasin choisi.
// Lancé chaque dimanche soir par la tâche planifiée « local.mealio.actualisation »
// (voir scripts/installer-mac.sh). Les recettes des semaines précédentes sont gardées.
import { execFile } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { familleDe, lireMagasinChoisi, ouvrirBase, semerEstimations, semerPlacard } from '../server/utils/base'
import { actualiserCatalogue, actualiserCatalogueDelhaize } from '../server/utils/catalogue'
import { ESTIMATIONS_DE_DEPART, PLACARD_DE_DEPART } from '../server/utils/frais'
import { type Outils, actualiserReserve } from '../server/utils/reserve'
import { attendreReseau } from '../server/utils/reseau'
import { revisiter } from './revisiter'

// Même dossier de données que le site : MEALIO_DONNEES, sinon « data » à côté du projet.
const donnees = process.env.MEALIO_DONNEES || join(import.meta.dir, '..', 'data')
mkdirSync(donnees, { recursive: true })
const base = ouvrirBase(join(donnees, 'mealio.db'))
semerEstimations(base, ESTIMATIONS_DE_DEPART, new Date())

const outils: Outils = {
  telecharger: async (adresse) => {
    const reponse = await fetch(adresse, { signal: AbortSignal.timeout(30_000) })
    if (!reponse.ok) throw new Error(`${new URL(adresse).hostname} a répondu ${reponse.status}`)
    return reponse.text()
  },
  pause: (ms) => new Promise((suite) => setTimeout(suite, ms)),
  maintenant: () => new Date(),
}

/** Notification macOS (sans effet ailleurs). */
function notifier(titre: string, message: string) {
  if (process.platform !== 'darwin') return
  execFile('osascript', ['-e', 'on run argv', '-e', 'display notification (item 2 of argv) with title (item 1 of argv)', '-e', 'end run', titre, message])
}

const debut = new Date()
console.log(`[${debut.toISOString()}] Mise à jour de Mealio…`)
try {
  // Le Mac sort parfois de veille sans connexion : on attend le réseau (jusqu'à 2 heures) avant de commencer.
  const joignable = () => fetch('https://www.hellofresh.be/', { method: 'HEAD', signal: AbortSignal.timeout(15_000) }).then(() => true)
  if (!await attendreReseau(joignable, (ms) => { console.log(`Pas de réseau, nouvel essai dans ${Math.round(ms / 1000)} s.`); return outils.pause(ms) })) {
    throw new Error('pas de connexion à Internet pendant 2 heures')
  }
  const recettes = await actualiserReserve(base, outils)
  semerPlacard(base, PLACARD_DE_DEPART, new Date())
  console.log(`Menu ${recettes.semaine} : ${recettes.nouvelles} nouvelles recettes, ${recettes.fichesLues} fiches lues, ${recettes.fichesEnEchec} en échec, ${recettes.autresSites.jow} recettes Jow et ${recettes.autresSites.marmiton} Marmiton ajoutées.`)
  if (familleDe(lireMagasinChoisi(base)) === 'aldi') {
    const prix = await actualiserCatalogue(base, outils)
    console.log(`Prix Aldi : ${prix.avecPrix} produits avec prix, ${prix.rayonsEnEchec} rayons en échec.`)
  } else {
    // Delhaize a été abandonné ; ce cas ne sert que s'il est réactivé un jour.
    console.log('Magasin Delhaize : prix non mis à jour par la tâche planifiée.')
    void actualiserCatalogueDelhaize
  }
  // Après les prix : Claude revisite les recettes aux ingrédients trop précis (sans effet sans « claude »).
  let revisitees = 0
  try {
    const bilan = await revisiter(base)
    revisitees = bilan.revisitees
    console.log(`Revisite : ${bilan.revisitees} revisitées, ${bilan.inchangees} bonnes telles quelles, ${bilan.enEchec} en échec.`)
  } catch (erreur) {
    console.error(`Revisite en échec : ${erreur instanceof Error ? erreur.message : erreur}`)
  }
  notifier('Mealio', recettes.nouvelles
    ? `${recettes.nouvelles} nouvelles recettes t'attendent pour la semaine${revisitees ? `, dont ${revisitees} revisitées` : ''}.`
    : 'Recettes et prix à jour pour la semaine.')
} catch (erreur) {
  const message = erreur instanceof Error ? erreur.message : String(erreur)
  console.error(`Échec : ${message}`)
  notifier('Mealio', `La mise à jour de la semaine a échoué : ${message}`)
  process.exitCode = 1
} finally {
  base.close()
  console.log(`Terminé en ${Math.round((Date.now() - debut.getTime()) / 1000)} s.`)
}
