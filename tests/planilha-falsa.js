// Planilha simulada: executa o Code.gs de verdade, com as mesmas travas da planilha real.
const assert = require('node:assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const gs = fs.readFileSync(path.join(__dirname, '../apps-script/Code.gs'), 'utf8');

function ambiente() {
  // Como na planilha real: 1000 linhas e fórmula em E2:E1000 do Diário.
  const nova = (nome, f) => ({ nome, cel: Array.from({ length: 1000 }, (_, r) => Array.from({ length: 8 }, (_, c) => f(r + 1, c + 1))) });
  const abas = {
    'Diário': nova('Diário', (r, c) => (c === 5 && r > 1 ? { formula: r } : '')),
    Pagamentos: nova('Pagamentos', () => ''),
    Resumo: nova('Resumo', (r, c) => ({ '10,3': 51, '11,3': 4.3, '25,3': 'Bubble', '25,4': 'Eremo' })[r + ',' + c] ?? '')
  };
  const ctx = vm.createContext({ console: { log() {}, error: console.error } });
  const D = vm.runInContext('Date', ctx);
  const valor = (a, r, c) => {
    const v = a.cel[r - 1][c - 1];
    if (v && v.formula) { const l = a.cel[r - 1]; return l[0] === '' ? '' : (l[1] || 0) - (l[2] || 0) - (l[3] || 0); }
    return v;
  };
  const folha = a => ({
    getName: () => a.nome, getMaxRows: () => 1000, getLastRow: () => 1000,
    deleteRow() { throw new Error('deleteRow proibido'); }, appendRow() { throw new Error('appendRow proibido'); },
    getRange(r, c, h = 1, w = 1) {
      if (typeof r === 'string') { c = r.charCodeAt(0) - 64; r = +r.slice(1); }
      const cada = f => { for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) f(r + i, c + j, i, j); };
      const protege = (l, col) => { if (a.nome === 'Resumo' || l === 1 || (a.nome === 'Diário' && col === 5)) throw new Error('escrita proibida ' + a.nome + l + ',' + col); };
      return {
        getValue: () => valor(a, r, c),
        getValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => valor(a, r + i, c + j))),
        setValues(v) { assert.equal(v.length, h); assert.equal(v[0].length, w); cada((l, col, i, j) => { protege(l, col); const x = v[i][j]; a.cel[l - 1][col - 1] = typeof x === 'string' && x[0] === "'" ? x.slice(1) : x; }); },
        clearContent() { cada((l, col) => { protege(l, col); a.cel[l - 1][col - 1] = ''; }); }
      };
    }
  });
  const props = { TOKEN: 'segredo' }, cache = {};
  Object.assign(ctx, {
    SpreadsheetApp: { flush() {}, getActiveSpreadsheet: () => ({ getSpreadsheetTimeZone: () => 'America/Sao_Paulo', getSheetByName: n => abas[n] && folha(abas[n]) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ setMimeType: () => t }) },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      parseDate: (s, fuso) => { assert.equal(fuso, 'America/Sao_Paulo'); return new D(s + 'T00:00:00-03:00'); },
      formatDate: d => new Date(d.getTime() - 3 * 3600e3).toISOString().slice(0, 10)
    }
  });
  vm.runInContext(gs, ctx);
  let n = 0;
  return {
    abas, props, cache, D,
    get: (t = 'segredo') => JSON.parse(ctx.doGet({ parameter: { token: t } })),
    post: (acao, dados, id = 'pedido-' + ++n, token = 'segredo') => ({ id, ...JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ token, acao, id, dados }) } })) })
  };
}
module.exports = { ambiente, gs };
