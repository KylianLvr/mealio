<script setup lang="ts">
// La fenêtre ⚙ Paramètres : réglages de la semaine, magasin, types de recettes,
// placard, et les accès plus rares (produits, actualisation).
type TypeRecette = 'rapide' | 'classique' | 'longue'
type Magasin = 'colruyt' | 'aldi'
interface Reglages { budget: number, personnes: number, repas: number, doubles: boolean, types: TypeRecette[], magasin: Magasin }

const emit = defineEmits<{ fermer: [] }>()

// Le thème est un réglage du navigateur, pas de la semaine : il s'applique tout de suite.
const THEMES: { cle: Theme, nom: string, detail: string }[] = [
  { cle: 'auto', nom: 'Auto', detail: 'comme le Mac' },
  { cle: 'clair', nom: 'Clair', detail: '☀' },
  { cle: 'sombre', nom: 'Sombre', detail: '☾' },
]
const theme = ref<Theme>('auto')
onMounted(() => { theme.value = lireTheme() })
function changerTheme(t: Theme) {
  theme.value = t
  choisirTheme(t)
}

const TYPES: { cle: TypeRecette, nom: string, detail: string }[] = [
  { cle: 'rapide', nom: 'Rapides', detail: '20 min max' },
  { cle: 'classique', nom: 'Classiques', detail: '25 à 35 min' },
  { cle: 'longue', nom: 'Longues', detail: '40 min et +' },
]
// Delhaize a été abandonné : son site refuse la lecture de ses prix par Mealio.
const MAGASINS: { cle: Magasin, nom: string, detail: string }[] = [
  { cle: 'colruyt', nom: 'Colruyt', detail: 'prix estimés' },
  { cle: 'aldi', nom: 'Aldi', detail: 'prix lus' },
]

interface Reste { magasin: string, id: string, nom: string, quantite: string, expireLe: string }
const { data: semaine, refresh: relireSemaine } = await useFetch<{ reglages: Reglages, gardeManger: Reste[] }>('/api/semaine', { key: 'parametres-semaine' })
async function retirerReste(r: Reste) {
  await $fetch('/api/stock', { method: 'DELETE', query: { magasin: r.magasin, id: r.id } })
  await relireSemaine()
}
const jusquAu = (date: string) => new Date(date).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' })
const reglages = reactive<Reglages>({ ...(semaine.value?.reglages ?? { budget: 60, personnes: 2, repas: 5, doubles: false, types: [], magasin: 'colruyt' }) })

let minuteur: ReturnType<typeof setTimeout> | undefined
const enregistrer = () => $fetch('/api/semaine/reglages', { method: 'PUT', body: { ...reglages } })
watch(reglages, () => {
  clearTimeout(minuteur)
  minuteur = setTimeout(enregistrer, 400)
})

async function fermer() {
  clearTimeout(minuteur)
  await enregistrer()
  emit('fermer')
}

function basculerType(type: TypeRecette) {
  const actifs = reglages.types.length ? reglages.types : TYPES.map((t) => t.cle)
  const suivants = actifs.includes(type) ? actifs.filter((t) => t !== type) : [...actifs, type]
  // Tout décocher n'a pas de sens : on revient alors à « tous les types ».
  reglages.types = suivants.length === TYPES.length || suivants.length === 0 ? [] : suivants
}
const typeActif = (type: TypeRecette) => reglages.types.length === 0 || reglages.types.includes(type)

// Le placard : ce que tu as toujours à la maison.
const { data: ingredients, refresh: relireIngredients } = await useFetch<{ ingredients: { nom: string, auPlacard: boolean }[] }>(
  '/api/ingredients', { key: 'parametres-ingredients' },
)
const placard = computed(() => (ingredients.value?.ingredients ?? []).filter((i) => i.auPlacard).map((i) => i.nom))
const recherche = ref('')
const suggestions = computed(() => {
  const texte = recherche.value.trim().toLowerCase()
  if (texte.length < 2) return []
  return (ingredients.value?.ingredients ?? []).filter((i) => !i.auPlacard && i.nom.toLowerCase().includes(texte)).slice(0, 6)
})

async function ajouterAuPlacard(nom: string) {
  await $fetch('/api/placard', { method: 'POST', body: { ingredient: nom } })
  recherche.value = ''
  await relireIngredients()
}
async function retirerDuPlacard(nom: string) {
  await $fetch('/api/placard', { method: 'DELETE', query: { ingredient: nom } })
  await relireIngredients()
}

