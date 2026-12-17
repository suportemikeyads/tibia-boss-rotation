// node --test   Roda o Code.gs de verdade contra uma planilha simulada.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const raiz = path.join(__dirname, '..');
const { ambiente, gs } = require('./planilha-falsa.js');

const rot = (data, profit, supplies, outros, obs) => ({ data, profit, supplies, outros, obs });
const pag = (data, tipo, valor, pagoPor, descricao) => ({ data, tipo, valor, pagoPor, descricao });
const perto = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b);

test('o cálculo do site e o da API são o mesmo código', () => {
  const bloco = t => t.replace(/\r/g, '').match(/\/\/ >>> CALCULO[\s\S]*\/\/ <<< CALCULO/)[0];
  assert.equal(bloco(gs), bloco(fs.readFileSync(path.join(raiz, 'js/calc.js'), 'utf8')));
});

test('recusa token errado, em leitura e gravação', () => {
  const a = ambiente();
  assert.equal(a.get('x').erro.codigo, 'TOKEN_INVALIDO');
  assert.equal(a.get('').erro.codigo, 'TOKEN_INVALIDO');
  assert.equal(a.post('rotacao', rot('2026-12-16', 1, 0), 'pedido-xx', 'x').erro.codigo, 'TOKEN_INVALIDO');
  assert.equal(a.abas['Diário'].cel[1][0], '');
  delete a.props.TOKEN;
  assert.equal(a.get('').erro.codigo, 'SEM_TOKEN');
});

test('grava na primeira linha vazia, com data real e sem tocar na coluna E', () => {
  const a = ambiente(), r = a.post('rotacao', rot('2026-12-16', 3500000, 700000, 0, '=SOMA(1)'));
  assert.ok(r.ok, JSON.stringify(r)); assert.equal(r.dados.feito.linha, 2);
  const l = a.abas['Diário'].cel[1];
  assert.ok(l[0] instanceof a.D); assert.equal(l[0].toISOString(), '2026-12-16T03:00:00.000Z');
  assert.deepEqual(l.slice(1, 4), [3500000, 700000, '']); assert.deepEqual(l[4], { formula: 2 }); assert.equal(l[5], '=SOMA(1)');
  perto(r.dados.tudo.calculo.totais.lucroJogo, 2.8);
});

test('pula linha parcialmente preenchida e recusa aba cheia', () => {
  const a = ambiente(); a.abas['Diário'].cel[1][5] = 'anotação solta';
  assert.equal(a.post('rotacao', rot('2026-12-16', 10, 0)).dados.feito.linha, 3);
  assert.equal(a.abas['Diário'].cel[1][5], 'anotação solta');
  for (let i = 1; i < 1000; i++) a.abas['Diário'].cel[i][0] = new a.D();
  assert.equal(a.post('rotacao', rot('2026-12-16', 10, 0)).erro.codigo, 'CHEIA');
});

test('mesmo pedido reenviado não duplica', () => {
  const a = ambiente(); a.post('rotacao', rot('2026-12-16', 10, 0), 'mesmo-id');
  const r = a.post('rotacao', rot('2026-12-16', 10, 0), 'mesmo-id');
  assert.ok(r.dados.feito.repetido); assert.equal(r.dados.tudo.rotacoes.length, 1);
});

test('desfazer limpa só a própria linha e a linha é reaproveitada', () => {
  const a = ambiente(); a.post('rotacao', rot('2026-12-15', 5e6, 0)); const r = a.post('rotacao', rot('2026-12-16', 10, 0, 1, 'x'));
  assert.ok(a.post('desfazer', {}, r.id).ok);
  assert.deepEqual(a.abas['Diário'].cel[2].slice(0, 6), ['', '', '', '', { formula: 3 }, '']);
  assert.equal(a.abas['Diário'].cel[1][1], 5e6);
  assert.equal(a.post('desfazer', {}, r.id).erro.codigo, 'EXPIROU');
  assert.equal(a.post('rotacao', rot('2026-12-16', 20, 0)).dados.feito.linha, 3);
});

