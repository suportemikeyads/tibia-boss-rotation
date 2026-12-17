/**
 * Rotação de Boss: API da planilha.
 *
 * Cole este arquivo inteiro em Extensões > Apps Script (substitua o que houver).
 * 1. Rode gerarToken() uma vez e copie o token do registro de execução.
 * 2. Implantar > Nova implantação > App da Web
 *    Executar como: Eu  |  Quem pode acessar: Qualquer pessoa
 *
 * GET  ?token=...                          lê tudo, já calculado
 * POST {token, acao, id, dados} text/plain  acao: rotacao | pagamento | desfazer
 *
 * @OnlyCurrentDoc
 */

var ABA_DIARIO = 'Diário';
var ABA_PAGAMENTOS = 'Pagamentos';
var ABA_RESUMO = 'Resumo';
var TIPOS = ['TC', 'Planilhado', 'Parcela do char', 'Outro'];
var CAIXA = 'Caixa do char';
var FUSO_APP = 'America/Sao_Paulo';
// As fórmulas do Resumo e do Mensal só enxergam até a linha 1000.
var ULTIMA_LINHA = 1000;
var MINUTOS_PARA_DESFAZER = 10;

/* ---------- Token ---------- */

/** Rode uma vez pelo editor. Se já existir um token, só mostra o atual. */
function gerarToken() {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('TOKEN');
  if (!token) {
    token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40);
    props.setProperty('TOKEN', token);
  }
  console.log('TOKEN: ' + token);
}

/* ---------- Entradas ---------- */

function doGet(e) {
  return responder(function () {
    autorizar(e && e.parameter && e.parameter.token);
    return lerTudo();
  });
}

function doPost(e) {
  return responder(function () {
    var corpo;
    try {
      corpo = JSON.parse(e.postData.contents);
    } catch (_) {
      throw falha('PEDIDO_INVALIDO', 'Não entendi o pedido enviado.');
    }
    if (!corpo || typeof corpo !== 'object') throw falha('PEDIDO_INVALIDO', 'Não entendi o pedido enviado.');
    autorizar(corpo.token);
    var acoes = { rotacao: lancarRotacao, pagamento: lancarPagamento, desfazer: desfazer };
    if (!acoes.hasOwnProperty(corpo.acao)) throw falha('PEDIDO_INVALIDO', 'Ação desconhecida.');
    if (!/^[A-Za-z0-9-]{8,64}$/.test(String(corpo.id || ''))) throw falha('PEDIDO_INVALIDO', 'Pedido sem identificador.');

    // Vocês dois podem lançar ao mesmo tempo: um de cada vez.
    var trava = LockService.getScriptLock();
    if (!trava.tryLock(15000)) throw falha('OCUPADO', 'A planilha está ocupada. Tente de novo em instantes.');
    try {
      var feito = acoes[corpo.acao](corpo.id, corpo.dados || {});
      SpreadsheetApp.flush();
      return { feito: feito, tudo: lerTudo() };
    } finally {
      trava.releaseLock();
    }
  });
}

function responder(fn) {
  var r;
  try {
    r = { ok: true, dados: fn() };
  } catch (err) {
    if (!err.codigo) console.error(err && err.stack || err);
    r = { ok: false, erro: { codigo: err.codigo || 'INTERNO', mensagem: err.codigo ? err.message : 'Erro interno na planilha.' } };
  }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

function falha(codigo, mensagem) {
  var e = new Error(mensagem);
  e.codigo = codigo;
  return e;
}

function autorizar(token) {
  var certo = PropertiesService.getScriptProperties().getProperty('TOKEN');
  if (!certo) throw falha('SEM_TOKEN', 'O token ainda não foi criado. Rode gerarToken() no Apps Script.');
  if (String(token || '') !== certo) throw falha('TOKEN_INVALIDO', 'Token incorreto.');
}

/* ---------- Leitura ---------- */

function aba(nome) {
  var s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nome);
  if (!s) throw falha('ABA_AUSENTE', 'Não encontrei a aba "' + nome + '".');
  return s;
}

function fusoPlanilha() {
  return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
}