const actualiser = inject<(forcer: boolean) => Promise<void>>('actualiser')
const actualisationLancee = ref(false)
async function forcerActualisation() {
  await actualiser?.(true)
  actualisationLancee.value = true
}

const surEchap = (evenement: KeyboardEvent) => { if (evenement.key === 'Escape') fermer() }
onMounted(() => window.addEventListener('keydown', surEchap))
onBeforeUnmount(() => window.removeEventListener('keydown', surEchap))
</script>

<template>
  <div class="voile" @click.self="fermer">
    <section class="fenetre verre" role="dialog" aria-label="Paramètres">
      <header>
        <h2>Paramètres</h2>
        <button class="croix" title="Fermer" @click="fermer">×</button>
      </header>

      <div class="bloc">
        <h3>Ma semaine</h3>
        <div class="ligne">
          <span>Budget maximum</span>
          <span class="saisie"><input v-model.number="reglages.budget" type="number" min="5" step="5"> €</span>
        </div>
        <div class="ligne">
          <span>Personnes</span>
          <span class="compteur">
            <button :disabled="reglages.personnes <= 1" @click="reglages.personnes--">−</button>
            <b>{{ reglages.personnes }}</b>
            <button :disabled="reglages.personnes >= 12" @click="reglages.personnes++">+</button>
          </span>
        </div>
        <div class="ligne">
          <span>Repas dans la semaine</span>
          <span class="compteur">
            <button :disabled="reglages.repas <= 1" @click="reglages.repas--">−</button>
            <b>{{ reglages.repas }}</b>
            <button :disabled="reglages.repas >= 14" @click="reglages.repas++">+</button>
          </span>
        </div>
        <label class="ligne doubles">
          <span>Cuisiner chaque recette pour 2 repas
            <small>Moins de recettes différentes, des paquets mieux finis : {{ Math.ceil(reglages.repas / (reglages.doubles ? 2 : 1)) }} recette{{ Math.ceil(reglages.repas / (reglages.doubles ? 2 : 1)) > 1 ? 's' : '' }} à choisir.</small>
          </span>
          <input v-model="reglages.doubles" type="checkbox">
        </label>
      </div>

      <div class="bloc">
        <h3>Apparence</h3>
        <div class="choix">
          <button v-for="t in THEMES" :key="t.cle" class="option" :class="{ on: theme === t.cle }" @click="changerTheme(t.cle)">
            <b>{{ t.nom }}</b><small>{{ t.detail }}</small>
          </button>
        </div>
      </div>

      <div class="bloc">
        <h3>Magasin</h3>
        <div class="choix">
          <button v-for="m in MAGASINS" :key="m.cle" class="option" :class="{ on: reglages.magasin === m.cle }" @click="reglages.magasin = m.cle">
            <b>{{ m.nom }}</b><small>{{ m.detail }}</small>
          </button>
        </div>
      </div>

      <div class="bloc">
        <h3>Types de recettes</h3>
        <div class="choix">
          <button v-for="t in TYPES" :key="t.cle" class="option" :class="{ on: typeActif(t.cle) }" @click="basculerType(t.cle)">
            <b>{{ t.nom }}</b><small>{{ t.detail }}</small>
          </button>
        </div>
      </div>

      <div class="bloc">
        <h3>Mon placard <small>jamais acheté ni compté</small></h3>
        <div class="placard">
          <span v-for="nom in placard" :key="nom" class="puce">
            {{ nom }} <button title="Retirer du placard" @click="retirerDuPlacard(nom)">×</button>
          </span>
        </div>
        <div class="ajout">
          <input v-model="recherche" placeholder="Ajouter : moutarde, miel, riz…">
          <div v-if="suggestions.length" class="suggestions">
            <button v-for="s in suggestions" :key="s.nom" @click="ajouterAuPlacard(s.nom)">+ {{ s.nom }}</button>
          </div>
        </div>
      </div>

      <div class="bloc">
        <h3>Garde-manger <small>restes qui se gardent, utilisés d'abord</small></h3>
        <p v-if="!semaine?.gardeManger.length" class="vide-stock">
          Vide pour l'instant. Après tes courses, clique « J'ai fait mes courses » : les restes de sauces, épices, riz, pâtes… viendront ici.
        </p>
        <div v-for="r in semaine?.gardeManger" :key="r.magasin + r.id" class="reste">
          <span><b>{{ r.nom }}</b> <small>{{ r.quantite }} · jusqu'au {{ jusquAu(r.expireLe) }}</small></span>
          <button title="Il n'y en a plus" @click="retirerReste(r)">×</button>
        </div>
      </div>

      <div class="bloc pied">
        <button class="lien" :disabled="actualisationLancee" @click="forcerActualisation">
          {{ actualisationLancee ? 'Mise à jour lancée' : 'Mettre à jour recettes et prix' }}
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.voile { position: fixed; inset: 0; z-index: 50; background: rgba(29, 42, 31, .28); backdrop-filter: blur(3px); display: flex; justify-content: flex-end; }
.fenetre { width: 440px; max-width: 100%; height: 100%; overflow-y: auto; border-radius: 22px 0 0 22px; padding: 22px 24px 30px; background: var(--verre-fort); animation: entree .22s ease-out; }
@keyframes entree { from { transform: translateX(30px); opacity: 0; } }
header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
h2 { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -.5px; }
.croix { width: 36px; height: 36px; border-radius: 50%; border: 0; background: var(--gris); font-size: 22px; line-height: 1; cursor: pointer; color: var(--texte-doux); }
.bloc { padding: 16px 0; border-bottom: 1px solid var(--bord); }
.bloc:last-child { border-bottom: 0; }
h3 { margin: 0 0 10px; font-size: 13px; text-transform: uppercase; letter-spacing: 1.2px; color: var(--texte-pale); }
h3 small { text-transform: none; letter-spacing: 0; font-weight: 500; margin-left: 6px; }
.doubles { cursor: pointer; gap: 12px; }
.doubles small { display: block; font-weight: 400; opacity: .7; }
.doubles input { width: 20px; height: 20px; flex: none; }
.ligne { display: flex; justify-content: space-between; align-items: center; padding: 7px 0; font-weight: 600; }
.saisie { display: inline-flex; align-items: center; gap: 4px; font-weight: 800; font-size: 17px; }
.saisie input { width: 70px; border: 0; border-bottom: 2px solid var(--vert-clair); background: transparent; font: inherit; text-align: right; color: inherit; }
.saisie input:focus { outline: none; border-color: var(--vert); }
.compteur { display: inline-flex; align-items: center; gap: 12px; }
.compteur b { font-size: 17px; min-width: 20px; text-align: center; }
.compteur button { width: 32px; height: 32px; border-radius: 50%; border: 0; background: var(--vert-clair); color: var(--vert-fonce); font-size: 18px; font-weight: 800; cursor: pointer; }
.compteur button:disabled { opacity: .35; cursor: default; }
.choix { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 8px; }
.option { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 10px 12px; border-radius: 12px; border: 0; background: var(--gris); box-shadow: inset 0 0 0 1.5px transparent; font: inherit; color: var(--texte); cursor: pointer; text-align: left; }
.option small { color: var(--texte-pale); font-size: 12px; }
.option.on { background: var(--vert-clair); box-shadow: inset 0 0 0 1.5px var(--vert); }
.option.on b { color: var(--vert-fonce); }
.placard { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
.puce { display: inline-flex; align-items: center; gap: 4px; background: var(--vert-clair); color: var(--vert-fonce); border-radius: 999px; padding: 5px 6px 5px 12px; font-size: 13.5px; font-weight: 600; }
.puce button { border: 0; background: none; color: var(--vert-fonce); font-size: 16px; line-height: 1; cursor: pointer; opacity: .6; }
.puce button:hover { opacity: 1; }
.ajout input { width: 100%; padding: 10px 14px; border-radius: 999px; border: 1.5px solid var(--bord); background: var(--carte); font: inherit; }
.ajout input:focus { outline: none; border-color: var(--vert); }
.suggestions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.suggestions button { border: 0; background: var(--gris); border-radius: 999px; padding: 6px 12px; font: inherit; font-size: 13.5px; cursor: pointer; }
.suggestions button:hover { background: var(--vert-clair); color: var(--vert-fonce); }
.vide-stock { margin: 0; font-size: 13.5px; color: var(--texte-doux); }
.reste { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 6px 0; border-bottom: 1px solid var(--bord); font-size: 14px; }
.reste:last-child { border-bottom: 0; }
.reste small { color: var(--texte-doux); }
.reste button { border: 0; background: none; font-size: 18px; color: var(--texte-pale); cursor: pointer; }
.reste button:hover { color: var(--rouge); }
.pied { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
</style>
