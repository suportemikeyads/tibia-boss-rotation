/* Cálculos do app. O MESMO bloco está no fim de apps-script/Code.gs;
   tests/api.test.js falha se os dois ficarem diferentes. */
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