function lerConfig() {
  var s = aba(ABA_RESUMO);
  var cfg = {
    precoTC: Number(s.getRange('C10').getValue()),
    cotacao: Number(s.getRange('C11').getValue()),
    socios: [String(s.getRange('C25').getValue()).trim(), String(s.getRange('D25').getValue()).trim()]
  };
  if (!(cfg.precoTC > 0)) throw falha('CONFIG', 'O preço da Tibia Coin (Resumo, C10) precisa ser um número maior que zero.');
  if (!(cfg.cotacao > 0)) throw falha('CONFIG', 'A cotação em R$ por KK (Resumo, C11) precisa ser um número maior que zero.');
  return cfg;
}

/** Linhas 2 a 1000, colunas A a F. */
function lerLinhas(s) {
  return s.getRange(2, 1, Math.min(ULTIMA_LINHA, s.getMaxRows()) - 1, 6).getValues();
}

function dataISO(v, fuso) {
  if (v instanceof Date) return Utilities.formatDate(v, fuso, 'yyyy-MM-dd');
  var m = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/.exec(String(v));
  return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : null;
}

function lerTudo() {
  var cfg = lerConfig(), fuso = fusoPlanilha(), avisos = [];
  var num = function (v, onde) {
    if (v === '') return 0;
    if (typeof v === 'number') return v;
    avisos.push(onde + ' não é um número e ficou fora da conta.');
    return 0;
  };
  var data = function (v, onde) {
    var d = dataISO(v, fuso);
    if (!d) avisos.push(onde + ' está sem uma data válida.');
    return d;
  };

  var rotacoes = [], pagamentos = [];
  lerLinhas(aba(ABA_DIARIO)).forEach(function (l, i) {
    if (l[0] === '' && l[1] === '' && l[2] === '' && l[3] === '') return;
    var n = i + 2, onde = 'Diário, linha ' + n;
    var r = { linha: n, data: data(l[0], onde), profit: num(l[1], onde + ' (profit)'), supplies: num(l[2], onde + ' (supplies)'),
              outros: num(l[3], onde + ' (outros custos)'), obs: String(l[5]) };
    r.saldo = r.profit - r.supplies - r.outros;
    rotacoes.push(r);
  });
  lerLinhas(aba(ABA_PAGAMENTOS)).forEach(function (l, i) {
    if (l[0] === '' && l[3] === '') return;
    var n = i + 2, onde = 'Pagamentos, linha ' + n;
    pagamentos.push({ linha: n, data: data(l[0], onde), tipo: String(l[1]), descricao: String(l[2]),
                      valor: num(l[3], onde + ' (valor)'), pagoPor: String(l[4]).trim(), obs: String(l[5]) });
  });

  return {
    config: cfg,
    hoje: Utilities.formatDate(new Date(), FUSO_APP, 'yyyy-MM-dd'),
    atualizadoEm: new Date().toISOString(),
    rotacoes: rotacoes,
    pagamentos: pagamentos,
    calculo: calcular(rotacoes, pagamentos, cfg),
    avisos: avisos
  };
}

/* ---------- Gravação ---------- */

function validarData(iso) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  var d = m && new Date(Date.UTC(+m[1], m[2] - 1, +m[3]));
  if (!d || d.toISOString().slice(0, 10) !== iso || +m[1] < 2000 || +m[1] > 2100) throw falha('DADOS', 'Data inválida.');
  // Meia-noite no fuso da planilha: as fórmulas comparam a data exata.
  return Utilities.parseDate(iso, fusoPlanilha(), 'yyyy-MM-dd');
}

function validarGold(v, nome) {
  if (typeof v !== 'number' || !isFinite(v) || v < 0 || v > 1e12 || Math.floor(v) !== v) throw falha('DADOS', nome + ': valor inválido.');
  return v;
}

/** O apóstrofo faz a planilha guardar como texto puro: "=1+1" não vira fórmula e "10/12" não vira data. */
function texto(v, max) {
  var t = String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
  return t ? "'" + t : '';
}

/** Primeira linha com a coluna A vazia e sem nenhum outro dado digitado (a coluna E é fórmula, não conta). */
function primeiraLinhaVazia(s, colunas) {
  var linhas = lerLinhas(s);
  for (var i = 0; i < linhas.length; i++) {
    if (colunas.every(function (c) { return linhas[i][c] === ''; })) return i + 2;
  }
  throw falha('CHEIA', 'A aba "' + s.getName() + '" chegou à linha ' + ULTIMA_LINHA + '. Não há mais linhas vazias.');
}

