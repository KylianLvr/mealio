<script setup lang="ts">
// Étape 1 : choisir ses recettes. Toutes les recettes en photos, avec un bouton +.
// À chaque ajout, le site recalcule ce que coûterait chaque recette restante en
// plus de ta sélection : celles qui réutilisent tes ingrédients passent en tête,
// celles qui dépassent le budget restant sont mises de côté.
type TypeRecette = 'rapide' | 'classique' | 'longue'
interface Carte {
  id: string, nom: string, sousTitre: string | null, image: string | null, minutes: number | null, type: TypeRecette,
  etiquettes: string[], source: string, revisitee: boolean, coutAjout: number, partages: number, dansLeBudget: boolean
  restesUtilises: { produit: string, valeur: number }[], variationRestes: number
}
interface Choix {
  reglages: { budget: number, personnes: number, repas: number, doubles?: boolean, types: TypeRecette[] }
  semaines: { semaine: string, nombre: number }[]
  semaineCourante: string | null
  semaineAffichee: string | null
  total: number, totalUtilise: number, reste: number, selection: { id: string }[], propositions: Carte[]
  restes: { produit: string, valeur: number }[]
  valeurRestes: number
}

const FILTRES: { cle: TypeRecette, nom: string }[] = [
  { cle: 'rapide', nom: 'Rapides' },
  { cle: 'classique', nom: 'Classiques' },
  { cle: 'longue', nom: 'Longues' },
]

