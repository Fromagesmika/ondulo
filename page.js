const id = n => document.getElementById(n)
const calme = matchMedia('(prefers-reduced-motion: reduce)').matches
// même règle que --u dans style.css : tout grandit sur les écrans larges
const echelle = () => Math.max(1, Math.min(innerWidth / 1820, innerHeight / 900))
const { floor, min, max } = Math
const borne = (v, a, b) => min(b, max(a, v))
// Les pages traduites chargent mots-xx.js avant ce fichier : T cherche la traduction d'un texte français et remplit ses {0}, {1}
const LANGUE = document.documentElement.lang
const T = (fr, ...valeurs) => (globalThis.MOTS?.[fr] ?? fr).replace(/\{(\d)\}/g, (_, i) => valeurs[i])
const nombre = n => n.toLocaleString(LANGUE)

const CHAPITRES = ["L'éveil", 'Les vergers', 'Terres sauvages', "L'horizon"]
const MONDES = [
  ['Guimauve', 'Les premières marches', '#ffa9c6'], ['Menthe', 'Canons et trampolines', '#7fe0bf'], ['Lagon', 'Attention, ça glisse', '#45cfe0'],
  ['Coucher', 'Le vent se lève', '#b9a2ff'], ['Nuit', 'Passe par les portails', '#6c63e8'], ['Cerise', "Les marches s'effondrent", '#ff6f7d'],
  ['Citron', 'Choisis ton chemin', '#ffd447'], ['Aurore', 'Tout à la fois', '#4fdca8'], ['Pêche', 'Un sentier très étroit', '#ffb08a'],
  ['Banquise', 'La glace craque', '#5fc8f5'], ['Orage', "Le vent change d'avis", '#ffd23f'], ['Jungle', 'De rebond en rebond', '#5cc95a'],
  ['Volcan', 'La ronde des scies', '#ff6a3d'], ['Lavande', 'Tapis contraires', '#b79bff'], ['Minuit', "D'un portail à l'autre", '#2fc7e8'],
  ['Récif', 'Les ponts flottants', '#ff8e72'], ['Caramel', "Deux portes d'affilée", '#d98a4b'], ['Cosmos', 'Le couloir de scies', '#ff5fa8'],
  ['Sakura', 'Les marches dansent', '#ffa6c6'], ['Prisme', 'Tous les mondes réunis', '#ff7a7a']
]

// Le menu se range quand on descend et revient dès qu'on remonte
const menu = id('menu'), burger = menu.querySelector('.burger'), liensMenu = [...id('liens').querySelectorAll('a[href^="#"]')]
let hautAvant = scrollY, tenu = 0
menu.classList.toggle('haut', hautAvant < innerHeight * .5)
const ouvrir = oui => {
  menu.classList.toggle('ouvert', oui)
  burger.setAttribute('aria-expanded', oui)
  burger.setAttribute('aria-label', oui ? T('Fermer le menu') : T('Ouvrir le menu'))
}
burger.addEventListener('click', () => ouvrir(!menu.classList.contains('ouvert')))
const langues = menu.querySelector('.langue')
addEventListener('keydown', e => { if (e.key === 'Escape') { ouvrir(false); langues.open = false } })
document.addEventListener('click', e => { if (!langues.contains(e.target)) langues.open = false })
document.addEventListener('click', e => { if (!menu.contains(e.target) || e.target.closest('.liens a')) ouvrir(false) })
addEventListener('scroll', () => {
  const y = scrollY
  menu.classList.toggle('haut', y < innerHeight * .5)
  if (performance.now() < tenu) return void (hautAvant = y)
  if (Math.abs(y - hautAvant) < 6) return
  menu.classList.toggle('range', y > hautAvant && y > 160)
  hautAvant = y
}, { passive: true })
// La pastille du menu suit la section lue, ou le lien cliqué le temps du trajet
const curseur = menu.querySelector('.curseur')
function placer(a) {
  if (!curseur) return
  if (!a || !a.offsetWidth) return curseur.classList.remove('la')
  curseur.classList.toggle('pose', !curseur.classList.contains('la'))
  curseur.style.setProperty('--x', a.offsetLeft + 'px')
  curseur.style.setProperty('--l', a.offsetWidth + 'px')
  curseur.getBoundingClientRect()
  curseur.classList.remove('pose')
  curseur.classList.add('la')
}
const lienLu = () => menu.querySelector('.liens a[aria-current]')
const lues = new IntersectionObserver(l => {
  l.forEach(e => {
    const a = liensMenu.find(x => x.hash === '#' + e.target.id)
    if (!a) return
    if (e.isIntersecting) a.setAttribute('aria-current', 'true')
    else a.removeAttribute('aria-current')
  })
  if (performance.now() >= tenu) placer(lienLu())
}, { rootMargin: '-45% 0px -54% 0px' })
addEventListener('resize', () => placer(lienLu()))
document.fonts.ready.then(() => placer(lienLu()))
menu.addEventListener('click', e => {
  const a = e.target.closest('a')
  if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return
  // le menu reste en place le temps de l'animation, au lieu de se ranger avec la descente
  tenu = performance.now() + 1500
  setTimeout(() => placer(lienLu()), 1550)
  if (!a.closest('.liens')) return
  placer(a)
  a.classList.remove('bond')
  a.getBoundingClientRect()
  a.classList.add('bond')
})
menu.addEventListener('animationend', e => { if (e.animationName === 'bond') e.target.closest('a').classList.remove('bond') })
document.querySelectorAll('main section').forEach(s => lues.observe(s))