test('desfazer não apaga linha que alguém editou', () => {
  const a = ambiente(), r = a.post('rotacao', rot('2026-12-16', 10, 0)); a.abas['Diário'].cel[1][1] = 99;
  assert.equal(a.post('desfazer', {}, r.id).erro.codigo, 'MUDOU'); assert.equal(a.abas['Diário'].cel[1][1], 99);
});

test('valida os dados', () => {
  const a = ambiente(), cod = r => r.erro && r.erro.codigo;
  for (const d of [rot('2026-02-30', 1, 0), rot('', 1, 0), rot('2026-12-16', -1, 0), rot('2026-12-16', '5', 0), rot('2026-12-16', 0, 0), rot('2026-12-16', 1.5, 0)])
    assert.equal(cod(a.post('rotacao', d)), 'DADOS', JSON.stringify(d));
  for (const d of [pag('2026-12-16', 'X', 1, 'Eremo'), pag('2026-12-16', 'TC', 1, 'Fulano'), pag('2026-12-16', 'TC', 0, 'Eremo')])
    assert.equal(cod(a.post('pagamento', d)), 'DADOS', JSON.stringify(d));
  assert.equal(cod(a.post('toString', {})), 'PEDIDO_INVALIDO');
  a.abas.Resumo.cel[10][2] = 0; assert.equal(a.get().erro.codigo, 'CONFIG');
});

test('contas conferidas à mão', () => {
  const a = ambiente();
  a.post('rotacao', rot('2026-12-15', 12e6, 2e6)); a.post('rotacao', rot('2026-12-15', 5e6, 1e6, 1e6)); a.post('rotacao', rot('2026-11-30', 1e6, 3e6));
  a.post('pagamento', pag('2026-12-15', 'TC', 8.6, 'Bubble')); a.post('pagamento', pag('2026-12-14', 'Parcela do char', 4.3, 'Caixa do char'));
  const c = a.get().dados.calculo, t = c.totais;
  perto(t.lucroJogo, 11); perto(t.pagamentos, 3); perto(t.liquido, 8); perto(t.liquidoTC, 8000 / 51);
  perto(c.socios[0].receber, 6); assert.equal(c.socios[0].receberTC, 100); perto(c.socios[1].receber, 4); assert.equal(c.socios[1].receberTC, 75);
  assert.deepEqual(c.dias.map(d => d.chave), ['2026-12-15', '2026-12-14', '2026-11-30']);
  perto(c.dias[0].saldo, 13); perto(c.dias[0].pagamentos, 2); assert.equal(c.dias[1].rotacoes, 0);
  assert.deepEqual(c.meses.map(m => [m.chave, m.diasJogados, m.metadeTC]), [['2026-12', 1, 75], ['2026-11', 1, 0]]);
  assert.equal(c.meses[0].melhorDia.data, '2026-12-15');
});

test('múltiplos de 25 como na planilha (negativo em direção ao zero, sem erro de ponto flutuante)', () => {
  const ctx = vm.createContext({}); vm.runInContext(gs.match(/\/\/ >>> CALCULO[\s\S]*\/\/ <<< CALCULO/)[0], ctx);
  const f = (kk, tc) => vm.runInContext(`multiplo25(paraTC(${kk}, ${tc}))`, ctx);
  assert.deepEqual([f(2.55, 51), f(3.82, 51), f(-3.82, 51), f(-0.1, 51), f(0, 51)], [50, 50, -50, 0, 0]);
  for (let n = 1; n < 400; n++) assert.equal(f(n * 25 * 51 / 1000, 51), n * 25);
});

test('avisa sobre valor digitado como texto', () => {
  const a = ambiente(); const l = a.abas['Diário'].cel[1]; l[0] = '16/12/2026'; l[1] = '3,5kk';
  const d = a.get().dados; assert.equal(d.rotacoes[0].data, '2026-12-16'); assert.equal(d.avisos.length, 1);
});
