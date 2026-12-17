/* Telas e interação. Sem framework: cada tela é uma função que devolve HTML a partir de `D`. */
(() => {
  const { gold, kk, tc, reais, comSinal, classe, esc } = Util;
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const calmo = matchMedia('(prefers-reduced-motion: reduce)'), largo = matchMedia('(min-width: 900px)');
  const TIPOS = ['TC', 'Planilhado', 'Parcela do char', 'Outro'], CAIXA = 'Caixa do char';

  let D = null;            // últimos dados lidos
  let erro = null;         // última falha de leitura
  let velho = false;       // D veio do cache e ainda não foi confirmado
  let carregando = false;
  let jaContou = false;    // os números só contam na primeira carga
  let hist = { aba: 'dia', filtro: '30' };

  /* ---------- Pedaços de HTML ---------- */
  const bossHTML = b => `<span class="boss" style="background-image:url(assets/sprites/boss/${b.id}.png);background-position:${b.dx}px ${b.dy}px"></span>`;
  const slot = arq => `<span class="slot"><img src="assets/sprites/item/${arq}.png" alt=""></span>`;
  const valor = (v, f = kk) => `<b class="${classe(v)}">${comSinal(f, v)}</b>`;
  const tcSpan = v => `<span class="tc">${tc(v)}</span>`;
  const osso = l => `<span class="osso" style="--l:${l}em"></span>`;
  const janela = (titulo, corpo, classes = '') => `<section class="janela ${classes}"><h2>${titulo}</h2><div class="corpo">${corpo}</div></section>`;
  const icTC = '<img src="assets/sprites/item/tc.png" alt="" width="32" height="32">';
  const vazio = (titulo, txt, botao) => `<div class="vazio"><div class="podio" aria-hidden="true">${bossHTML(Cena.bossDoDia())}</div><strong>${titulo}</strong><p>${txt}</p>${botao || ''}</div>`;
  const roupas = () => { const r = Dados.le('roupas', ['cavaleiro', 'mago']); return r.length === 2 ? r : ['cavaleiro', 'mago']; };
  const avatar = (roupa, attrs) => `<button type="button" class="avatar" ${attrs}><span style="background-image:url(assets/sprites/outfit/${roupa}.png)"></span></button>`;
  const ordem = (a, b) => (a.data === b.data ? b.linha - a.linha : (a.data || '') < (b.data || '') ? 1 : -1);

  function itemRotacao(r, comData) {
    const { bosses, obs } = Util.separaObs(r.obs);
    const nome = bosses.length ? bosses[0].nome + (bosses.length > 1 ? ` +${bosses.length - 1}` : '') : 'Rotação';
    return `<li class="item poco"><span class="slot">${bosses.length ? bossHTML(bosses[0]) : '<img src="assets/sprites/item/gold.png" alt="">'}</span>
      <div><strong title="${esc(bosses.map(b => b.nome).join(', '))}">${esc(nome)}</strong>
      <p>${comData ? Util.nomeDia(r.data).split(',')[0] + ', ' : ''}${gold(r.profit)} de loot, ${gold(r.supplies + r.outros)} de gasto</p>${obs ? `<p>${esc(obs)}</p>` : ''}</div>
      <b class="${classe(r.saldo / Util.KK)}">${comSinal(kk, r.saldo / Util.KK)}<small>${tc(paraTC(r.saldo / Util.KK, D.config.precoTC))}</small></b></li>`;
  }
  const itemPagamento = (p, comData) => `<li class="item poco">${slot({ TC: 'tc', Planilhado: 'parchment', 'Parcela do char': 'crown' }[p.tipo] || 'pouch')}
      <div><strong>${esc(p.descricao || p.tipo || 'Pagamento')}</strong>
      <p><span class="tag t${Math.max(0, TIPOS.indexOf(p.tipo)) || (p.tipo === 'TC' ? 0 : 3)}">${esc(p.tipo || 'Sem tipo')}</span> ${esc(p.pagoPor || 'sem pagador')}${comData ? ', ' + Util.ddmm(p.data) : ''}</p>${p.obs ? `<p>${esc(p.obs)}</p>` : ''}</div>
      <b>${reais(p.valor)}<small>${kk(p.valor / D.config.cotacao)}</small></b></li>`;

  /* Barras em SVG: verde acima de zero, vermelho abaixo. Cada barra é focável e abre a dica. */
  function grafico(itens, rotulo) {
    const W = 340, H = 132, base = 16, n = itens.length, larg = Math.min(44, W / n);
    const max = Math.max(0, ...itens.map(i => i.v)) || (itens.some(i => i.v < 0) ? 0 : 1), min = Math.min(0, ...itens.map(i => i.v)), faixa = (max - min) || 1;
    const y = v => 6 + (max - v) / faixa * (H - base - 12), x0 = (W - larg * n) / 2;
    const salto = Math.ceil(n / 7);
    return `<div class="grafico poco"><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="${rotulo}">
      ${itens.map((i, k) => {
        const x = x0 + k * larg, a = Math.min(y(i.v), y(0)), h = Math.abs(y(i.v) - y(0));
        return `<g class="barra" tabindex="0" role="img" aria-label="${esc(i.dica.replace('|', ': '))}" data-dica="${esc(i.dica)}" data-x="${(x + larg / 2) / W * 100}">
          <rect class="alvo" x="${x}" y="0" width="${larg}" height="${H - base}"/>
          ${i.v ? `<rect class="${i.v > 0 ? 'v' : 'n'}" x="${x + larg * .16}" y="${a}" width="${larg * .68}" height="${Math.max(2, h)}"/>` : ''}
          ${(n - 1 - k) % salto === 0 ? `<text x="${x + larg / 2}" y="${H - 2}">${i.r}</text>` : ''}</g>`;
      }).join('')}
      <line class="eixo" x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}"/></svg><div class="dica" hidden></div></div>`;
  }
  function mostraDica(ev) {
    const b = ev.target.closest?.('.barra');
    $$('.dica').forEach(d => { if (!b || !d.parentElement.contains(b)) d.hidden = true; });
    if (!b) return;
    const d = $('.dica', b.closest('.grafico')), [t, v] = b.dataset.dica.split('|');
    d.innerHTML = `${esc(t)}<br><strong>${esc(v)}</strong>`; d.hidden = false;
    d.style.left = Math.min(78, Math.max(22, +b.dataset.x)) + '%';
  }

  /* ---------- Início ---------- */
  function telaInicio() {
    if (!D) return erro ? painelErro() : esqueleto();
    const { totais: t, socios, dias, meses } = D.calculo, hoje = Util.hoje();
    const dia = dias.find(d => d.chave === hoje), lucroHoje = dia ? dia.saldo : 0, varia = dia ? dia.liquido : 0;
    const jogados = new Set(dias.filter(d => d.rotacoes).map(d => d.chave));
    let seq = 0, c = jogados.has(hoje) ? hoje : Util.somaDias(hoje, -1);
    while (jogados.has(c)) { seq++; c = Util.somaDias(c, -1); }
    const melhor = (meses.find(m => m.chave === hoje.slice(0, 7)) || {}).melhorDia;
    const quinze = Array.from({ length: 14 }, (_, i) => Util.somaDias(hoje, i - 13)).map(k => {
      const d = dias.find(x => x.chave === k); const v = d ? d.saldo : 0;
      return { v, r: k.slice(8), dica: `${Util.nomeDia(k)}|${d && d.rotacoes ? comSinal(kk, v) : 'sem rotação'}` };
    });
    const ultimas = [...D.rotacoes].sort(ordem).slice(0, 5);
    const linha = (ic, nome, v, v2) => `<div class="poco">${slot(ic)}<dt>${nome}</dt><dd>${v}<span class="tc">${v2}</span></dd></div>`;

    return `
    <section class="janela heroi toda"><h2>Resultado líquido</h2><div class="corpo">
      <p class="heroi-n ${classe(t.liquido)}" data-conta="${t.liquido}" data-f="kk">${kk(t.liquido)}</p>
      <p class="heroi-tc tc">${icTC}<span data-conta="${t.liquidoTC}" data-f="tc">${tc(t.liquidoTC)}</span></p>
      <p class="varia ${classe(varia)}">${classe(varia) === 'zero' ? 'Sem mudança desde ontem' : `<i class="tri" aria-hidden="true"></i>${comSinal(kk, varia)} desde ontem`}</p>
    </div></section>
    ${janela('Contas do char', `<dl class="contas">
      ${linha('pouch', 'Lucro de hoje', valor(lucroHoje), tc(paraTC(lucroHoje, D.config.precoTC)))}
      ${linha('gold', 'Lucro no jogo', valor(t.lucroJogo), tc(t.lucroJogoTC))}
      ${linha('tcs', 'Pagamentos do char', `<b>${kk(t.pagamentos)}</b>`, tc(t.pagamentosTC))}</dl>`)}
    ${janela('Ainda a receber', `<div class="socios">${socios.map((s, i) => `<div class="socio poco">
        ${avatar(roupas()[i] || 'nobre', `data-roupa="${i}" aria-label="Trocar a roupa de ${esc(s.nome)}"`)}
        <h3>${esc(s.nome)}</h3><b class="${classe(s.receber)}">${kk(s.receber)}</b><span class="tc">${icTC}${tc(s.receberTC)}</span></div>`).join('')}</div>
      <p class="nota">Metade do líquido mais o que cada um pagou do bolso. TC arredondado para baixo, de 25 em 25.</p>`)}
    ${janela('Últimos 14 dias', grafico(quinze, 'Saldo por dia nos últimos 14 dias'))}
    ${janela('Marcos', `<div class="marcos">
        <div class="marco poco">${slot('tocha')}<div><b>${seq} ${seq === 1 ? 'dia' : 'dias'}</b>${seq === 1 ? 'lançando' : 'seguidos lançando'}</div></div>
        <div class="marco poco">${slot('crown')}<div>${melhor ? `<b class="${classe(melhor.saldo)}">${comSinal(kk, melhor.saldo)}</b>melhor do mês, ${Util.ddmm(melhor.data)}` : '<b>Nenhum</b>melhor dia neste mês'}</div></div></div>
        <p class="nota">1 TC = ${gold(D.config.precoTC)}k de gold. 1 KK = ${reais(D.config.cotacao)}.</p>`)}
    <section class="janela toda"><h2>Últimas rotações</h2><div class="corpo">${ultimas.length
      ? `<ul class="lista">${ultimas.map(r => itemRotacao(r, true)).join('')}</ul>`
      : vazio('Nenhuma rotação ainda', 'O boss está esperando. Lance a primeira!', '<a class="bt verde" href="#lancar">Lançar rotação</a>')}</div></section>`;
  }

  const esqueleto = () => `<section class="janela heroi toda" aria-busy="true"><h2>Resultado líquido</h2><div class="corpo"><p class="heroi-n">${osso(5)}</p><p class="heroi-tc">${osso(5)}</p></div></section>
    ${janela('Contas do char', `<dl class="contas">${[1, 2, 3].map(() => `<div class="poco"><span class="slot"></span><dt>${osso(8)}</dt><dd><b>${osso(5)}</b></dd></div>`).join('')}</dl>`)}
    ${janela('Ainda a receber', `<div class="socios">${[1, 2].map(() => `<div class="socio poco"><span class="avatar"></span><h3>${osso(4)}</h3><b>${osso(5)}</b></div>`).join('')}</div>`)}`;
  const painelErro = () => `<section class="janela toda"><h2>Não deu para carregar</h2><div class="corpo"><p>${esc(erro.message)}</p><div class="dupla"><button type="button" class="bt verde" data-acao="tentar">Tentar de novo</button><button type="button" class="bt" data-acao="opcoes">Ver conexão</button></div></div></section>`;

  function contaNumeros(el) {
    if (jaContou || calmo.matches || !D || document.hidden) { jaContou = jaContou || !!D; return; }
    jaContou = true;
    $$('[data-conta]', el).forEach(n => {
      const fim = +n.dataset.conta, f = { kk, tc }[n.dataset.f], ini = performance.now();
      (function passo(t) { const p = Math.min(1, Math.max(0, (t - ini) / 600)); n.textContent = f(p === 1 ? fim : fim * (1 - (1 - p) ** 3)); if (p < 1) requestAnimationFrame(passo); })(ini);
    });
  }

  /* ---------- Histórico ---------- */
  const linhasNumeros = (g, extra = '') => `<dl class="numeros">
    <div><dt>Profit</dt><dd>${kk(g.profit)}</dd></div><div><dt>Supplies</dt><dd>${kk(g.supplies)}</dd></div>
    <div><dt>Outros</dt><dd>${kk(g.outros)}</dd></div><div><dt>Pagamentos</dt><dd>${kk(g.pagamentos)}</dd></div>${extra}</dl>`;

  function telaHistorico() {
    const abas = `<div class="abas" role="tablist">${[['dia', 'Por dia'], ['mes', 'Por mês']].map(([k, n]) => `<button type="button" role="tab" class="bt" data-aba="${k}" aria-selected="${hist.aba === k}">${n}</button>`).join('')}</div>`;
    if (!D) return janela('Histórico', abas) + (erro ? painelErro() : esqueleto());
    if (hist.aba === 'mes') {
      const ms = D.calculo.meses;
      if (!ms.length) return janela('Histórico', abas + vazio('Nenhum mês para mostrar', 'O resumo aparece depois da primeira rotação.'));
      const g = [...ms].slice(0, 12).reverse().map(m => ({ v: m.liquido, r: Util.nomeMes(m.chave, true), dica: `${Util.nomeMes(m.chave)}|${comSinal(kk, m.liquido)} líquido` }));
      return janela('Histórico', abas + '<p class="nota" style="margin:0 0 6px">Resultado líquido por mês</p>' + grafico(g, 'Resultado líquido por mês')) + ms.map(m => `<section class="janela dia"><h2>${Util.nomeMes(m.chave)}</h2>
        ${linhasNumeros(m, `<div><dt>Saldo no jogo</dt><dd class="${classe(m.saldo)}">${comSinal(kk, m.saldo)}</dd></div>
        <div><dt>Líquido</dt><dd class="${classe(m.liquido)}">${comSinal(kk, m.liquido)}</dd></div>
        <div><dt>Dias jogados</dt><dd>${m.diasJogados}</dd></div><div><dt>Média por dia</dt><dd class="${classe(m.mediaDia)}">${comSinal(kk, m.mediaDia)}</dd></div>
        ${m.melhorDia ? `<div><dt>Melhor dia (${Util.ddmm(m.melhorDia.data)})</dt><dd class="${classe(m.melhorDia.saldo)}">${comSinal(kk, m.melhorDia.saldo)}</dd></div>` : ''}
        <div><dt>Metade de cada</dt><dd class="tc">${tc(m.metadeTC)}</dd></div>`)}</section>`).join('');
    }
    const hoje = Util.hoje();
    const de = { 7: Util.somaDias(hoje, -6), 30: Util.somaDias(hoje, -29), mes: hoje.slice(0, 7) + '-01', tudo: '' }[hist.filtro];
    const dias = D.calculo.dias.filter(d => d.chave >= de);
    const filtros = `<div class="filtros" role="group" aria-label="Período">${[['7', '7 dias'], ['30', '30 dias'], ['mes', 'Mês atual'], ['tudo', 'Tudo']].map(([k, n]) => `<button type="button" class="bt" data-filtro="${k}" aria-pressed="${hist.filtro === k}">${n}</button>`).join('')}</div>`;
    const soma = dias.reduce((a, d) => a + d.saldo, 0);
    const resumo = dias.length ? `<p class="nota">${dias.filter(d => d.rotacoes).length} dias jogados, saldo de <b class="${classe(soma)}">${comSinal(kk, soma)}</b> no período.</p>` : '';
    return janela('Histórico', abas + filtros + resumo + (dias.length ? '' : vazio('Nada neste período', 'Escolha um período maior ou lance uma rotação.', '<a class="bt verde" href="#lancar">Lançar rotação</a>')))
      + dias.map(d => `<details class="janela dia"><summary><h3>${Util.nomeDia(d.chave)}</h3><div><b class="${classe(d.saldo)}">${d.rotacoes ? comSinal(kk, d.saldo) : 'Só pagamento'}</b>${d.rotacoes ? tcSpan(d.saldoTC) : `<span>${kk(d.pagamentos)}</span>`}</div><i class="seta" aria-hidden="true"></i></summary>
        ${linhasNumeros(d)}<ul class="lista">${D.rotacoes.filter(r => r.data === d.chave).sort(ordem).map(r => itemRotacao(r)).join('')}${D.pagamentos.filter(p => p.data === d.chave).sort(ordem).map(p => itemPagamento(p)).join('')}</ul></details>`).join('');
  }

  /* ---------- Pagamentos ---------- */
  function telaPagamentos() {
    if (!D) return erro ? painelErro() : esqueleto();
    const t = D.calculo.totais, l = [...D.pagamentos].sort(ordem);
    return janela('Pagamentos do char', `<dl class="totais"><div class="poco"><dt>em reais</dt><dd>${reais(t.pagamentosRS)}</dd></div><div class="poco"><dt>em gold</dt><dd>${kk(t.pagamentos)}</dd></div><div class="poco"><dt>em Tibia Coins</dt><dd class="tc">${tc(t.pagamentosTC)}</dd></div></dl>
      <button type="button" class="bt verde grande" data-acao="novo-pagamento">Novo pagamento</button>`)
      + janela('Lançados', l.length ? `<ul class="lista">${l.map(p => itemPagamento(p, true)).join('')}</ul>`
        : vazio('Nenhum pagamento ainda', 'Registre aqui TC, planilhado, parcela do char e outros gastos em reais.'));
  }

  /* ---------- Desenho geral ---------- */
  const TELAS = { inicio: telaInicio, historico: telaHistorico, pagamentos: telaPagamentos };
  const rota = () => { const h = location.hash.slice(1); return ['inicio', 'lancar', 'historico', 'pagamentos'].includes(h) ? h : 'inicio'; };

  function desenha(entrada) {
    const r = rota();
    document.body.dataset.rota = r;
    $$('.tela').forEach(s => { s.hidden = s.id !== 'tela-' + r; });
    $$('.menu a').forEach(a => (a.hash === '#' + r ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    if (TELAS[r]) {
      const el = $('#v-' + r), abertos = $$('details[open] h3', el).map(h => h.textContent);
      el.innerHTML = TELAS[r]();
      $$('details', el).forEach(d => { if (abertos.includes($('h3', d).textContent)) d.open = true; });
      if (entrada) { el.classList.add('entra'); setTimeout(() => el.classList.remove('entra'), 400); }
      if (r === 'inicio') contaNumeros(el);
    }
    const vaga = $(r === 'lancar' ? '#vaga-lancar' : '#vaga-inicio'), f = $('#form-rot');
    if (f && f.parentElement !== vaga) vaga.append(f);
    if (D) { Cena.veste(roupas(), D.config.socios); montaChipsPagador(); }
    Form.previa();
    Cena.acorda();
    sinal(); avisos();
  }

  function sinal() {
    const b = $('#sinc'), m = Dados.modo();
    const hora = D && new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date(D.atualizadoEm));
    const [estado, txt] = m === 'local' ? ['local', 'Só neste aparelho'] : carregando ? ['sinc', 'Sincronizando']
      : erro ? ['off', ['SEM_INTERNET', 'API_FORA'].includes(erro.codigo) ? 'Offline' : 'Com erro'] : ['ok', 'Atualizado às ' + (hora || '--:--')];
    if (b.dataset.estado !== estado || $('span', b).textContent !== txt) { b.dataset.estado = estado; $('span', b).textContent = txt; }
  }
  function avisos() {
    const a = [];
    const q = D && new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(D.atualizadoEm));
    if (erro && D) a.push(`<p><strong>${velho ? 'Dados desatualizados.' : 'Não atualizou.'}</strong> ${esc(erro.message)} Mostrando o que foi salvo em ${q}.</p><button type="button" class="bt" data-acao="${/TOKEN/.test(erro.codigo) ? 'opcoes' : 'tentar'}">${/TOKEN/.test(erro.codigo) ? 'Trocar token' : 'Tentar de novo'}</button>`);
    if (Dados.modo() === 'local' && D && D.rotacoes.length + D.pagamentos.length) a.push('<p>Tudo está salvo só neste aparelho. Conecte a planilha para dividir com seu sócio.</p><button type="button" class="bt" data-acao="opcoes">Conectar</button>');
    if (D && D.avisos.length) a.push(`<p><strong>Confira a planilha:</strong> ${esc(D.avisos.slice(0, 3).join(' '))}${D.avisos.length > 3 ? ` E mais ${D.avisos.length - 3}.` : ''}</p>`);
    const html = a.map(x => `<div class="janela aviso">${x}</div>`).join('');
    if ($('#avisos').innerHTML !== html) $('#avisos').innerHTML = html;
  }

  async function atualiza() {
    if (carregando || !Dados.modo()) return;
    carregando = true; sinal();
    const antes = JSON.stringify(D && [D.rotacoes, D.pagamentos, D.config]), tinha = !!D, tinhaErro = !!erro;
    try { D = await Dados.ler(); erro = null; velho = false; } catch (e) { erro = e; }
    carregando = false;
    if (!tinha || tinhaErro || erro || JSON.stringify([D.rotacoes, D.pagamentos, D.config]) !== antes) desenha(!tinha); else { sinal(); avisos(); }
  }

  /* ---------- Mensagens e confirmação ---------- */
  function toast(txt, cor = '', desfaz) {
    const el = document.createElement('div');
    el.className = 'toast janela';
    el.innerHTML = `<p class="${cor}">${esc(txt)}</p>${desfaz ? '<button type="button" class="bt">Desfazer</button><i class="tempo"></i>' : ''}`;
    $('#toasts').replaceChildren(el);
    const some = setTimeout(() => el.remove(), desfaz ? 10000 : 4000);
    if (desfaz) $('button', el).onclick = async ev => {
      clearTimeout(some); ev.target.disabled = true; ev.target.setAttribute('aria-busy', 'true'); $('.tempo', el).remove();
      try { D = await Dados.desfazer(desfaz); erro = null; desenha(); toast('Lançamento desfeito.'); } catch (e) { toast(e.message, 'neg'); }
    };
  }
  function confirma(titulo, txt, sim) {
    const d = $('#d-confirma');
    $('#d-co-t').textContent = titulo; $('#d-co-x').textContent = txt; $('#d-co-s').textContent = sim;
    d.showModal();
    return new Promise(ok => {
      let r = false;
      $('#d-co-s').onclick = () => { r = true; d.close(); };
      $('#d-co-n').onclick = () => d.close();
      d.onclose = () => ok(r);
    });
  }
  const ocupado = (b, sim) => { b.disabled = sim; sim ? b.setAttribute('aria-busy', 'true') : b.removeAttribute('aria-busy'); };
  /* O mesmo conteúdo reenviado usa o mesmo id (a API não duplica); se a pessoa mudou algo, é outro lançamento. */
  const idDe = (nome, dados) => {
    const marca = JSON.stringify(dados), g = Dados.le('id-' + nome, null);
    if (g && g.marca === marca) return g.id;
    const id = Util.novoId(); Dados.grava('id-' + nome, { marca, id }); return id;
  };
  const soltaId = nome => Dados.grava('id-' + nome, null);

  /* ---------- Formulário de rotação ---------- */
  const Form = (() => {
    let f, bosses = [];
    const inp = k => $('#r-' + k, f), CAMPOS = ['profit', 'supplies', 'outros'];
    const nums = () => Object.fromEntries(CAMPOS.map(k => [k, Util.lerGold(inp(k).value)]));
    const rascunho = () => Dados.grava('rascunho', { data: inp('data').value, dia: Util.hoje(), ...Object.fromEntries([...CAMPOS, 'obs'].map(k => [k, inp(k).value])), bosses });

    function listaBosses() {
      const uso = {};
      (D ? D.rotacoes : []).forEach(r => Util.separaObs(r.obs).bosses.forEach(b => { uso[b.id] = (uso[b.id] || 0) + 1; }));
      const l = [...SPRITES.bosses].sort((a, b) => (uso[b.id] || 0) - (uso[a.id] || 0));
      $('#r-bosses', f).innerHTML = l.map(b => `<button type="button" class="boss-op" data-boss="${b.id}" aria-pressed="${bosses.includes(b.id)}" title="${esc(b.nome)}">${bossHTML(b)}<em>${esc(b.nome)}</em></button>`).join('');
    }
    function previa() {
      if (!f) return;
      const v = nums();
      CAMPOS.forEach(k => {
        const c = inp(k).closest('.campo'), l = $('.lido', c), x = v[k];
        if (c.classList.contains('falta') && x === null) return;
        c.classList.toggle('falta', Number.isNaN(x));
        l.innerHTML = x === null ? '' : Number.isNaN(x) ? 'Não entendi. Use 3500000, 3.500.000, 3,5kk ou 350k.'
          : x > 0 && x < 1000 ? `= ${gold(x)} gold. <button type="button" data-un="kk">Era ${gold(x)} kk?</button>` : `= ${kk(x / Util.KK)} (${gold(x)} gold)`;
      });
      $$('[data-dia]', f).forEach(b => b.setAttribute('aria-pressed', inp('data').value === Util.somaDias(Util.hoje(), +b.dataset.dia)));
      const s = (v.profit || 0) - (v.supplies || 0) - (v.outros || 0), tem = CAMPOS.some(k => v[k]);
      const preco = D ? D.config.precoTC : 0;
      $('#r-previa', f).innerHTML = tem ? `<span class="so-largo">Saldo da rotação</span><b class="${classe(s / Util.KK)}">${comSinal(kk, s / Util.KK)}</b><span>${gold(s)} gold${preco ? `, <span class="tc">${tc(paraTC(s / Util.KK, preco))}</span>` : ''}</span>` : '<span>O saldo aparece aqui enquanto você digita.</span>';
    }
    const unidade = (el, un) => { const t = el.value.trim().replace(/k+$/i, ''); el.value = t ? t + un : ''; el.focus(); el.dispatchEvent(new Event('input', { bubbles: true })); };
    function cola(txt) {
      const a = Util.lerAnalyser(txt);
      if (!a) return false;
      if (a.loot !== null) inp('profit').value = gold(a.loot);
      if (a.supplies !== null) inp('supplies').value = gold(a.supplies);
      previa(); rascunho(); toast('Loot e supplies preenchidos.');
      return true;
    }
    async function envia(ev) {
      ev.preventDefault();
      const v = nums(), falta = k => { const c = inp(k).closest('.campo'); c.classList.add('falta'); return c; };
      const ruins = CAMPOS.filter(k => Number.isNaN(v[k]));
      for (const k of ['profit', 'supplies']) if (v[k] === null) { $('.lido', falta(k)).textContent = k === 'profit' ? 'Quanto rendeu? Se não dropou nada, digite 0.' : 'Quanto gastou? Se não gastou, digite 0.'; ruins.push(k); }
      if (ruins.length) { if (ruins.includes('outros')) $('#r-mais', f).open = true; inp(ruins[0]).focus(); return; }
      if (!inp('data').value) { inp('data').focus(); return; }
      if (inp('data').value > Util.hoje()) { toast('A data está no futuro. Confira antes de lançar.', 'neg'); inp('data').focus(); return; }
      if (v.profit + v.supplies + (v.outros || 0) === 0) { $('.lido', falta('profit')).textContent = 'Preencha o profit ou os supplies.'; inp('profit').focus(); return; }
      const saldo = v.profit - v.supplies - (v.outros || 0);
      if (saldo < 0 && !await confirma('Saldo negativo, confirma?', `Esta rotação vai ficar em ${kk(saldo / Util.KK)}.`, 'Lançar assim')) return;

      const escolhidos = bosses.map(id => SPRITES.bosses.find(b => b.id === id));
      const dados = { data: inp('data').value, profit: v.profit, supplies: v.supplies, outros: v.outros || 0, obs: Util.juntaObs(escolhidos.map(b => b.nome), inp('obs').value) };
      const id = idDe('rotacao', dados), b = $('#r-enviar', f);
      $('#r-erro', f).textContent = ''; ocupado(b, true);
      try {
        D = await Dados.lancar('rotacao', id, dados); erro = null; velho = false; soltaId('rotacao');
        limpa();
        if (!largo.matches && rota() !== 'inicio') location.hash = '#inicio'; else desenha();
        scrollTo({ top: 0, behavior: calmo.matches ? 'auto' : 'smooth' });
        const txt = comSinal(kk, saldo / Util.KK);
        Cena.drop(escolhidos[0], txt, saldo >= 0);
        navigator.vibrate?.(30);
        toast('Rotação lançada: ' + txt, saldo >= 0 ? 'pos' : 'neg', id);
      } catch (e) { $('#r-erro', f).textContent = e.message + ' O que você digitou continua aqui.'; }
      ocupado(b, false);
    }
    function limpa() { [...CAMPOS, 'obs'].forEach(k => { inp(k).value = ''; }); inp('data').value = Util.hoje(); bosses = []; $('#r-mais', f).open = false; $$('.falta', f).forEach(c => c.classList.remove('falta')); Dados.grava('rascunho', null); listaBosses(); previa(); }

    return {
      previa, listaBosses,
      monta() {
        $('#vaga-inicio').append($('#t-form').content.cloneNode(true));
        f = $('#form-rot'); inp('data').value = Util.hoje();
        const r = Dados.le('rascunho', null);
        if (r) {
          [...CAMPOS, 'obs'].forEach(k => { inp(k).value = r[k] || ''; });
          if (r.data && (r.data !== r.dia || r.dia === Util.hoje())) inp('data').value = r.data;
          bosses = (r.bosses || []).filter(id => SPRITES.bosses.some(b => b.id === id));
          if (r.outros || r.obs) $('#r-mais', f).open = true;
        }
        listaBosses();
        f.addEventListener('submit', envia);
        f.addEventListener('input', ev => { ev.target.closest('.campo')?.classList.remove('falta'); $('#r-erro', f).textContent = ''; previa(); rascunho(); });
        f.addEventListener('paste', ev => { if (cola(ev.clipboardData.getData('text'))) ev.preventDefault(); });
        f.addEventListener('click', async ev => {
          const b = ev.target.closest('button'); if (!b) return;
          if (b.dataset.un) unidade($('input', b.closest('.campo')), b.dataset.un);
          if (b.dataset.dia) { inp('data').value = Util.somaDias(Util.hoje(), +b.dataset.dia); previa(); rascunho(); }
          if (b.dataset.boss) { const id = b.dataset.boss, tem = bosses.includes(id); bosses = tem ? bosses.filter(x => x !== id) : [...bosses, id]; b.setAttribute('aria-pressed', !tem); rascunho(); }
          if (b.id === 'r-colar') {
            try { if (!cola(await navigator.clipboard.readText())) toast('Não achei loot nem supplies no que foi copiado. No Tibia, use "Copy to Clipboard" no Hunt Analyser.', 'neg'); }
            catch { toast('O navegador não deixou ler a área de transferência. Cole direto no campo Profit.', 'neg'); }
          }
        });
      }
    };
  })();

  /* ---------- Novo pagamento ---------- */
  const pg = { tipo: '', quem: '' };
  const chip = (g, v) => `<button type="button" class="bt" data-${g}="${esc(v)}" aria-pressed="${pg[g] === v}">${esc(v)}</button>`;
  const centavos = () => +($('#p-valor').value.replace(/\D/g, '') || 0);
  function montaChipsPagador() { $('#p-tipo').innerHTML = TIPOS.map(t => chip('tipo', t)).join(''); $('#p-quem').innerHTML = [...(D ? D.config.socios : []), CAIXA].map(q => chip('quem', q)).join(''); }
  function abrePagamento() {
    if (!$('#p-data').value) $('#p-data').value = Util.hoje();
    $('#p-erro').textContent = ''; montaChipsPagador(); $('#d-pag').showModal(); $('#p-valor').focus();
  }
  $('#p-valor').addEventListener('input', ev => {
    const c = Math.min(centavos(), 999999999);
    ev.target.value = c ? reais(c / 100).slice(3) : '';
    $('#p-valor-l').textContent = c && D ? `= ${kk(c / 100 / D.config.cotacao)} (${tc(paraTC(c / 100 / D.config.cotacao, D.config.precoTC))})` : '';
  });
  $('#form-pag').addEventListener('click', ev => {
    const b = ev.target.closest('[data-tipo],[data-quem]'); if (!b) return;
    const g = b.dataset.tipo !== undefined ? 'tipo' : 'quem'; pg[g] = b.dataset[g];
    $$(`[data-${g}]`, b.parentElement).forEach(x => x.setAttribute('aria-pressed', x === b));
  });
  $('#form-pag').addEventListener('submit', async ev => {
    ev.preventDefault();
    const v = centavos() / 100, data = $('#p-data').value;
    const e = !v ? 'Digite o valor.' : !pg.tipo ? 'Escolha o tipo.' : !pg.quem ? 'Escolha quem pagou.' : !data ? 'Escolha a data.' : '';
    $('#p-erro').textContent = e; if (e) { if (!v) $('#p-valor').focus(); return; }
    const dados = { data, tipo: pg.tipo, descricao: $('#p-desc').value.trim(), valor: v, pagoPor: pg.quem }, id = idDe('pagamento', dados), b = $('#p-enviar');
    ocupado(b, true);
    try {
      D = await Dados.lancar('pagamento', id, dados); erro = null; velho = false; soltaId('pagamento');
      $('#form-pag').reset(); $('#p-valor-l').textContent = ''; pg.tipo = pg.quem = ''; $('#d-pag').close(); desenha();
      toast('Pagamento lançado: ' + reais(v), '', id);
    } catch (x) { $('#p-erro').textContent = x.message; }
    ocupado(b, false);
  });

  /* ---------- Opções e conexão ---------- */
  const camposConexao = (c = {}) => `${CONFIG.API_URL ? '' : `<div class="campo"><label for="c-url">URL do App da Web</label><input id="c-url" type="url" autocomplete="off" placeholder="https://script.google.com/macros/s/.../exec" value="${esc(c.url)}"></div>`}
    <div class="campo"><label for="c-token">Token</label><input id="c-token" type="password" autocomplete="off" value="${esc(c.token)}"></div><p class="erro-form" id="c-erro" role="alert"></p>`;

  function desenhaOpcoes() {
    const m = Dados.modo(), c = Dados.conexao() || {}, ns = D ? D.config.socios : ['Sócio 1', 'Sócio 2'], r = roupas(), cfg = D && D.config;
    $('#opcoes').innerHTML = `
      <section class="bloco"><h3>Planilha</h3>${m === 'planilha'
        ? `<p>Conectado. Os lançamentos vão direto para a planilha.</p><button type="button" class="bt" data-acao="convite">Copiar convite para o sócio</button><button type="button" class="bt" data-acao="desconectar">Desconectar</button>
           <details><summary>Trocar a conexão</summary>${camposConexao(c)}<button type="button" class="bt verde" data-acao="conectar">Conectar</button></details>`
        : `<p>Hoje tudo fica só neste aparelho. Conectando a planilha, você e seu sócio veem os mesmos números.</p>${camposConexao()}<button type="button" class="bt verde" data-acao="conectar">Conectar</button>`}</section>
      <section class="bloco"><h3>Preços</h3>${m === 'local' && cfg
        ? `<div class="par"><div class="campo"><label for="o-tc">1 TC em k</label><input id="o-tc" inputmode="decimal" value="${String(cfg.precoTC).replace('.', ',')}"></div><div class="campo"><label for="o-rs">R$ por 1 KK</label><input id="o-rs" inputmode="decimal" value="${String(cfg.cotacao).replace('.', ',')}"></div>
           <div class="campo"><label for="o-s0">Sócio 1</label><input id="o-s0" maxlength="30" value="${esc(ns[0])}"></div><div class="campo"><label for="o-s1">Sócio 2</label><input id="o-s1" maxlength="30" value="${esc(ns[1])}"></div></div><p class="erro-form" id="o-erro" role="alert"></p><button type="button" class="bt" data-acao="salvar-cfg">Salvar</button>`
        : cfg ? `<p>1 TC = ${gold(cfg.precoTC)}k de gold. 1 KK = ${reais(cfg.cotacao)}. Para mudar, edite C10 e C11 na aba Resumo.</p>` : '<p>Aparecem aqui depois de conectar.</p>'}</section>
      ${[0, 1].map(i => `<section class="bloco"><h3>Roupa de ${esc(ns[i])}</h3><div class="roupas">${SPRITES.outfits.map((o, n) => avatar(o.id, `data-veste="${i}:${o.id}" aria-pressed="${r[i] === o.id}" aria-label="Roupa ${n + 1}"`)).join('')}</div></section>`).join('')}`;
  }
  function abreOpcoes(i) { desenhaOpcoes(); $('#d-opcoes').showModal(); if (i >= 0) $$('.roupas', $('#opcoes'))[i].parentElement.scrollIntoView({ block: 'center' }); }

  async function conecta(raiz, botao) {
    const url = CONFIG.API_URL || $('#c-url', raiz).value, token = $('#c-token', raiz).value;
    $('#c-erro', raiz).textContent = ''; ocupado(botao, true);
    try {
      D = await Dados.conectar(url, token); erro = null; velho = false;
      $('#d-opcoes').open && $('#d-opcoes').close(); $('#entrada').hidden = true; desenha(true);
      const n = Dados.pendentesLocais();
      if (!n) toast('Planilha conectada.', 'pos');
      else if (await confirma('Enviar o que está aqui?', `Há ${n} ${n === 1 ? 'lançamento salvo' : 'lançamentos salvos'} só neste aparelho. Enviar para a planilha agora?`, 'Enviar')) {
        try { D = await Dados.enviarLocais() || D; toast('Tudo enviado para a planilha.', 'pos'); } catch (e) { toast('Parou no meio: ' + e.message + ' O que faltou continua neste aparelho.', 'neg'); }
        desenha();
      }
    } catch (e) { const x = $('#c-erro', raiz); if (x) x.textContent = e.message; }
    ocupado(botao, false);
  }

  function telaEntrada(convite) {
    const el = $('#entrada-corpo');
    $('#entrada').hidden = false;
    el.innerHTML = convite
      ? `<p>Você recebeu um convite para abrir a planilha da rotação. Só aceite se foi seu sócio que mandou.</p>${camposConexao(convite)}<button type="button" class="bt verde grande" data-acao="conectar">Aceitar e entrar</button><button type="button" class="bt larga" data-acao="pular-convite">Agora não</button>`
      : `<p>Loot, supplies e a divisão 50/50 do char, sem abrir planilha.</p><button type="button" class="bt verde grande" data-acao="entrar-local">Entrar agora</button><p class="nota">Começa salvando só neste aparelho.</p>
         <details><summary>Já tenho a planilha configurada</summary>${camposConexao()}<button type="button" class="bt verde grande" data-acao="conectar">Conectar e entrar</button></details>`;
  }

  const ACOES = {
    tentar: () => atualiza(), opcoes: () => abreOpcoes(), 'novo-pagamento': abrePagamento,
    conectar: b => conecta(b.closest('.corpo'), b),
    'entrar-local': () => { Dados.usarLocal(); $('#entrada').hidden = true; atualiza(); },
    'pular-convite': () => { if (Dados.modo()) { $('#entrada').hidden = true; atualiza(); } else telaEntrada(); },
    async convite() {
      const c = Dados.conexao(), url = location.href.split('#')[0] + '#convite&' + new URLSearchParams({ api: c.url, token: c.token });
      try { await navigator.clipboard.writeText(url); toast('Convite copiado. Mande só para o seu sócio: quem tem o link pode lançar e ver tudo.'); } catch { toast('Não consegui copiar. Passe a URL e o token ao seu sócio.', 'neg'); }
    },
    async desconectar() {
      $('#d-opcoes').close();
      if (!await confirma('Desconectar a planilha?', 'Nada é apagado na planilha. Este aparelho só deixa de acessar até você colar o token de novo.', 'Desconectar')) return;
      Dados.desconectar(); D = null; erro = null; if (Dados.modo()) atualiza(); else telaEntrada();
    },
    'salvar-cfg'() {
      const n = id => +$(id).value.trim().replace(',', '.'), c = { precoTC: n('#o-tc'), cotacao: n('#o-rs'), socios: [$('#o-s0').value.trim(), $('#o-s1').value.trim()] };
      const e = !(c.precoTC > 0) || !(c.cotacao > 0) ? 'Os preços precisam ser maiores que zero.' : !c.socios[0] || !c.socios[1] || c.socios[0] === c.socios[1] ? 'Dê um nome diferente para cada sócio.' : '';
      $('#o-erro').textContent = e; if (e) return;
      const antes = D.config.socios;
      Dados.grava('pagamentos', Dados.le('pagamentos', []).map(p => ({ ...p, pagoPor: antes.includes(p.pagoPor) ? c.socios[antes.indexOf(p.pagoPor)] : p.pagoPor })));
      Dados.salvarCfgLocal(c); $('#d-opcoes').close(); atualiza(); toast('Opções salvas.');
    }
  };

  /* ---------- Eventos ---------- */
  document.addEventListener('click', ev => {
    const b = ev.target.closest('button');
    mostraDica(ev);
    if (!b) return;
    const d = b.dataset;
    if (d.acao) ACOES[d.acao](b);
    if ('fechar' in d) b.closest('dialog').close();
    if (d.aba) { hist.aba = d.aba; desenha(); $(`[data-aba=${d.aba}]`).focus(); }
    if (d.filtro) { hist.filtro = d.filtro; desenha(); $(`[data-filtro="${d.filtro}"]`).focus(); }
    if (d.roupa) abreOpcoes(+d.roupa);
    if (d.veste) { const [i, id] = d.veste.split(':'), r = roupas(); r[i] = id; Dados.grava('roupas', r); $$('[aria-pressed]', b.parentElement).forEach(x => x.setAttribute('aria-pressed', x === b)); desenha(); }
  });
  $$('dialog').forEach(d => d.addEventListener('click', ev => { if (ev.target === d) d.close(); }));
  document.addEventListener('pointerover', mostraDica);
  document.addEventListener('focusin', mostraDica);
  $('#abrir-opcoes').onclick = () => abreOpcoes();
  $('#sinc').onclick = () => (Dados.modo() === 'local' ? abreOpcoes() : atualiza());
  $('#atacar').onclick = () => Cena.ataca();
  addEventListener('hashchange', () => { if (leConvite()) return; desenha(true); scrollTo(0, 0); $('#conteudo').focus({ preventScroll: true }); });
  addEventListener('online', atualiza);
  addEventListener('offline', () => { if (Dados.modo() === 'planilha') { erro = new Dados.Falha('SEM_INTERNET', 'Sem internet.'); sinal(); avisos(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { atualiza(); } });
  setInterval(() => { if (!document.hidden && Dados.modo() === 'planilha') atualiza(); }, 60000);

  /* Puxar para atualizar. */
  let y0 = null, puxou = 0; const px = $('#puxar');
  const soltaPuxar = () => { y0 = null; puxou = 0; px.style.cssText = 'transition:transform .2s,opacity .2s'; };
  addEventListener('touchstart', ev => { y0 = scrollY <= 0 && !ev.target.closest('dialog,.bosses,.entrada-jogo') ? ev.touches[0].clientY : null; }, { passive: true });
  addEventListener('touchmove', ev => { if (y0 === null) return; puxou = ev.touches[0].clientY - y0; if (puxou > 10 && scrollY <= 0) px.style.cssText = `opacity:${Math.min(1, puxou / 90)};transform:translateY(${Math.min(60, puxou / 2) - 44}px)`; }, { passive: true });
  addEventListener('touchend', () => { if (puxou > 90 && scrollY <= 0) atualiza(); soltaPuxar(); });
  addEventListener('touchcancel', soltaPuxar);

  /* Convite: o token vem no # (nunca chega ao servidor do site) e sai da barra de endereço na hora. */
  function leConvite() {
    if (!location.hash.startsWith('#convite&')) return false;
    const q = new URLSearchParams(location.hash.slice(9));
    history.replaceState(null, '', location.pathname + '#inicio');
    if (!Dados.URL_OK.test(q.get('api') || '') || !q.get('token')) return false;
    telaEntrada({ url: q.get('api'), token: q.get('token') });
    return true;
  }

  /* ---------- Partida ---------- */
  Form.monta();
  Cena.monta($('#arena'));
  const convidado = leConvite();
  if (Dados.modo() === 'planilha') { D = Dados.emCache(); velho = !!D; }
  desenha(true);
  if (!Dados.modo()) { if (!convidado) telaEntrada(); } else atualiza().then(Form.listaBosses);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
