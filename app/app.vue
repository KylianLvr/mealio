<script setup lang="ts">
// Écran de la réserve de recettes (étape 4 du plan). Les réglages, le menu
// et la liste de courses de la maquette viendront aux étapes suivantes.
type TypeRecette = 'rapide' | 'classique' | 'longue'

const TYPES: { cle: TypeRecette, nom: string }[] = [
  { cle: 'rapide', nom: 'Rapide · 20 min max' },
  { cle: 'classique', nom: 'Classique · 25 à 35 min' },
  { cle: 'longue', nom: 'Longue · 40 min et plus' },
]

useHead({ title: 'Mealio', htmlAttrs: { lang: 'fr' } })

const typeChoisi = ref<TypeRecette | null>(null)
const { data: recettes, refresh: relireRecettes } = await useFetch('/api/recettes', {
  query: computed(() => (typeChoisi.value ? { type: typeChoisi.value } : {})),
})
const { data: etat, refresh: relireEtat } = await useFetch('/api/reserve')

const ouverte = ref<string | null>(null)
const ingredients = ref<{ brut: string }[]>([])

async function basculer(id: string) {
  if (ouverte.value === id) {
    ouverte.value = null
    return
  }
  ingredients.value = await $fetch(`/api/recettes/${id}`)
  ouverte.value = id
}

async function actualiser(forcer: boolean) {
  etat.value = await $fetch('/api/reserve/actualiser', { method: 'POST', body: { forcer } })
  suivre()
}

let minuteur: ReturnType<typeof setTimeout> | undefined

/** Tant que l'actualisation tourne, on relit son avancement toutes les deux secondes. */
function suivre() {
  clearTimeout(minuteur)
  if (!etat.value?.enCours) return
  minuteur = setTimeout(async () => {
    await Promise.all([relireEtat(), relireRecettes()])
    suivre()
  }, 2000)
}

// À l'ouverture du site : le serveur n'actualise que si ce n'est pas déjà fait cette semaine.
onMounted(() => actualiser(false))
onBeforeUnmount(() => clearTimeout(minuteur))

const dernierPassage = computed(() => {
  const date = etat.value?.derniereActualisation
  return date ? new Date(date).toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' }) : null
})
</script>

<template>
  <div class="page">
    <header>
      <div class="logo">Mealio</div>
      <div class="etat">
        <template v-if="etat?.enCours">
          {{ etat.etape === 'prix' ? 'Lecture des prix Aldi…' : 'Lecture du menu HelloFresh…' }}
          <b v-if="etat.total">{{ etat.faits }} / {{ etat.total }} {{ etat.etape === 'prix' ? 'rayons' : 'recettes' }}</b>
        </template>
        <template v-else-if="etat?.erreur">
          <span class="erreur">Actualisation impossible : {{ etat.erreur }}</span>
        </template>
        <template v-else-if="dernierPassage">
          Menu HelloFresh {{ etat?.semaine }} · actualisé {{ dernierPassage }}
          <template v-if="etat?.prix.total">
            · {{ etat.prix.avecPrix }} prix Aldi lus sur {{ etat.prix.total }} produits
          </template>
        </template>
      </div>
      <button class="btn" :disabled="etat?.enCours" @click="actualiser(true)">
        Actualiser maintenant
      </button>
    </header>

    <main>
      <h1>Réserve de recettes <small>{{ recettes?.length ?? 0 }}</small></h1>

      <div class="types">
        <button class="type" :class="{ on: typeChoisi === null }" @click="typeChoisi = null">
          Toutes
        </button>
        <button
          v-for="t in TYPES" :key="t.cle" class="type" :class="{ on: typeChoisi === t.cle }"
          @click="typeChoisi = t.cle"
        >
          {{ t.nom }}
        </button>
      </div>

      <p v-if="!recettes?.length" class="vide">
        {{ etat?.enCours ? 'Les recettes arrivent au fur et à mesure…' : 'Aucune recette pour ce filtre.' }}
      </p>

      <div v-for="r in recettes" :key="r.id" class="ligne" :class="{ ouverte: ouverte === r.id }">
        <button class="resume" @click="basculer(r.id)">
          <span class="minutes">{{ r.minutes ?? '?' }}<small>min</small></span>
          <span class="texte">
            <span class="nom">{{ r.nom }}</span>
            <span class="sous">{{ r.sousTitre }}</span>
          </span>
          <span class="etiquettes">
            <span v-for="e in r.etiquettes.slice(0, 3)" :key="e" class="etiquette">{{ e }}</span>
          </span>
          <span class="gris">{{ r.nbIngredients }} ingrédients</span>
          <span class="gris">{{ r.derniereSemaine }}</span>
        </button>
        <div v-if="ouverte === r.id" class="detail">
          <div class="titre">Pour {{ r.portions }} personnes</div>
          <ul>
            <li v-for="i in ingredients" :key="i.brut">{{ i.brut }}</li>
          </ul>
          <a :href="r.url" target="_blank" rel="noopener">Voir la recette sur HelloFresh ↗</a>
        </div>
      </div>
    </main>
  </div>