// Blocos que a API pode escrever: [primeira coluna, quantidade]. A coluna E do Diário fica de fora.
var BLOCOS = {};
BLOCOS[ABA_DIARIO] = [[1, 4], [6, 1]];
BLOCOS[ABA_PAGAMENTOS] = [[1, 6]];

function digital(s, linha) {
  var v = s.getRange(linha, 1, 1, 6).getValues()[0];
  if (s.getName() === ABA_DIARIO) v[4] = null;
  return JSON.stringify(v);
}

function gravar(id, nomeAba, valores) {
  var cache = CacheService.getScriptCache(), chave = 'lanc:' + id;
  var antigo = cache.get(chave);
  // Mesmo pedido reenviado (a internet caiu na volta): não duplica a linha.
  if (antigo) return { id: id, linha: JSON.parse(antigo).linha, repetido: true };

  var s = aba(nomeAba), colunas = [];
  BLOCOS[nomeAba].forEach(function (b) { for (var c = 0; c < b[1]; c++) colunas.push(b[0] - 1 + c); });
  var linha = primeiraLinhaVazia(s, colunas);
  BLOCOS[nomeAba].forEach(function (b) {
    s.getRange(linha, b[0], 1, b[1]).setValues([valores.slice(b[0] - 1, b[0] - 1 + b[1])]);
  });
  SpreadsheetApp.flush();
  cache.put(chave, JSON.stringify({ aba: nomeAba, linha: linha, digital: digital(s, linha) }), MINUTOS_PARA_DESFAZER * 60);
  return { id: id, linha: linha };
}

function lancarRotacao(id, d) {
  var profit = validarGold(d.profit, 'Profit'), supplies = validarGold(d.supplies, 'Supplies');
  var outros = validarGold(d.outros || 0, 'Outros custos');
  if (profit + supplies + outros === 0) throw falha('DADOS', 'Preencha o profit ou os supplies.');
  return gravar(id, ABA_DIARIO, [validarData(d.data), profit, supplies, outros || '', null, texto(d.obs, 500)]);
}

function lancarPagamento(id, d) {
  var quem = lerConfig().socios.concat(CAIXA);
  if (TIPOS.indexOf(d.tipo) < 0) throw falha('DADOS', 'Escolha o tipo do pagamento.');
  if (quem.indexOf(d.pagoPor) < 0) throw falha('DADOS', 'Escolha quem pagou.');
  if (typeof d.valor !== 'number' || !isFinite(d.valor) || d.valor <= 0 || d.valor > 1e7) throw falha('DADOS', 'Valor em R$ inválido.');
  return gravar(id, ABA_PAGAMENTOS, [validarData(d.data), d.tipo, texto(d.descricao, 200),
                                     Math.round(d.valor * 100) / 100, d.pagoPor, texto(d.obs, 500)]);
}

/**
 * Limpa só o que este lançamento escreveu, e só se ninguém mexeu na linha.
 * Não usa deleteRow: isso apagaria a fórmula da coluna E e encolheria os
 * intervalos $2:$1000 do Resumo e do Mensal.
 */
function desfazer(id) {
  var cache = CacheService.getScriptCache(), chave = 'lanc:' + id, bruto = cache.get(chave);
  if (!bruto) throw falha('EXPIROU', 'Esse lançamento não pode mais ser desfeito pelo app. Apague direto na planilha.');
  var reg = JSON.parse(bruto), s = aba(reg.aba);
  if (digital(s, reg.linha) !== reg.digital) throw falha('MUDOU', 'A linha ' + reg.linha + ' foi alterada depois do lançamento. Nada foi apagado.');
  BLOCOS[reg.aba].forEach(function (b) { s.getRange(reg.linha, b[0], 1, b[1]).clearContent(); });
  SpreadsheetApp.flush();
  cache.remove(chave);
  return { id: id, linha: reg.linha, desfeito: true };
}

/* ---------- Cálculo (cópia fiel de js/calc.js) ---------- */

