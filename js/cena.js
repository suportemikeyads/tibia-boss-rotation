/* A arena: boss no tapete, os dois sócios batendo, lava em volta. Desenhada em pixels do jogo e ampliada 2x. */
const Cena = (() => {
  const E = 2, T = 32;
  const semMovimento = matchMedia('(prefers-reduced-motion: reduce)');
  const imgs = {};
  const img = src => imgs[src] || (imgs[src] = Object.assign(new Image(), { src: 'assets/' + src }));
  let cv, cx, caixa, W, H, boss, vida = 1, morto = 0, bau = 0, roupas = ['cavaleiro', 'mago'], fx = [], passo = [0, 0], visivel = true, quadro = 0, ultimo = 0, placa, barra, nomes = [];

  const pseudo = (x, y) => Math.abs((x * 73856093) ^ (y * 19349663)) % 97;
  function tile(x, y) {
    const ax = Math.abs(x), ay = Math.abs(y);
    if (ax > 5 || ay > 1) return pseudo(x, y) % 4;                    // lava
    if (ax === 5) return 4 + pseudo(x, y) % 4;                        // laje escura
    return 8 + pseudo(x, y) % 8;                                      // pedra clara
  }
  const tela = (tx, ty) => [Math.round(W / 2 - T / 2 + tx * T), Math.round(H / 2 - T / 2 + ty * T) + 8];
  /* Como no jogo: o quadro de 64px encosta no canto inferior direito do tile. */
  const cel = (im, sx, sy, tx, ty, dx = 0, dy = 0) => {
    if (!im.complete || !im.naturalWidth) return;
    const [x, y] = tela(tx, ty);
    cx.drawImage(im, sx, sy, 64, 64, x - T + dx, y - T + dy, 64, 64);
  };

  const longe = () => (W > 260 ? 2 : 1.8);   // no celular a arena é mais estreita

  function desenha(t) {
    if (!W) return;
    cx.clearRect(0, 0, W, H);
    const tiles = img('ui/tiles.png');
    const nx = Math.ceil(W / T / 2) + 1, ny = Math.ceil(H / T / 2) + 1;
    if (tiles.complete) for (let y = -ny; y <= ny; y++) for (let x = -nx; x <= nx; x++) { const [a, b] = tela(x, y); cx.drawImage(tiles, tile(x, y) * T, 0, T, T, a, b, T, T); }
    // Beirada da plataforma sobre a lava.
    const [ex, ey] = tela(-5, -1);
    cx.fillStyle = '#0b0706'; cx.fillRect(ex, ey - 2, T * 11, 2); cx.fillRect(ex, ey + T * 3, T * 11, 5); cx.fillRect(ex - 2, ey - 2, 2, T * 3 + 7); cx.fillRect(ex + T * 11, ey - 2, 2, T * 3 + 7);
    const tap = img('sprites/item/tapete.png');
    if (tap.complete) for (let y = 0; y <= 1; y++) for (const x of [-1, 0]) { const [a, b] = tela(x, y - 1); cx.drawImage(tap, a, b); }

    const base = img('ui/bds_fire_column_base.png'), fogo = img('ui/animation-fire-bowl.png');
    for (const s of [-1, 1]) {
      const [a, b] = tela(s * (W > 260 ? 4 : 2.7), -1);
      if (base.complete) cx.drawImage(base, a - 6, b - 6);
      if (fogo.complete) cx.drawImage(fogo, ((Math.floor(t / 90) + (s > 0 ? 4 : 0)) % 9) * 32, 0, 32, 48, a - 9, b - 40, 32, 48);
    }

    const bi = img('sprites/boss/' + boss.id + '.png');
    if (!morto) cel(bi, (Math.floor(t / 160) % boss.q) * 64, 0, 0, 0);
    else if (bau) {
      const q = Math.min(12, Math.floor((t - bau) / 110)), [a, b] = tela(0, 0), im = img('ui/animation-purchasecomplete-pressed.png');
      if (im.complete) cx.drawImage(im, (semMovimento.matches ? 12 : Math.max(0, q)) * 108, 0, 108, 108, a - 46, b - 62, 108, 108);
    }

    roupas.forEach((r, i) => {
      const o = SPRITES.outfits.find(x => x.id === r) || SPRITES.outfits[0], lado = i ? 1 : -1;
      const golpe = t - passo[i] < 260 ? Math.sin((t - passo[i]) / 260 * Math.PI) * -7 * lado : 0;
      const q = golpe ? 1 + Math.floor((t - passo[i]) / 65) % (o.q - 1) : 0;
      cel(img('sprites/outfit/' + o.id + '.png'), q * 64, (i ? 2 : 0) * 64, lado * longe(), 0, golpe);
    });

    fx = fx.filter(f => t - f.t < f.n * 70);
    for (const f of fx) if (t >= f.t) cel(img('fx/' + f.k + '.png'), Math.floor((t - f.t) / 70) * 64, 0, f.x, f.y, f.dx || 0, f.dy || 0);
  }

  const FX = { sangue: [1, 6], golpe: [4, 9], explosao: [7, 14], fogo: [16, 9], energia: [38, 11], magia: [11, 11] };
  function efeito(nome, x, y, atraso = 0) {
    if (semMovimento.matches) return;
    const [k, n] = FX[nome];
    fx.push({ k, n, x, y, t: performance.now() + atraso, dx: Math.random() * 12 - 6 | 0, dy: Math.random() * 12 - 12 | 0 });
  }
  function letreiro(txt, cor, tx = 0, ty = -1, longo) {
    const [a, b] = tela(tx, ty), el = document.createElement('span');
    el.className = 'dano ' + cor + (longo ? ' longo' : '');
    el.textContent = txt;
    el.style.left = (a + 8) * E + 'px'; el.style.top = Math.max(26, b * E) + 'px';
    caixa.append(el);
    setTimeout(() => el.remove(), longo ? 3800 : 900);
  }
  function atualizaPlaca() {
    placa.textContent = boss.nome;
    barra.parentElement.hidden = placa.hidden = !!morto;
    barra.style.transform = 'scaleX(' + Math.max(0, vida) + ')';
    const cor = vida > .6 ? '#00bc00' : vida > .3 ? '#c8c800' : '#c00000';
    barra.style.background = placa.style.color = cor;
  }
  function bate(i, dano) {
    if (morto) return;
    passo[i] = performance.now();
    efeito(['golpe', 'energia', 'fogo', 'magia'][(i * 1 + (Math.random() < .3 ? 2 : 0)) % 4], 0, 0, 120);
    vida -= dano / 3600;
    letreiro(String(dano), 'verm');
    if (vida <= 0) { morre(); setTimeout(() => volta(outroBoss()), 2600); }
    atualizaPlaca();
  }
  function morre() {
    morto = performance.now(); vida = 0;
    [0, 140, 280].forEach((d, i) => efeito('explosao', [0, -.4, .4][i], [0, -.3, 0][i], d));
    setTimeout(() => { bau = performance.now(); if (semMovimento.matches) desenha(bau); }, semMovimento.matches ? 0 : 420);
    atualizaPlaca();
  }
  function volta(b) { boss = b; vida = 1; morto = bau = 0; atualizaPlaca(); if (semMovimento.matches) espera(); }
  const outroBoss = () => { const l = SPRITES.bosses.filter(b => b !== boss); return l[Math.random() * l.length | 0]; };
  const bossDoDia = () => { let h = 7; for (const c of Util.hoje()) h = (h * 31 + c.charCodeAt(0)) >>> 0; return SPRITES.bosses[h % SPRITES.bosses.length]; };
  const espera = () => { desenha(0); Object.values(imgs).forEach(i => { if (!i.complete) i.onload = () => desenha(0); }); };

  function laco(t) {
    quadro = 0;
    if (!visivel || document.hidden || !cv.isConnected) return;
    if (t - ultimo > 40) { ultimo = t; desenha(t); }
    quadro = requestAnimationFrame(laco);
  }
  const anda = () => { if (!quadro && !semMovimento.matches) quadro = requestAnimationFrame(laco); };
  function mede() {
    const r = caixa.getBoundingClientRect();
    if (!r.width) return;
    cv.width = W = Math.ceil(r.width / E); cv.height = H = Math.ceil(r.height / E);
    cv.style.width = W * E + 'px'; cv.style.height = H * E + 'px';
    const [a, b] = tela(0, 0);
    placa.parentElement.style.left = (a + 6) * E + 'px'; placa.parentElement.style.top = Math.max(4, (b - 46) * E) + 'px';
    nomes.forEach((n, i) => { const [x, y] = tela(i ? longe() : -longe(), 0); n.style.left = (x + 8) * E + 'px'; n.style.top = (y - 15) * E + 'px'; });
    semMovimento.matches ? espera() : desenha(performance.now());
  }

  return {
    bossDoDia,
    monta(el) {
      caixa = el; cv = el.querySelector('canvas'); cx = cv.getContext('2d');
      placa = el.querySelector('.placa b'); barra = el.querySelector('.placa i'); nomes = [...el.querySelectorAll('.jogador')];
      boss = bossDoDia(); atualizaPlaca();
      new ResizeObserver(mede).observe(el);
      new IntersectionObserver(([e]) => { visivel = e.isIntersecting; anda(); }).observe(el);
      document.addEventListener('visibilitychange', anda);
      semMovimento.addEventListener('change', () => (semMovimento.matches ? espera() : anda()));
      setInterval(() => { if (visivel && !document.hidden && !semMovimento.matches && vida > .35) bate(Math.random() < .5 ? 0 : 1, 60 + Math.random() * 240 | 0); }, 2400);
      setInterval(() => { if (!morto && vida < 1) { vida = Math.min(1, vida + .1); atualizaPlaca(); } }, 3000);
    },
    acorda: anda,
    veste(r, ns) { roupas = r; nomes.forEach((n, i) => { n.textContent = ns[i] || ''; }); r.forEach(x => img('sprites/outfit/' + x + '.png')); if (cv && semMovimento.matches) espera(); },
    ataca() { if (semMovimento.matches) return; bate(0, 200 + Math.random() * 500 | 0); setTimeout(() => bate(1, 200 + Math.random() * 500 | 0), 160); },
    /* Rotação lançada: o boss morre e o baú mostra o saldo. */
    drop(b, texto, positivo) {
      volta(b || boss); img('sprites/boss/' + boss.id + '.png');
      passo = [performance.now(), performance.now() + 90];
      setTimeout(() => {
        morre(); letreiro(texto, positivo ? 'verde' : 'verm', 0, -1, true);
        if (!positivo) { efeito('sangue', -2, 0); efeito('sangue', 2, 0); }
        setTimeout(() => volta(bossDoDia()), 4600);
      }, 350);
    }
  };
})();