// Un volet couvre l'écran quand le menu saute plusieurs sections
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]'), but = a && document.querySelector(a.getAttribute('href'))
  if (!but || calme || !document.startViewTransition || e.ctrlKey || e.metaKey || e.shiftKey) return
  if (Math.abs(but.getBoundingClientRect().top) < innerHeight * 1.5) return
  e.preventDefault()
  document.startViewTransition(() => { history.pushState(null, '', a.hash); but.scrollIntoView({ behavior: 'instant' }) })
})

// Les 20 mondes : une tête de lecture les allume l'un après l'autre
id('fonds').innerHTML = MONDES.map((_, i) => `<i style="background-image:url(img/fond-${i}.webp)"></i>`).join('')
id('chapitres').innerHTML = CHAPITRES.map((nom, c) => `<div><h3>${T(nom)} <small>${T('niveaux')} ${c * 50 + 1} ${T('à')} ${c * 50 + 50}</small></h3><div class="rail"><div class="escalier">${
  MONDES.slice(c * 5, c * 5 + 5).map(([monde, , teinte], i) => `<button type="button" data-i="${c * 5 + i}" style="--i:${i};--c:${teinte}" aria-label="${T('Voir le monde')} ${T(monde)}"><img src="img/monde-${c * 5 + i}.webp" width="400" height="711" alt="" loading="lazy"><span class="marche"></span><span class="nom">${T(monde)}</span></button>`).join('')
}</div></div></div>`).join('')
const hublot = id('hublot'), cadreMonde = hublot.querySelector('.cadre'), plaque = hublot.querySelector('.plaque')
const boutonsMonde = [...document.querySelectorAll('#chapitres button')], fondsMonde = [...id('fonds').children]
let monde = -1, patience = 0
function allumer(i) {
  if (i === monde) return
  monde = i
  const [nom, texte, teinte] = MONDES[i]
  boutonsMonde.forEach((b, k) => b.classList.toggle('la', k === i))
  fondsMonde.forEach((f, k) => f.classList.toggle('la', k === i))
  const img = new Image(400, 711)
  img.alt = ''
  img.src = `img/monde-${i}.webp`
  cadreMonde.append(img)
  const montrer = () => {
    if (i !== monde) return img.remove()
    hublot.style.setProperty('--c', teinte)
    cadreMonde.querySelectorAll('.la').forEach(v => { v.classList.remove('la'); setTimeout(() => v.remove(), 600) })
    img.getBoundingClientRect()
    img.classList.add('la')
    plaque.children[0].textContent = T(nom)
    plaque.children[1].textContent = `${T('Monde')} ${i + 1}, ${LANGUE === 'de' ? T(texte) : T(texte).replace(/^./, c => c.toLowerCase())}`
  }
  img.decode().then(montrer, montrer)
}
allumer(0)
boutonsMonde.forEach((b, i) => {
  b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { patience = 5; allumer(i) } })
  b.addEventListener('focus', () => { patience = 5; allumer(i) })
  b.addEventListener('click', () => { patience = 5; allumer(i) })
})
let mondesVus = false
new IntersectionObserver(l => { mondesVus = l.at(-1).isIntersecting }, { threshold: .15 }).observe(id('mondes'))
if (!calme) setInterval(() => {
  if (!mondesVus || document.hidden) return
  if (patience > 0) patience--
  else allumer((monde + 1) % MONDES.length)
}, 1500)