// >>> CALCULO
function paraTC(kk, precoTC) {
  return precoTC > 0 ? kk * 1000 / precoTC : 0;
}

// Igual à planilha: SINAL(x) * ARREDMULTB(ABS(x); 25). O 1e-9 evita que
// 49,999999 (erro de ponto flutuante) vire 25 em vez de 50.
function multiplo25(tc) {
  var v = Math.floor(Math.abs(tc) / 25 + 1e-9) * 25;
  return v === 0 ? 0 : (tc < 0 ? -v : v);
}

// Quais pagamentos entram na conta. Hoje: todos, de qualquer tipo.
function contaPagamento(p) {
  return true;
}

function calcular(rotacoes, pagamentos, cfg) {
  var KK = 1000000;
  var emKK = function (reais) { return cfg.cotacao > 0 ? reais / cfg.cotacao : 0; };

  function novo(chave) {
    return { chave: chave, profit: 0, supplies: 0, outros: 0, saldo: 0, pagamentos: 0, pagamentosRS: 0, rotacoes: 0 };
  }
  function somaRot(g, r) {
    g.profit += r.profit / KK;
    g.supplies += r.supplies / KK;
    g.outros += r.outros / KK;
    g.rotacoes++;
  }
  function fecha(g) {
    g.saldo = g.profit - g.supplies - g.outros;
    g.saldoTC = paraTC(g.saldo, cfg.precoTC);
    g.pagamentos = emKK(g.pagamentosRS);
    g.liquido = g.saldo - g.pagamentos;
    g.liquidoTC = paraTC(g.liquido, cfg.precoTC);
    return g;
  }

  var total = novo('total'), dias = {}, meses = {}, porSocio = {};
  rotacoes.forEach(function (r) {
    somaRot(total, r);
    if (!r.data) return;
    var m = r.data.slice(0, 7);
    somaRot(dias[r.data] = dias[r.data] || novo(r.data), r);
    somaRot(meses[m] = meses[m] || novo(m), r);
  });
  pagamentos.filter(contaPagamento).forEach(function (p) {
    total.pagamentosRS += p.valor;
    porSocio[p.pagoPor] = (porSocio[p.pagoPor] || 0) + p.valor;
    if (!p.data) return;
    var m = p.data.slice(0, 7);
    (dias[p.data] = dias[p.data] || novo(p.data)).pagamentosRS += p.valor;
    (meses[m] = meses[m] || novo(m)).pagamentosRS += p.valor;
  });
  fecha(total);

  var recente = function (a, b) { return a.chave < b.chave ? 1 : -1; };
  var listaDias = Object.keys(dias).map(function (k) { return fecha(dias[k]); }).sort(recente);
  var listaMeses = Object.keys(meses).map(function (k) {
    var g = fecha(meses[k]);
    var jogados = listaDias.filter(function (d) { return d.rotacoes > 0 && d.chave.slice(0, 7) === k; });
    g.diasJogados = jogados.length;
    g.mediaDia = jogados.length ? g.saldo / jogados.length : 0;
    g.melhorDia = jogados.reduce(function (a, d) {
      return !a || d.saldo > a.saldo ? { data: d.chave, saldo: d.saldo } : a;
    }, null);
    g.metadeTC = multiplo25(g.liquidoTC / 2);
    return g;
  }).sort(recente);

  return {
    totais: {
      profit: total.profit, supplies: total.supplies, outros: total.outros,
      lucroJogo: total.saldo, lucroJogoTC: total.saldoTC,
      pagamentos: total.pagamentos, pagamentosRS: total.pagamentosRS,
      pagamentosTC: paraTC(total.pagamentos, cfg.precoTC),
      liquido: total.liquido, liquidoTC: total.liquidoTC, rotacoes: total.rotacoes
    },
    socios: cfg.socios.map(function (nome) {
      var reembolso = emKK(porSocio[nome] || 0), receber = total.liquido / 2 + reembolso;
      return { nome: nome, metade: total.liquido / 2, reembolso: reembolso, receber: receber,
               receberTC: multiplo25(paraTC(receber, cfg.precoTC)) };
    }),
    dias: listaDias,
    meses: listaMeses
  };
}
// <<< CALCULO
