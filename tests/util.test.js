const test = require('node:test'), assert = require('node:assert');
global.SPRITES = { bosses: [{ id: 'drume', nome: 'Drume' }, { id: 'king-zelos', nome: 'King Zelos' }] };
const U = require('../js/util.js');
test('lê gold em todos os formatos', () => {
  const casos = { '3500000': 3.5e6, '3.500.000': 3.5e6, '3,500,000': 3.5e6, '3,5kk': 3.5e6, '3.5kk': 3.5e6, '3,5 KK': 3.5e6, '350k': 35e4, '1.500k': 1500, '1.234,5k': 1234500, '1.250.000k': 1.25e9, '3,500': 3500, '3.500': 3500, '0': 0, '0,35kk': 35e4, '1,25kk': 1.25e6, '2kkk': 2e9, '12,345kk': 12345e3 };
  for (const [t, v] of Object.entries(casos)) assert.equal(U.lerGold(t), v, t);
  assert.equal(U.lerGold('  '), null);
  for (const t of ['abc', '3,5', '-5', '1.2.3', 'kk', '3kkkk', '1,2,3kk', '5x']) assert.ok(Number.isNaN(U.lerGold(t)), t);
});
test('lê o texto do Hunt Analyser', () => {
  assert.deepEqual(U.lerAnalyser('Session data: From 2026-12-16\nLoot Type: Leader\nLoot: 3,500,000\nSupplies: 700,123\nBalance: 2,799,877\n'), { loot: 3500000, supplies: 700123 });
  assert.equal(U.lerAnalyser('3500000'), null);
});
test('formata em pt-BR e não mostra zero negativo', () => {
  assert.equal(U.kk(3.5), '3,50 KK'); assert.equal(U.gold(1234567), '1.234.567'); assert.equal(U.reais(43), 'R$ 43,00'); assert.equal(U.kk(-0.001), '0,00 KK'); assert.equal(U.comSinal(U.kk, 2.8), '+2,80 KK');
});
test('bosses vão e voltam pela observação', () => {
  const t = U.juntaObs(['King Zelos', 'Drume'], ' foi bem '); assert.equal(t, '[King Zelos, Drume] foi bem');
  assert.deepEqual(U.separaObs(t).bosses.map(b => b.id), ['king-zelos', 'drume']); assert.equal(U.separaObs(t).obs, 'foi bem');
  assert.equal(U.separaObs('[qualquer] nota').obs, '[qualquer] nota');
});
test('soma dias atravessando mês e ano', () => { assert.equal(U.somaDias('2026-12-31', 1), '2027-01-01'); assert.equal(U.somaDias('2028-03-01', -1), '2028-02-29'); });