// La collection
const origine = r => r.p === 0 ? T('Avec toi dès le départ')
  : r.p ? `<img src="img/piece.webp" alt="">${nombre(r.p)} ${T('pièces en boutique')}` : r.g ? `<img src="img/gemme.webp" alt="">${r.g} ${T('gemmes en boutique')}`
  : r.m < 100 ? `<img src="img/etoile-or.webp" alt="">${T('Les 30 étoiles du monde {0}', T(MONDES[r.m][0]))}` : r.m < 200 ? T('Termine le chapitre « {0} »', T(CHAPITRES[r.m - 100]))
  : r.m < 210 ? T('Descends 1 200 marches pendant son week-end') : r.m < 220 ? T('Cadeau du jour {0} du calendrier', r.m === 210 ? 15 : 30) : T("Complète l'album")
const FILTRES = [
  [T('Tous'), '', () => true], [T('Pièces'), 'piece', r => r.p !== undefined && r.p !== null && r.m === undefined && !r.g], [T('Gemmes'), 'gemme', r => !!r.g],
  [T('Mondes'), 'etoile-or', r => r.m < 200], [T('Événements'), 'coffre-1', r => r.m >= 200]
]
const grille = id('grille'), filtres = id('filtres'), grand = id('grand'), vue = id('vue')
let vitrine = null, pris = 0
grille.innerHTML = RESSORTS.map((r, i) => `<button type="button" data-i="${i}" aria-pressed="${!i}" aria-label="${T(r.n)}" title="${T(r.n)}"><img src="img/r-${r.c}-p.webp" width="200" height="168" alt="" loading="lazy"></button>`).join('')
filtres.innerHTML = FILTRES.map(([nom, image, garde], i) => `<button type="button" data-f="${i}" aria-pressed="${!i}">${image ? `<img src="img/${image}.webp" alt="">` : ''}${nom} ${RESSORTS.filter(garde).length}</button>`).join('')
function choisir(i) {
  const r = RESSORTS[pris = i]
  for (const b of grille.children) b.setAttribute('aria-pressed', +b.dataset.i === i)
  grand.src = `img/r-${r.c}-p.webp`
  const net = new Image()
  net.onload = () => { if (pris === i) grand.src = net.src }
  net.src = `img/r-${r.c}.webp`
  if (vitrine) vitrine.choisir(r)
  id('nom').textContent = T(r.n)
  id('origine').innerHTML = origine(r)
  vue.classList.remove('saute'); void vue.offsetWidth; vue.classList.add('saute')
}
grille.addEventListener('click', e => { const b = e.target.closest('button'); if (b) choisir(+b.dataset.i) })
filtres.addEventListener('click', e => {
  const b = e.target.closest('button')
  if (!b) return
  for (const f of filtres.children) f.setAttribute('aria-pressed', f === b)
  const garde = FILTRES[+b.dataset.f][2], vus = []
  for (const v of grille.children) { v.hidden = !garde(RESSORTS[+v.dataset.i]); if (!v.hidden) vus.push(v) }
  if (!calme) vus.forEach((v, k) => v.animate([{ scale: '.6', opacity: 0 }, { scale: '1.06', opacity: 1, offset: .7 }, { scale: '1' }], { duration: 320, delay: min(k, 24) * 14, fill: 'backwards' }))
  if (vus.length) choisir(+vus[0].dataset.i)
})