</template>

<style>
body { margin: 0; background: #111315; color: #e8e9ea; font: 14.5px/1.45 -apple-system, "Helvetica Neue", sans-serif; }
</style>

<style scoped>
header { display: flex; align-items: center; gap: 24px; padding: 18px 32px; background: #17191c; border-bottom: 1px solid #25282c; position: sticky; top: 0; }
.logo { font-weight: 800; font-size: 17px; letter-spacing: 2px; text-transform: uppercase; color: #ff5a36; }
.etat { flex: 1; color: #9aa1a8; }
.etat b { color: #ffb03a; margin-left: 8px; }
.erreur { color: #ff8a70; }
.btn { background: #ff5a36; color: #111; font-weight: 800; border: 0; border-radius: 8px; padding: 10px 16px; font-size: 14px; cursor: pointer; }
.btn:disabled { opacity: .45; cursor: default; }
main { max-width: 1100px; margin: 0 auto; padding: 28px 32px 60px; }
h1 { font-size: 24px; letter-spacing: -.4px; margin: 0 0 18px; }
h1 small { color: #7d848c; font-size: 16px; font-weight: 500; margin-left: 6px; }
.types { display: flex; gap: 8px; margin-bottom: 20px; flex-wrap: wrap; }
.type { padding: 7px 13px; border-radius: 6px; border: 1px solid #2a2e33; background: transparent; color: #9aa1a8; font-size: 14px; cursor: pointer; }
.type.on { background: #ff5a36; border-color: #ff5a36; color: #111; font-weight: 700; }
.vide { color: #7d848c; padding: 30px 0; }
.ligne { background: #17191c; border: 1px solid #25282c; border-radius: 10px; margin-bottom: 8px; }
.ligne.ouverte { border-color: #ff5a36; }
.resume { display: grid; grid-template-columns: 56px 1fr auto 110px 80px; align-items: center; gap: 14px; width: 100%; padding: 12px 16px; background: none; border: 0; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.minutes { font-weight: 800; font-size: 18px; color: #ff5a36; }
.minutes small { font-size: 11px; font-weight: 600; margin-left: 2px; color: #7d848c; }
.texte { min-width: 0; }
.nom { display: block; font-weight: 650; font-size: 15.5px; }
.sous { display: block; color: #7d848c; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.etiquettes { display: flex; gap: 6px; }
.etiquette { border: 1px solid #2a2e33; border-radius: 5px; padding: 2px 7px; font-size: 12px; color: #9aa1a8; white-space: nowrap; }
.gris { color: #9aa1a8; font-size: 13px; text-align: right; }
.detail { padding: 4px 16px 16px 86px; }
.titre { font-size: 11.5px; text-transform: uppercase; letter-spacing: 1.4px; color: #7d848c; margin-bottom: 6px; }
ul { margin: 0 0 12px; padding: 0; list-style: none; columns: 2; }
li { padding: 2px 0; }
a { color: #ff5a36; font-weight: 600; text-decoration: none; }
</style>