// La semaine affichée : celle en cours, ou une semaine précédente choisie dans les archives.
const semaine = ref<string | null>(null)
const { data: choix, refresh } = await useFetch<Choix>('/api/choix', {
  key: 'choix',
  query: computed(() => (semaine.value ? { semaine: semaine.value } : {})),
})
const precedentes = computed(() => (choix.value?.semaines ?? []).filter((s) => s.semaine !== choix.value?.semaineCourante))
const archive = computed(() => Boolean(choix.value?.semaineAffichee && choix.value.semaineAffichee !== choix.value.semaineCourante))
const archivesOuvertes = ref(false)
function voirSemaine(s: string | null) {
  semaine.value = s
  archivesOuvertes.value = false
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
watch(useState('mealio-version'), () => refresh())

// Filtre par type : part des types réglés dans ⚙, modifiable ici d'un clic.
const types = ref<TypeRecette[]>([...(choix.value?.reglages.types ?? [])])
const basculer = (t: TypeRecette) => { types.value = types.value.includes(t) ? types.value.filter((x) => x !== t) : [...types.value, t] }
const garder = (c: Carte) => types.value.length === 0 || types.value.includes(c.type)
const dansBudget = computed(() => (choix.value?.propositions ?? []).filter((c) => c.dansLeBudget && garder(c)))
const horsBudget = computed(() => (choix.value?.propositions ?? []).filter((c) => !c.dansLeBudget && garder(c)))
const voirHorsBudget = ref(false)

const parRecette = computed(() => (choix.value?.reglages.doubles ? 2 : 1))
const nombre = computed(() => choix.value?.selection.length ?? 0)
const objectif = computed(() => choix.value?.reglages.repas ?? 0)
const remplissage = computed(() => Math.min(100, ((choix.value?.total ?? 0) / Math.max(1, choix.value?.reglages.budget ?? 1)) * 100))

const enCours = ref<string | null>(null)
const ajoutee = ref<string | null>(null)
async function ajouter(c: Carte) {
  enCours.value = c.id
  try {
    await $fetch('/api/semaine/ajouter', { method: 'POST', body: { id: c.id } })
    await refresh()
    ajoutee.value = c.nom
    setTimeout(() => { if (ajoutee.value === c.nom) ajoutee.value = null }, 2500)
  } finally {
    enCours.value = null
  }
}

// « /?fiche=<id> » ouvre directement une fiche.
const route = useRoute()
const ouverte = ref<string | null>(typeof route.query.fiche === 'string' ? route.query.fiche : null)
const carteOuverte = computed(() => (choix.value?.propositions ?? []).find((c) => c.id === ouverte.value))
async function ajouterDepuisFiche() {
  if (carteOuverte.value) await ajouter(carteOuverte.value)
  ouverte.value = null
}
</script>

<template>
  <main>
    <div class="titre-semaine">
      <div>
        <h1>{{ archive ? 'Recettes d\'une semaine précédente' : 'Les recettes de la semaine' }}</h1>
        <p class="sous-titre">
          <template v-if="choix?.semaineAffichee">Menu HelloFresh {{ libelleSemaine(choix.semaineAffichee) }} · </template>
          ajoute celles qui te tentent : celles qui réutilisent tes ingrédients et tiennent dans ton budget passent en tête.
        </p>
      </div>
      <div class="archives">
        <button v-if="archive" class="btn clair" @click="voirSemaine(null)">← Cette semaine</button>
        <button v-if="precedentes.length" class="btn clair" @click="archivesOuvertes = !archivesOuvertes">
          Semaines précédentes ▾
        </button>
        <div v-if="archivesOuvertes" class="liste-semaines verre">
          <button
            v-for="s in precedentes" :key="s.semaine" :class="{ on: s.semaine === choix?.semaineAffichee }"
            @click="voirSemaine(s.semaine)"
          >
            <b>{{ libelleSemaine(s.semaine) }}</b><small>{{ s.nombre }} recettes</small>
          </button>
        </div>
      </div>
    </div>

    <div v-if="nombre" class="barre verre">
      <div class="resume">
        <b>{{ nombre * parRecette }} / {{ objectif }} repas</b>
        <span>{{ euros(choix!.total) }} sur {{ euros(choix!.reglages.budget) }}</span>
        <span :class="choix!.reste < 0 ? 'rouge' : 'gris'">{{ choix!.reste < 0 ? `dépassé de ${euros(-choix!.reste)}` : `reste ${euros(choix!.reste)}` }}</span>
      </div>
      <div class="jauge"><i :class="{ rouge: choix!.reste < 0 }" :style="{ width: `${remplissage}%` }" /></div>
      <NuxtLink to="/selection" class="btn">Ma sélection →</NuxtLink>
    </div>

    <p v-if="choix!.restes.length" class="restes verre">
      ♻ <b>{{ euros(choix!.valeurRestes) }}</b> de produits resteraient (paquets entamés et garde-manger)
      ({{ choix!.restes.slice(0, 4).map((r) => r.produit.toLowerCase()).join(', ') }}<template v-if="choix!.restes.length > 4">…</template>) :
      les recettes qui les finissent passent en tête.
    </p>

    <div class="filtres">
      <button class="filtre" :class="{ on: types.length === 0 }" @click="types = []">Toutes</button>
      <button v-for="f in FILTRES" :key="f.cle" class="filtre" :class="{ on: types.includes(f.cle) }" @click="basculer(f.cle)">{{ f.nom }}</button>
    </div>

    <TransitionGroup name="cartes" tag="div" class="grille">
      <article v-for="c in dansBudget" :key="c.id" class="carte">
        <div class="photo cliquable" @click="ouverte = c.id">
          <img v-if="photo(c.image)" :src="photo(c.image)!" :alt="c.nom" loading="lazy">
          <span v-if="c.revisitee" class="site" title="Ingrédients trop précis remplacés par des ingrédients courants">✎ Revisitée</span>
          <span v-if="nombre && c.restesUtilises.length" class="pastille commun" :title="c.restesUtilises.map((r) => `${r.produit} : ${euros(r.valeur)}`).join('\n')">
            ♻ finit {{ c.restesUtilises.slice(0, 2).map((r) => r.produit.toLowerCase()).join(', ') }}<template v-if="c.restesUtilises.length > 2"> +{{ c.restesUtilises.length - 2 }}</template>
          </span>
          <button class="plus" :disabled="enCours !== null" title="Ajouter à ma sélection" @click.stop="ajouter(c)">
            {{ enCours === c.id ? '…' : '+' }}
          </button>
        </div>
        <div class="corps">
          <h3 class="nom cliquable" @click="ouverte = c.id">{{ c.nom }}</h3>
          <span class="sous">{{ c.sousTitre }}</span>
          <div class="infos">
            <span>⏱ {{ c.minutes ?? '?' }} min</span>
            <span class="prix">+ {{ euros(c.coutAjout) }}</span>
            <span v-if="c.etiquettes[0]" class="etiquette">{{ c.etiquettes[0] }}</span>
          </div>
          <span v-if="nombre && c.variationRestes < -0.05" class="effet bon">♻ − {{ euros(-c.variationRestes) }} de restes</span>
          <span v-else-if="nombre && c.variationRestes > 1" class="effet">+ {{ euros(c.variationRestes) }} de restes</span>
        </div>
      </article>
    </TransitionGroup>

    <p v-if="!dansBudget.length" class="vide">
      Plus aucune recette ne tient dans ton budget restant. <NuxtLink to="/selection" class="lien">Voir ma sélection</NuxtLink>
    </p>

    <template v-if="horsBudget.length">
      <button class="lien hors" @click="voirHorsBudget = !voirHorsBudget">
        {{ voirHorsBudget ? 'Masquer' : 'Afficher' }} les {{ horsBudget.length }} recettes hors budget
      </button>
      <div v-if="voirHorsBudget" class="grille attenuee">
        <article v-for="c in horsBudget" :key="c.id" class="carte">
          <div class="photo cliquable" @click="ouverte = c.id">
            <img v-if="photo(c.image)" :src="photo(c.image)!" :alt="c.nom" loading="lazy">
            <button class="plus" :disabled="enCours !== null" title="Ajouter quand même" @click.stop="ajouter(c)">+</button>
          </div>
          <div class="corps">
            <h3 class="nom">{{ c.nom }}</h3>
            <div class="infos"><span>⏱ {{ c.minutes ?? '?' }} min</span><span class="prix">+ {{ euros(c.coutAjout) }}</span></div>
          </div>
        </article>
      </div>
    </template>

    <Transition name="toast">
      <div v-if="ajoutee" class="toast">✓ {{ ajoutee }} ajoutée</div>
    </Transition>

    <FicheRecette
      v-if="ouverte" :id="ouverte" :personnes="(choix?.reglages.personnes ?? 2) * parRecette"
      :action="carteOuverte ? 'Ajouter à ma sélection' : undefined" @action="ajouterDepuisFiche" @fermer="ouverte = null"
    />
  </main>
</template>

<style scoped>
.titre-semaine { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; }
.archives { position: relative; display: flex; gap: 8px; flex-shrink: 0; margin-top: 6px; }
.liste-semaines { position: absolute; right: 0; top: 52px; z-index: 20; width: 260px; padding: 6px; display: flex; flex-direction: column; background: var(--verre-fort); }
.liste-semaines button { display: flex; justify-content: space-between; align-items: baseline; padding: 10px 12px; border: 0; border-radius: 10px; background: none; font: inherit; cursor: pointer; text-align: left; }
.liste-semaines button:hover, .liste-semaines button.on { background: var(--vert-clair); }
.liste-semaines small { color: var(--texte-doux); }
.barre { position: sticky; top: 76px; z-index: 5; display: flex; align-items: center; gap: 18px; padding: 12px 14px 12px 20px; margin-bottom: 18px; }
.resume { display: flex; align-items: baseline; gap: 14px; white-space: nowrap; }
.resume b { font-size: 17px; }
.jauge { flex: 1; height: 7px; background: var(--vert-clair); border-radius: 99px; overflow: hidden; }
.jauge i { display: block; height: 100%; background: var(--vert); border-radius: 99px; transition: width .4s; }
.jauge i.rouge { background: var(--rouge-vif); }
.rouge { color: var(--rouge); font-weight: 700; }
.barre .btn { text-decoration: none; white-space: nowrap; }
.cliquable { cursor: pointer; }
h3.cliquable:hover { color: var(--vert-fonce); }
.plus { position: absolute; right: 12px; bottom: 12px; width: 46px; height: 46px; border-radius: 50%; border: 0; background: var(--vert); color: #fff; font-size: 28px; line-height: 1; font-weight: 400; cursor: pointer; box-shadow: 0 6px 18px rgba(31, 107, 57, .35); transition: transform .15s, background .15s; }
.plus:hover:not(:disabled) { transform: scale(1.08); background: var(--vert-fonce); }
.plus:disabled { opacity: .6; cursor: default; }
.commun { top: 12px; left: 12px; right: 70px; color: var(--vert-fonce); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.effet { font-size: 13px; color: var(--texte-pale); }
.effet.bon { color: var(--vert-fonce); font-weight: 700; }
.restes { padding: 10px 16px; margin: -6px 0 16px; font-size: 14px; color: var(--texte-doux); }
.restes b { color: var(--texte); }
.hors { display: block; margin: 26px 0 14px; }
.attenuee { opacity: .6; }
.toast { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); z-index: 70; background: var(--texte); color: var(--fond); padding: 12px 20px; border-radius: 999px; font-weight: 600; box-shadow: 0 12px 30px rgba(0, 0, 0, .25); }
.toast-enter-active, .toast-leave-active { transition: opacity .25s, transform .25s; }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translate(-50%, 10px); }
.cartes-move { transition: transform .45s ease; }
.cartes-leave-active { transition: opacity .25s, transform .25s; position: absolute; }
.cartes-leave-to { opacity: 0; transform: scale(.92); }
.site { position: absolute; left: 10px; bottom: 10px; padding: 3px 9px; border-radius: 99px; background: var(--pastille); font-size: 11.5px; font-weight: 700; color: var(--texte-doux); box-shadow: var(--ombre); }
</style>