// Les badges de Vertige : le curseur montre lesquels un record débloque
const BADGES = [['Bronze', 50, 2], ['Argent', 100, 3], ['Or', 200, 5], ['Rubis', 350, 8], ['Saphir', 500, 12], ['Émeraude', 700, 18], ['Diamant', 1000, 30]]
const rang = i => `<img src="img/badge-${i + 1}.webp" width="384" height="384" alt="" loading="lazy">`
id('paliers').innerHTML = BADGES.map(([nom, marches, gemmes], i) => `<li data-i="${i}">${rang(i)}<span>${T(nom)}</span><span>${nombre(marches)}</span><span class="gain"><img src="img/gemme.webp" alt="${T('gemmes')}">${gemmes}</span></li>`).reverse().join('')
id('badges').innerHTML = BADGES.map(([nom, marches], i) => `<li data-i="${i}" style="--i:${i}">${rang(i)}<div class="bloc">${T(nom)}<small>${nombre(marches)}</small></div></li>`).join('')
const record = id('record'), rangs = [...document.querySelectorAll('#paliers li, #badges li')]
function classer() {
  const m = +record.value, eus = BADGES.filter(b => b[1] <= m).length, suivant = BADGES[eus]
  id('marches-record').textContent = T('{0} marches', nombre(m))
  rangs.forEach(l => { l.classList.toggle('eu', +l.dataset.i < eus); l.classList.toggle('haut', +l.dataset.i === eus - 1) })
  id('reste').textContent = suivant ? T('Encore {0} marches pour le badge {1} et ses {2} gemmes', nombre(suivant[1] - m), T(suivant[0]), suivant[2]) : m < 1500 ? T("Les sept badges sont à toi, il reste {0} marches avant le bas de l'escalier", nombre(1500 - m)) : T("Tu as atteint le bas de l'escalier")
}
record.addEventListener('input', classer)
classer()

// La roue du site tourne pour de faux : rien à gagner ici
const roue = id('roue')
const PARTS = [[150], [0, 1], [300], [500], [0, 2], [200], [1000], [0, 3]] // les huit parts de Roue.cs, dans le sens des aiguilles
let tours = 0
id('tourner').addEventListener('click', e => {
  const bouton = e.currentTarget
  bouton.disabled = true
  tours += 4 + floor(Math.random() * 8) / 8
  roue.style.rotate = `${tours}turn`
  setTimeout(() => {
    const [pieces, gemmes] = PARTS[(8 - tours * 8 % 8) % 8]
    id('gain').innerHTML = `<span class="gain"><img src="img/${pieces ? 'piece' : 'gemme'}.webp" alt="">${pieces ? T('{0} pièces dans le jeu', nombre(pieces)) : gemmes > 1 ? T('{0} gemmes dans le jeu', gemmes) : T('1 gemme dans le jeu')}</span>`
    bouton.disabled = false
    bouton.textContent = T('Encore un essai')
  }, calme ? 0 : 3050)
})

// Le coffre du calendrier s'ouvre et se referme tant qu'on le voit
const coffre = id('coffre')
let coffreVu = false
new IntersectionObserver(l => { coffreVu = l.at(-1).isIntersecting }, { threshold: .4 }).observe(coffre)
if (!calme) setInterval(() => { if (coffreVu && !document.hidden) coffre.classList.toggle('ouvre') }, 1700)

// Une présentation par langue sur YouTube, l'anglaise pour les langues qui n'ont pas la leur
// Rien n'est chargé de là-bas avant le clic sur l'image
const PRESENTATIONS = { fr: 'vUC0nRDaU1s', en: 'WkDRLIwXwts', es: 'GpdeGnzBXzA' }
id('toile').querySelector('button').addEventListener('click', e => {
  const cadre = document.createElement('iframe')
  cadre.src = `https://www.youtube-nocookie.com/embed/${PRESENTATIONS[LANGUE] || PRESENTATIONS.en}?autoplay=1&rel=0&hl=${LANGUE}`
  cadre.title = T('Présentation de Stairbop en vidéo')
  cadre.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture'
  cadre.allowFullscreen = true
  cadre.referrerPolicy = 'strict-origin-when-cross-origin'
  e.currentTarget.replaceWith(cadre)
  cadre.focus()
})

