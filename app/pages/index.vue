<script setup lang="ts">
// Écran de la réserve de recettes. Les réglages, le menu et la liste de
// courses viendront aux étapes suivantes.
type TypeRecette = 'rapide' | 'classique' | 'longue'

const TYPES: { cle: TypeRecette, nom: string, detail: string }[] = [
  { cle: 'rapide', nom: 'Rapides', detail: '20 min maximum' },
  { cle: 'classique', nom: 'Classiques', detail: '25 à 35 min' },
  { cle: 'longue', nom: 'Longues', detail: '40 min et plus' },
]

const { data: recettes, refresh: relireRecettes } = await useFetch('/api/recettes')

// L'état de l'actualisation est tenu par le cadre commun (app.vue) :
// pendant qu'elle avance, les nouvelles recettes apparaissent ici.
const { data: etat } = useNuxtData<{ enCours: boolean, faits: number, semaine: string | null }>('reserve')
watch(() => [etat.value?.enCours, etat.value?.faits], () => relireRecettes())

const typeChoisi = ref<TypeRecette | null>(null)
const visibles = computed(() => (recettes.value ?? []).filter((r) => !typeChoisi.value || r.type === typeChoisi.value))
const nombre = (type: TypeRecette) => (recettes.value ?? []).filter((r) => r.type === type).length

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
</script>

<template>
  <main>
    <h1>Recettes</h1>
    <p class="sous-titre">
      La réserve dans laquelle le site piochera ton menu de la semaine. Clique sur une recette pour voir ses ingrédients.
    </p>

    <div class="tuiles">
      <div class="verre tuile sombre">
        <div class="libelle">En réserve</div>
        <div class="valeur">{{ recettes?.length ?? 0 }}</div>
        <div class="note">Menu HelloFresh {{ etat?.semaine }}</div>
      </div>
      <div v-for="t in TYPES" :key="t.cle" class="verre tuile">
        <div class="libelle">{{ t.nom }}</div>
        <div class="valeur">{{ nombre(t.cle) }}</div>
        <div class="note">{{ t.detail }}</div>
      </div>
    </div>

    <div class="filtres">
      <button class="filtre" :class="{ on: typeChoisi === null }" @click="typeChoisi = null">
        Toutes
      </button>
      <button
        v-for="t in TYPES" :key="t.cle" class="filtre" :class="{ on: typeChoisi === t.cle }"
        @click="typeChoisi = t.cle"
      >
        {{ t.nom }}
      </button>
    </div>

    <p v-if="!visibles.length" class="vide">
      {{ etat?.enCours ? 'Les recettes arrivent au fur et à mesure…' : 'Aucune recette pour ce filtre.' }}
    </p>

    <div v-for="r in visibles" :key="r.id" class="verre ligne" :class="{ ouverte: ouverte === r.id }">
      <button class="resume" @click="basculer(r.id)">
        <span class="minutes">{{ r.minutes ?? '?' }}<small>min</small></span>
        <span class="texte">
          <span class="nom">{{ r.nom }}</span>
          <span class="sous">{{ r.sousTitre }}</span>
        </span>
        <span class="etiquettes">
          <span v-for="e in r.etiquettes.slice(0, 3)" :key="e" class="etiquette">{{ e }}</span>
        </span>
        <span class="gris droite">{{ r.nbIngredients }} ingrédients</span>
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
</template>

<style scoped>
.ligne { margin-bottom: 8px; transition: transform .15s, background .15s; }
.ligne:hover { transform: translateY(-1px); background: rgba(255, 255, 255, .09); }
.ligne.ouverte { background: var(--sombre); border-color: rgba(255, 90, 54, .6); }
.resume { display: grid; grid-template-columns: 62px 1fr auto 110px; align-items: center; gap: 14px; width: 100%; padding: 12px 18px; background: none; border: 0; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.minutes { font-weight: 800; font-size: 20px; letter-spacing: -.5px; color: var(--accent); }
.minutes small { font-size: 11px; font-weight: 500; margin-left: 3px; color: var(--texte-pale); }
.texte { min-width: 0; }
.nom { display: block; font-weight: 600; font-size: 15.5px; }
.sous { display: block; color: var(--texte-doux); font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.etiquettes { display: flex; gap: 6px; }
.etiquette { background: rgba(255, 255, 255, .07); border-radius: 999px; padding: 3px 10px; font-size: 12px; color: var(--texte-doux); white-space: nowrap; }
.droite { text-align: right; }
.detail { padding: 2px 18px 18px 94px; }
.titre { font-size: 11.5px; text-transform: uppercase; letter-spacing: 1.4px; color: var(--texte-pale); margin-bottom: 6px; }
ul { margin: 0 0 12px; padding: 0; list-style: none; columns: 2; }
li { padding: 2px 0; }
a { color: var(--accent); font-weight: 600; text-decoration: none; }
</style>
