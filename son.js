/* La musique du site et les bruits du petit niveau. Fichiers fabriqués par Outils/sons_site.py
   Le ressort bat à 140 à la minute, multiplié par l'allure : la musique suit, hauteur comprise, comme dans le jeu */
const OnduloSon = (racine => () => {
  'use strict'
  const BPS = 140 / 60, BOUCLE = 64
  const AIR = [9, 9, 12, 9, 11, 11, 14, 11, 7, 7, 11, 7, 9, 12, 16, 12, 9, 9, 12, 9, 11, 11, 14, 17, 16, 16, 14, 12, 12, 7, 12, 12, 9, 9, 12, 9, 11, 11, 14, 11, 16, 16, 14, 11, 12, 12, 16, 19, 17, 17, 16, 14, 14, 11, 14, 17, 16, 16, 14, 12, 12, 7, 12, 12]
  // Fondamentale et quinte de l'accord de chaque mesure
  const ACCORDS = [[5, 12], [7, 14], [4, 11], [9, 16], [5, 12], [7, 14], [0, 7], [0, 7], [5, 12], [7, 14], [4, 11], [9, 16], [2, 9], [7, 14], [0, 7], [0, 7]]
  // Un bruit toutes les deux secondes dans bruits.mp3, les billes 5 à 13 en premier
  const PLACES = { pas: 9, heurt: 10, douce: 11, defaite: 12, victoire: 13 }
  let ctx = null, sortie = null, musique = null, bruits = null, dit = null, source = null, volume = null, note = null
  let joue = false, depart = 0, place = 0, vitesse = 1, lu = 0, coupe = false
  const demandes = {}
  // Sans choix enregistré, la musique est voulue, sauf sur une connexion en économie de données
  try { coupe = (localStorage.getItem('stairbop-son') ?? (navigator.connection?.saveData ? 'non' : 'oui')) === 'non' } catch { /* stockage refusé */ }
  const lire = async f => {
    const r = await fetch(f)
    if (!r.ok) throw new Error(f)
    return new OfflineAudioContext(1, 1, 44100).decodeAudioData(await r.arrayBuffer())
  }
  const demander = (nom, poser) => { demandes[nom] ??= lire(`${racine}son/${nom}.mp3`).then(poser).catch(e => { demandes[nom] = null; console.warn('Son indisponible :', e.message) }) }
  // Les bruits n'arrivent qu'avec le petit niveau
  function charger(niveau) {
    if (coupe) return
    demander('musique', m => { musique = m; fond() })
    if (niveau) demander('bruits', b => { bruits = b })
  }
  function ouvrir() {
    if (coupe || document.hidden) return
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext
      if (!C) return
      ctx = new C()
      sortie = ctx.createGain(); sortie.gain.value = .74; sortie.connect(ctx.destination)
      ctx.addEventListener('statechange', () => { fond(); dit?.() })
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {})
  }
  function bruit(n, force, hauteur = 1, dans = 0) {
    if (!ctx || !bruits || coupe) return null
    const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + dans
    s.buffer = bruits; s.playbackRate.value = hauteur; g.gain.value = force; s.connect(g).connect(sortie)
    s.start(t, n * 2, n === PLACES.victoire ? 3 : 1.98)
    return { s, g }
  }
  const bille = (d, force, v, dans) => { const i = Math.min(13, Math.max(5, Math.round((d + 9) / 3))); return bruit(i - 5, force, 2 ** ((d + 9 - 3 * i) / 12) * v, dans) }
  const phase = temps => ((Math.round(temps - depart) % BOUCLE) + BOUCLE) % BOUCLE
  function taire(duree) {
    if (!source) return
    const t = ctx.currentTime
    volume.gain.setValueAtTime(volume.gain.value, t); volume.gain.linearRampToValueAtTime(0, t + duree)
    source.stop(t + duree + .02); source = null
  }
  function lancer(t, ou, force, montee) {
    source = ctx.createBufferSource(); volume = ctx.createGain()
    source.buffer = musique; source.loop = true; source.loopEnd = BOUCLE / BPS
    volume.gain.setValueAtTime(0, t); volume.gain.linearRampToValueAtTime(force, t + montee)
    source.connect(volume).connect(sortie); source.start(t, ou / BPS)
  }
  // Musique d'ambiance, à vitesse normale. Pendant une descente, `suivre` la remplace à l'image d'après
  function fond(dans = 0) {
    if (source || coupe || !musique || !ctx || ctx.state !== 'running') return
    lancer(ctx.currentTime + dans, 0, .36, 1.2); place = -1e6
  }
  // Les navigateurs refusent le son avant un premier geste : on essaie à l'ouverture, puis à chaque clic, toucher ou touche
  const geste = e => { if (ctx?.state !== 'running' && !e.target.closest?.('.son')) { charger(); ouvrir() } }
  for (const nom of ['pointerup', 'click', 'keydown']) addEventListener(nom, geste, true)
  document.addEventListener('visibilitychange', () => { if (ctx) (document.hidden ? ctx.suspend() : coupe ? Promise.resolve() : ctx.resume()).catch(() => {}) })
  return {
    // Vrai quand le son sort vraiment : le bouton reste barré tant que le navigateur le bloque
    get actif() { return !coupe && ctx?.state === 'running' },
    set dit(f) { dit = f },
    charger,
    ambiance() { charger(); ouvrir() },
    couper(v) {
      coupe = v
      try { localStorage.setItem('stairbop-son', v ? 'non' : 'oui') } catch { /* stockage refusé */ }
      if (v) { if (ctx) taire(.08) } else { charger(joue); ouvrir(); fond() }
    },
    debut(temps) { charger(true); ouvrir(); if (ctx) taire(.05); joue = true; depart = Math.floor(temps) },
    // À chaque image : la musique reste calée sur les bonds, même si la page ralentit
    suivre(temps, v) {
      if (!joue || !ctx || !musique || coupe || ctx.state !== 'running') return
      const t = ctx.currentTime, voulu = temps - depart
      if (source) { place += (t - lu) * vitesse * BPS; if (Math.abs(voulu - place) > .5) taire(.05) }
      lu = t
      if (!source) {
        lancer(t, voulu % BOUCLE, .5, .04); place = voulu
      }
      vitesse = v * (1 + Math.min(.04, Math.max(-.04, (voulu - place) * .25)))
      source.playbackRate.value = vitesse
    },
    marche(temps, v) {
      if (note) { note.g.gain.setTargetAtTime(0, ctx.currentTime, .08); note.s.stop(ctx.currentTime + .4) }
      note = bille(AIR[phase(temps)], 1, v); bruit(PLACES.pas, .25)
    },
    anneau(temps, v) { bille(AIR[phase(temps)] + 12, .3, v, .012) },
    scie(temps, v) {
      const [bas, haut] = ACCORDS[phase(temps) >> 2]
      bruit(PLACES.heurt, .6, 2 ** ((haut - 7) / 12) * v); bruit(PLACES.heurt, .6, 2 ** ((bas - 7) / 12) * v, .1); bruit(PLACES.douce, .44)
    },
    fin(gagne) { if (!joue) return; joue = false; if (ctx) { taire(.6); if (gagne !== undefined) bruit(gagne ? PLACES.victoire : PLACES.defaite, .9, 1, .1); fond(gagne ? 3 : 1.8) } }
  }
})(document.currentScript.src.replace(/[^/]*$/, ''))