// Les trois réseaux : ressort, code, nom, adresse, texte, action, logo
const RESEAUX = [
  ['or', 'discord', 'Discord', 'https://discord.gg/qhQeKA4CQc', T('Signale un bug, propose une idée, montre ton record'), T('Rejoindre le serveur'),
    '<svg viewBox="0 2.8 24 18.4" aria-hidden="true"><path fill="#5865f2" d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z"/></svg>'],
  ['corail', 'youtube', 'YouTube', 'https://www.youtube.com/@stairbop', T('Les vidéos du jeu'), T('Voir la chaîne'),
    '<svg viewBox="0 3.5 24 17" aria-hidden="true"><path fill="red" d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814z"/><path fill="#fff" d="M9.545 15.568V8.432L15.818 12z"/></svg>'],
  ['neon', 'tiktok', 'TikTok', 'https://www.tiktok.com/@playondulo', T('Des parties en vidéo courte'), T('Voir le compte'),
    '<svg viewBox="1 -1 22 26" aria-hidden="true"><path fill="#25f4ee" transform="translate(-.9 -.7)" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/><path fill="#fe2c55" transform="translate(.9 .7)" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/><path fill="#fff" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></svg>']
]
id('reseaux').innerHTML = RESEAUX.map(([ressort, code, nom, lien, texte, action, logo], i) => `<a class="${code}" href="${lien}" style="--i:${i}" target="_blank" rel="noopener"><img src="img/r-${ressort}.webp" width="512" height="430" loading="lazy" alt="">${logo}<h3>${nom}</h3><p>${texte}</p><span>${action}</span></a>`).join('')

// Entre deux sections, un escalier aux couleurs de la suivante, descendu une fois vers la droite, une fois vers la gauche
const PASSAGES = [
  ['jouer', 'ocean'], ['mondes', 'arcenciel'], ['album', 'menthe'], ['vertige', 'corail'], ['jour', 'neon'], ['videos', 'or'], ['suivre', 'flamme']
]
const TEINTES = {
  mondes: ['#ffc9de', '#b9e6ff', '#e6f7ff'], album: ['#b9e6ff', '#ffd9e6', '#fff1f6'], vertige: ['#ffd9e6', '#1b1238', '#6a58e0'], jour: ['#1b1238', '#ffe39a', '#ffffff'],
  jouer: ['linear-gradient(90deg, #9d8bff 25%, #4fc3ff 0 50%, #3fdcc0 0 75%, #8be36a 0)', '#fff6e6', '#ffffff'], videos: ['#ffe39a', '#4a2fb8', '#6a58e0'], suivre: ['#3a2494', '#37a9ff', '#a8dcff']
}
const passages = PASSAGES.map(([suite, code], i) => {
  const cadre = document.createElement('div'), n = innerWidth > 1180 ? 12 : innerWidth > 860 ? 9 : 5, [avant, apres, dessus] = TEINTES[suite]
  cadre.className = i % 2 ? 'passage inverse' : 'passage'
  cadre.setAttribute('aria-hidden', 'true')
  cadre.style.cssText = `--n:${n};--avant:${avant};--apres:${apres};--dessus:${dessus}`
  cadre.innerHTML = Array.from({ length: n }, (_, k) => `<i style="--k:${k}"></i>`).join('')
  id(suite).before(cadre)
  return { cadre, n, peau: RESSORTS.find(r => r.c === code) }
})

// Clips : ils se chargent et tournent seulement à l'écran
const clips = new IntersectionObserver(l => l.forEach(({ target: v, isIntersecting }) => {
  if (!isIntersecting) return v.pause()
  if (!v.getAttribute('src')) v.src = v.dataset.src
  if (calme) v.controls = true
  // un défilement rapide interrompt la lecture (AbortError) : les commandes ne servent que si le navigateur la refuse
  else v.play().catch(e => { if (e.name === 'NotAllowedError') v.controls = true })
}), { threshold: .25 })
document.querySelectorAll('video[data-src]').forEach(v => clips.observe(v))

