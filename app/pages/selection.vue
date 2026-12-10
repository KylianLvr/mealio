<script setup lang="ts">
// Étape 2 : revoir ta sélection, retirer ce qui ne va pas, puis valider.
// Une fois validée, le site calcule les ingrédients et ouvre la liste de courses.
interface Carte { id: string, nom: string, sousTitre: string | null, image: string | null, minutes: number | null, etiquettes: string[], cout: number }
interface Choix {
  reglages: { budget: number, personnes: number, repas: number, doubles?: boolean }
  valide: boolean, total: number, totalUtilise: number, valeurRestes: number, reste: number, selection: Carte[]
}

const { data: choix, refresh } = await useFetch<Choix>('/api/choix', { key: 'choix' })
watch(useState('mealio-version'), () => refresh())
const parametres = useState('mealio-parametres', () => false)

const occupe = ref(false)
async function retirer(id: string) {
  occupe.value = true
  try {
    await $fetch('/api/semaine/retirer', { method: 'POST', body: { id } })
    await refresh()
  } finally {
    occupe.value = false
  }
}
async function valider() {
  occupe.value = true
  try {
    await $fetch('/api/semaine/valider', { method: 'POST', body: { valide: true } })
    await refresh()
    await navigateTo('/courses')
  } finally {
    occupe.value = false
  }
}

const ouverte = ref<string | null>(null)
const remplissage = computed(() => Math.min(100, ((choix.value?.total ?? 0) / Math.max(1, choix.value?.reglages.budget ?? 1)) * 100))
</script>

<template>
  <main>
    <h1>Ma sélection</h1>
    <p class="sous-titre">
      {{ choix?.selection.length ?? 0 }} recette{{ (choix?.selection.length ?? 0) > 1 ? 's' : '' }} pour
      {{ choix?.reglages.personnes }} personne{{ (choix?.reglages.personnes ?? 0) > 1 ? 's' : '' }}<template v-if="choix?.reglages.doubles">, chacune cuisinée pour 2 repas</template>
      <button class="lien modifier" @click="parametres = true">Modifier</button>
    </p>

    <div v-if="!choix?.selection.length" class="vide verre bloc">
      Ta sélection est vide. <NuxtLink to="/" class="lien">Choisir des recettes</NuxtLink>
    </div>

    <template v-else>
      <div class="barre verre">
        <div>
          <div class="montants">
            <b :class="{ rouge: choix.reste < 0 }">{{ euros(choix.total) }}</b>
            <span>à payer, sur {{ euros(choix.reglages.budget) }}</span>
          </div>
          <div class="jauge"><i :class="{ rouge: choix.reste < 0 }" :style="{ width: `${remplissage}%` }" /></div>
          <p class="detail-cout">
            Tu cuisines pour <b>{{ euros(choix.totalUtilise) }}</b> cette semaine ;
            <b>{{ euros(choix.valeurRestes) }}</b> resteront dans les paquets entamés : ce qui se garde (sauces, riz…, viande à congeler) ira au garde-manger après les courses.
            Les petites doses de condiments (une cuillère de mayo, une pincée d'épices) ne sont pas comptées : tu en as sans doute déjà.
          </p>
        </div>
        <div class="actions">
          <NuxtLink to="/" class="btn clair">+ Ajouter des recettes</NuxtLink>
          <button v-if="!choix.valide" class="btn" :disabled="occupe" @click="valider">Valider ma sélection →</button>
          <NuxtLink v-else to="/courses" class="btn">✓ Validée · Ma liste de courses →</NuxtLink>
        </div>
      </div>

      <TransitionGroup name="cartes" tag="div" class="grille">
        <article v-for="c in choix.selection" :key="c.id" class="carte">
          <div class="photo cliquable" @click="ouverte = c.id">
            <img v-if="photo(c.image)" :src="photo(c.image)!" :alt="c.nom" loading="lazy">
            <button class="retirer" :disabled="occupe" title="Retirer de ma sélection" @click.stop="retirer(c.id)">×</button>
          </div>
          <div class="corps">
            <h3 class="nom cliquable" @click="ouverte = c.id">{{ c.nom }}</h3>
            <span class="sous">{{ c.sousTitre }}</span>
            <div class="infos">
              <span>⏱ {{ c.minutes ?? '?' }} min</span>
              <span class="prix" title="Ce que la recette utilise vraiment ; le total compte les paquets entiers">≈ {{ euros(c.cout) }} utilisés</span>
              <span v-if="c.etiquettes[0]" class="etiquette">{{ c.etiquettes[0] }}</span>
            </div>
          </div>
        </article>
      </TransitionGroup>
    </template>

    <FicheRecette v-if="ouverte" :id="ouverte" :personnes="(choix?.reglages.personnes ?? 2) * (choix?.reglages.doubles ? 2 : 1)" @fermer="ouverte = null" />
  </main>
</template>

<style scoped>
.modifier { margin-left: 8px; font-size: 14px; }
.bloc { padding: 30px; text-align: center; }
.barre { display: flex; justify-content: space-between; align-items: center; gap: 20px; padding: 16px 20px; margin-bottom: 22px; }
.montants { display: flex; align-items: baseline; gap: 8px; }
.montants b { font-size: 28px; font-weight: 900; letter-spacing: -1px; color: var(--vert-fonce); }
.montants span { color: var(--texte-doux); }
.detail-cout { margin: 8px 0 0; font-size: 13.5px; color: var(--texte-doux); max-width: 520px; }
.detail-cout b { color: var(--texte); }
.jauge { width: 260px; height: 7px; background: var(--vert-clair); border-radius: 99px; overflow: hidden; margin-top: 8px; }
.jauge i { display: block; height: 100%; background: var(--vert); border-radius: 99px; transition: width .4s; }
.montants b.rouge { color: var(--rouge); }
.jauge i.rouge { background: var(--rouge-vif); }
.actions { display: flex; gap: 10px; flex-wrap: wrap; justify-content: flex-end; }
.actions a.btn { text-decoration: none; }
.cliquable { cursor: pointer; }
h3.cliquable:hover { color: var(--vert-fonce); }
.retirer { position: absolute; top: 10px; right: 10px; width: 38px; height: 38px; border-radius: 50%; border: 0; background: var(--pastille); font-size: 22px; line-height: 1; cursor: pointer; color: var(--texte-doux); box-shadow: var(--ombre); }
.retirer:hover { color: var(--rouge); }
.cartes-move { transition: transform .4s ease; }
.cartes-leave-active { transition: opacity .25s, transform .25s; position: absolute; }
.cartes-leave-to { opacity: 0; transform: scale(.92); }
</style>
