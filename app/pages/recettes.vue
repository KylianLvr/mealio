<script setup lang="ts">
// Toutes les recettes de la réserve, en cartes photo. Un clic ouvre le détail :
// ingrédients et coût pour le nombre de personnes réglé dans ⚙.
type TypeRecette = 'rapide' | 'classique' | 'longue'
interface Recette {
  id: string, nom: string, sousTitre: string | null, image: string | null, url: string, minutes: number | null,
  type: TypeRecette, etiquettes: string[], portions: number | null, cout: { total: number }
}
interface Ligne { brut: string, cout: number | null, statut: string }

const FILTRES: { cle: TypeRecette | null, nom: string }[] = [
  { cle: null, nom: 'Toutes' },
  { cle: 'rapide', nom: 'Rapides' },
  { cle: 'classique', nom: 'Classiques' },
  { cle: 'longue', nom: 'Longues' },
]

const { data: semaine, refresh: relireSemaine } = await useFetch<{ reglages: { personnes: number } }>('/api/semaine', { key: 'recettes-semaine' })
const personnes = computed(() => semaine.value?.reglages.personnes ?? 2)
const { data: recettes, refresh } = await useFetch<Recette[]>('/api/recettes', { query: { personnes } })
watch(useState('mealio-version'), async () => { await relireSemaine(); await refresh() })

const filtre = ref<TypeRecette | null>(null)
const visibles = computed(() => (recettes.value ?? []).filter((r) => !filtre.value || r.type === filtre.value))

const ouverte = ref<Recette | null>(null)
const lignes = ref<Ligne[]>([])
async function ouvrir(r: Recette) {
  lignes.value = (await $fetch<{ lignes: Ligne[] }>(`/api/recettes/${r.id}`, { query: { personnes: personnes.value } })).lignes
  ouverte.value = r
}
</script>

<template>
  <main>
    <h1>Recettes</h1>
    <p class="sous-titre">{{ recettes?.length ?? 0 }} recettes HelloFresh, prix pour {{ personnes }} personne{{ personnes > 1 ? 's' : '' }}.</p>

    <div class="filtres">
      <button v-for="f in FILTRES" :key="f.nom" class="filtre" :class="{ on: filtre === f.cle }" @click="filtre = f.cle">
        {{ f.nom }}
      </button>
    </div>

    <div class="grille">
      <article v-for="r in visibles" :key="r.id" class="carte cliquable" @click="ouvrir(r)">
        <div class="photo">
          <img v-if="photo(r.image)" :src="photo(r.image)!" :alt="r.nom" loading="lazy">
        </div>
        <div class="corps">
          <h3 class="nom">{{ r.nom }}</h3>
          <span class="sous">{{ r.sousTitre }}</span>
          <div class="infos">
            <span>⏱ {{ r.minutes ?? '?' }} min</span>
            <span class="prix">≈ {{ euros(r.cout.total) }}</span>
            <span v-if="r.etiquettes[0]" class="etiquette">{{ r.etiquettes[0] }}</span>
          </div>
        </div>
      </article>
    </div>
    <p v-if="!visibles.length" class="vide">Aucune recette pour l'instant.</p>

    <div v-if="ouverte" class="voile" @click.self="ouverte = null">
      <section class="detail">
        <img v-if="photo(ouverte.image, 900)" :src="photo(ouverte.image, 900)!" :alt="ouverte.nom">
        <button class="croix" title="Fermer" @click="ouverte = null">×</button>
        <div class="texte">
          <h2>{{ ouverte.nom }}</h2>
          <p class="gris">{{ ouverte.sousTitre }}</p>
          <div class="infos">
            <span>⏱ {{ ouverte.minutes ?? '?' }} min</span>
            <span class="prix">≈ {{ euros(ouverte.cout.total) }} pour {{ personnes }}</span>
          </div>
          <ul>
            <li v-for="l in lignes" :key="l.brut">
              <span>{{ l.brut }}</span>
              <span v-if="l.statut === 'placard'" class="gris">placard</span>
              <span v-else class="gris">{{ l.cout === null ? '—' : euros(l.cout) }}</span>
            </li>
          </ul>
          <a :href="ouverte.url" target="_blank" rel="noopener" class="lien">La recette sur HelloFresh ↗</a>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.cliquable { cursor: pointer; }
.voile { position: fixed; inset: 0; z-index: 40; background: rgba(29, 42, 31, .35); backdrop-filter: blur(4px); display: grid; place-items: center; padding: 20px; }
.detail { position: relative; width: 620px; max-width: 100%; max-height: 90vh; overflow-y: auto; background: var(--carte); border-radius: 20px; box-shadow: 0 30px 80px rgba(0, 0, 0, .25); }
.detail img { width: 100%; aspect-ratio: 16 / 9; object-fit: cover; display: block; }
.croix { position: absolute; top: 12px; right: 12px; width: 38px; height: 38px; border-radius: 50%; border: 0; background: rgba(255, 255, 255, .92); font-size: 22px; cursor: pointer; }
.texte { padding: 20px 26px 26px; }
h2 { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -.5px; }
.texte > .gris { font-size: 15px; margin: 4px 0 10px; }
.infos { display: flex; gap: 16px; color: var(--texte-doux); }
.prix { color: var(--orange); font-weight: 800; }
ul { list-style: none; padding: 0; margin: 16px 0; }
li { display: flex; justify-content: space-between; padding: 7px 0; border-bottom: 1px solid var(--bord); }
</style>