let niveau = null
if (!calme) {
  const essayer = f => { try { return f() } catch (e) { console.warn('3D indisponible :', e.message); return null } }
  const toile = id('descente'), indice = id('indice')
  essayer(() => Ondulo3D.escalier(id('haut'), toile, {
    peau: RESSORTS[0],
    place() {
      const l = toile.clientWidth, h = toile.clientHeight
      return l > 860 ? { px: min(h * .17, l * .085), cx: l * .7, cy: h * .55 } : { px: min(l * .2, h * .108), cx: l * .5, cy: h * .55 }
    },
    compteur: n => { indice.textContent = n > 1 ? T('{0} anneaux attrapés', n) : T('1 anneau attrapé') }
  }))

  const veille = new IntersectionObserver(l => {
    if (!l.some(e => e.isIntersecting)) return
    veille.disconnect()
    vitrine = essayer(() => Ondulo3D.vitrine(vue, id('vitrine'), RESSORTS[pris]))
  }, { rootMargin: '500px' })
  veille.observe(vue)

  // Le petit niveau : créé à l'approche, il se joue sans rien installer
  const essai = id('essai'), scene = id('niveau'), son = OnduloSon(), muets = document.querySelectorAll('.son')
  const direSon = () => {
    for (const b of muets) {
      b.setAttribute('aria-pressed', !son.actif)
      b.setAttribute('aria-label', son.actif ? T('Couper le son') : T('Remettre le son'))
    }
  }
  for (const b of muets) {
    b.addEventListener('pointerdown', e => e.stopPropagation())
    b.addEventListener('click', () => { son.couper(son.actif); direSon(); b.blur() })
  }
  son.dit = direSon
  direSon()
  // la musique attend que la page soit affichée
  const ambiance = () => setTimeout(son.ambiance, 300)
  document.readyState === 'complete' ? ambiance() : addEventListener('load', ambiance)
  scene.addEventListener('webglcontextlost', () => { son.fin(); essai.hidden = true })
  essai.hidden = false
  const creer = () => {
    if (niveau || essai.hidden) return
    niveau = essayer(() => Ondulo3D.escalier(essai, scene, {
      peau: RESSORTS[0],
      son,
      place() {
        const l = scene.clientWidth, h = scene.clientHeight
        return { px: min(l * .2, h * .125), cx: l * .5, cy: h * .42 }
      },
      jeu({ fin, spires, anneaux, total, marche, longueur }) {
        id('essai-spires').textContent = T('{0} spires', spires)
        id('essai-anneaux').textContent = `${anneaux} / ${total}`
        id('essai-avance').style.width = `${marche / longueur * 100}%`
        if (!fin) return
        essai.classList.remove('joue')
        id('essai-titre').textContent = fin === 'gagne' ? T('Tu es en bas') : T('Le ressort est trop court')
        id('essai-texte').textContent = fin === 'gagne' ? T('{0} anneaux sur {1}. Le jeu complet a 200 niveaux', anneaux, total) : T('Les scies t\'ont arrêté à la marche {0} sur {1}', marche, longueur)
        id('essai-jouer').textContent = T('Rejouer')
        id('essai-suite').hidden = false
      }
    }))
    if (!niveau) essai.hidden = true
    else if (!navigator.connection?.saveData) son.charger(true)
  }
  const approche = new IntersectionObserver(l => {
    if (!l.some(e => e.isIntersecting)) return
    approche.disconnect()
    // au premier moment libre, pour ne pas couper le défilement
    window.requestIdleCallback ? requestIdleCallback(creer, { timeout: 600 }) : setTimeout(creer, 60)
  }, { rootMargin: '900px' })
  approche.observe(essai)
  id('essai-jouer').addEventListener('click', () => { creer(); if (niveau) { essai.classList.add('joue'); id('essai-jouer').blur(); niveau.jouer() } })

  const poser = (cadre, peau, mesure) => {
    const t = document.createElement('canvas')
    t.setAttribute('aria-hidden', 'true')
    cadre.append(t)
    return { cadre, toile: t, peau, mesure: () => mesure(cadre, t) }
  }
  // le ressort commence sa descente quand l'escalier entre par le bas et la finit avant que le haut sorte de l'écran
  const liste = passages.map(({ cadre, n, peau }) => poser(cadre, peau, (c, t) => {
    const b = c.getBoundingClientRect(), i = c.firstChild
    return {
      n, large: b.width / n, haut: c.children[1].offsetTop - i.offsetTop, marge: t.clientHeight - c.clientHeight + i.offsetTop,
      px: min(b.width / n / 1.35, (t.clientHeight - c.clientHeight + i.offsetTop) / 3.3),
      part: borne((innerHeight * .95 - b.top) / (innerHeight * .62), 0, 1)
    }
  }))
  const marches = id('marches')
  let survol = -1
  ;[...marches.children].forEach((m, i) => {
    m.addEventListener('pointerenter', () => { survol = i })
    m.addEventListener('pointerleave', () => { survol = -1 })
  })
  if (innerWidth > 940) liste.push(poser(marches, RESSORTS[0], (c, t) => {
    const b = c.getBoundingClientRect(), pas = survol < 0 ? borne(floor((innerHeight * .8 - b.top) / (innerHeight * .13)), 0, 3) : survol
    return { n: 4, large: b.width / 4, haut: c.children[1].offsetTop - c.children[0].offsetTop, marge: t.clientHeight - c.clientHeight, dessus: 20 * echelle(), px: min(100 * echelle(), b.width * .075), part: (pas + 1.5) / 5.999 }
  }))
  essayer(() => Ondulo3D.passages(liste, {
    touche({ cadre }, k) {
      const i = cadre.children[k]
      if (i && i.tagName !== 'CANVAS') i.animate([{ translate: '0 0' }, { translate: '0 7px', offset: .25 }, { translate: '0 -2px', offset: .6 }, { translate: '0 0' }], { duration: 380 })
    }
  }))

  // Les blocs arrivent en rebond, les uns après les autres
  const RESSORT = CSS.supports('transition-timing-function', 'linear(0, 1)') ? 'linear(0, .42 10%, .95 20%, 1.13 29%, 1.06 40%, .97 54%, 1.01 70%, 1)' : 'ease-out'
  const arrivent = new IntersectionObserver(l => l.filter(e => e.isIntersecting).forEach(({ target: v }, i) => {
    arrivent.unobserve(v)
    v.style.opacity = ''
    const saut = v.matches('h2, .intro') ? 16 : 54
    v.animate([{ translate: `0 ${saut}px`, scale: saut > 20 ? '.92' : '1', opacity: 0 }, { opacity: 1, offset: .3 }, { translate: '0 0', scale: '1', opacity: 1 }], { duration: 850, delay: i * 80, easing: RESSORT, fill: 'backwards' })
  }), { rootMargin: '0px 0px -8% 0px' })
  document.querySelectorAll('main h2, main .intro, .etapes li, .hublot, .tableau, .badges li, .lot, .duo, .toile, .appel .faits li, .bobines, .reseaux a, .retour').forEach(v => {
    if (v.getBoundingClientRect().top > innerHeight) v.style.opacity = 0
    arrivent.observe(v)
  })

  const rails = new IntersectionObserver(l => l.forEach(({ target: r, isIntersecting }) => {
    if (!isIntersecting) return
    rails.unobserve(r)
    r.classList.add('pose')
    r.classList.remove('attend')
    setTimeout(() => r.classList.remove('pose'), 1200)
  }), { threshold: .35 })
  document.querySelectorAll('.rail').forEach(r => { r.classList.add('attend'); rails.observe(r) })

  // Décors en profondeur et écrans penchés vers la souris
  const decors = [...document.querySelectorAll('.decor')], penches = [...document.querySelectorAll('.etapes .ecran')]
  let souris = null, prevu = false
  const suivre = () => {
    prevu = false
    // toutes les mesures d'abord, les écritures ensuite : une seule mise en page par image
    const cadres = decors.map(d => d.getBoundingClientRect()), ecrans = penches.map(v => v.getBoundingClientRect())
    for (const [i, d] of decors.entries()) {
      const b = cadres[i]
      if (b.bottom > -200 && b.top < innerHeight + 200) d.style.setProperty('--p', borne((b.top + b.height / 2 - innerHeight / 2) / (innerHeight / 2 + b.height / 2), -1, 1).toFixed(3))
    }
    for (const [i, v] of penches.entries()) {
      const b = ecrans[i]
      if (b.bottom < 0 || b.top > innerHeight) continue
      const x = souris ? (souris.x - b.left - b.width / 2) / innerWidth : 0, y = ((souris ? souris.y : innerHeight / 2) - b.top - b.height / 2) / innerHeight
      v.style.setProperty('--ry', `${(borne(x, -1, 1) * 15).toFixed(2)}deg`)
      v.style.setProperty('--rx', `${(borne(-y, -1, 1) * 9).toFixed(2)}deg`)
    }
  }
  const prevoir = () => { if (!prevu) { prevu = true; requestAnimationFrame(suivre) } }
  addEventListener('scroll', prevoir, { passive: true })
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { souris = { x: e.clientX, y: e.clientY }; prevoir() } }, { passive: true })
  suivre()
}
