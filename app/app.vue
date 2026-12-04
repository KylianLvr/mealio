<script setup lang="ts">
// Le cadre commun à tous les écrans : bandeau du haut, navigation et
// actualisation hebdomadaire (recettes HelloFresh, puis prix Aldi).
useHead({ title: 'Mealio', htmlAttrs: { lang: 'fr' } })

const { data: etat, refresh: relireEtat } = await useFetch('/api/reserve', { key: 'reserve' })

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
    await relireEtat()
    suivre()
  }, 2000)
}

// À l'ouverture du site : le serveur n'actualise que ce qui n'a pas encore été fait cette semaine.
onMounted(() => actualiser(false))
onBeforeUnmount(() => clearTimeout(minuteur))

const dernierPassage = computed(() => {
  const date = etat.value?.derniereActualisation
  return date ? new Date(date).toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' }) : null
})
</script>

<template>
  <div>
    <header class="bandeau">
      <div class="logo">Mealio</div>
      <nav>
        <NuxtLink to="/">Recettes</NuxtLink>
        <NuxtLink to="/ingredients">Ingrédients</NuxtLink>
      </nav>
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
            · {{ etat.prix.avecPrix }} prix Aldi
          </template>
        </template>
      </div>
      <button class="btn" :disabled="etat?.enCours" @click="actualiser(true)">
        Actualiser maintenant
      </button>
    </header>
    <NuxtPage />
  </div>
</template>

<style>
body { margin: 0; background: #111315; color: #e8e9ea; font: 14.5px/1.45 -apple-system, "Helvetica Neue", sans-serif; }
main { max-width: 1100px; margin: 0 auto; padding: 28px 32px 60px; }
h1 { font-size: 24px; letter-spacing: -.4px; margin: 0 0 18px; }
h1 small { color: #7d848c; font-size: 16px; font-weight: 500; margin-left: 6px; }
.btn { background: #ff5a36; color: #111; font-weight: 800; border: 0; border-radius: 8px; padding: 10px 16px; font-size: 14px; cursor: pointer; }
.btn:disabled { opacity: .45; cursor: default; }
.filtres { display: flex; gap: 8px; margin-bottom: 20px; flex-wrap: wrap; }
.filtre { padding: 7px 13px; border-radius: 6px; border: 1px solid #2a2e33; background: transparent; color: #9aa1a8; font: inherit; font-size: 14px; cursor: pointer; }
.filtre.on { background: #ff5a36; border-color: #ff5a36; color: #111; font-weight: 700; }
.vide { color: #7d848c; padding: 30px 0; }
.gris { color: #9aa1a8; font-size: 13px; }
</style>

<style scoped>
.bandeau { display: flex; align-items: center; gap: 24px; padding: 14px 32px; background: #17191c; border-bottom: 1px solid #25282c; position: sticky; top: 0; z-index: 1; }
.logo { font-weight: 800; font-size: 17px; letter-spacing: 2px; text-transform: uppercase; color: #ff5a36; }
nav { display: flex; gap: 4px; }
nav a { color: #9aa1a8; text-decoration: none; padding: 7px 12px; border-radius: 6px; font-weight: 600; }
nav a.router-link-exact-active { color: #e8e9ea; background: #25282c; }
.etat { flex: 1; color: #9aa1a8; text-align: right; }
.etat b { color: #ffb03a; margin-left: 8px; }
.erreur { color: #ff8a70; }
</style>
