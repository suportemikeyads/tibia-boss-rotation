/* Datas, formatação pt-BR e leitura dos valores digitados. */
const Util = (() => {
  const KK = 1e6;
  const nf = (min, max) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max });
  const n2 = nf(2, 2), n0 = nf(0, 0);
  const semZeroNegativo = v => (Object.is(v, -0) ? 0 : v);
  const casas = (v, c) => semZeroNegativo(Math.round(v * 10 ** c) / 10 ** c);

  const gold = v => n0.format(casas(v, 0));
  const kk = v => n2.format(casas(v, 2)) + ' KK';
  const tc = v => n0.format(casas(v, 0)) + ' TC';
  const reais = v => 'R$ ' + n2.format(casas(v, 2));
  const comSinal = (f, v) => (casas(v, 2) > 0 ? '+' : '') + f(v);
  const classe = v => (casas(v, 2) > 0 ? 'pos' : casas(v, 2) < 0 ? 'neg' : 'zero');

  const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const somaDias = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const ddmm = iso => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : 'sem data');
  const nomeDia = iso => {
    if (!iso) return 'Sem data';
    const h = hoje();
    if (iso === h) return 'Hoje';
    if (iso === somaDias(h, -1)) return 'Ontem';
    const sem = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'));
    return ddmm(iso) + (iso.slice(0, 4) !== h.slice(0, 4) ? '/' + iso.slice(0, 4) : '') + ', ' + sem;
  };
  const nomeMes = (ym, curto) => {
    const t = new Intl.DateTimeFormat('pt-BR', { month: curto ? 'short' : 'long', timeZone: 'UTC' }).format(new Date(ym + '-15T12:00:00Z')).replace('.', '');
    return curto ? t : t[0].toUpperCase() + t.slice(1) + ' de ' + ym.slice(0, 4);
  };

  /* "3500000", "3.500.000", "3,500,000" (cópia do analyser), "3,5kk", "350k" -> gold inteiro.
     Vazio -> null. Não entendeu -> NaN. */
  function lerGold(txt) {
    const s = String(txt ?? '').toLowerCase().replace(/\s|gold|gp/g, '');
    if (!s) return null;
    const m = /^(\d[\d.,]*)(k{0,3})$/.exec(s);
    if (!m) return NaN;
    const mult = 1000 ** m[2].length;
    let n = m[1];
    if (/^\d{1,3}(\.\d{3})+$/.test(n) && (mult === 1 || (n.match(/\./g).length > 1))) n = n.replace(/\./g, '');
    else if (/^\d{1,3}(,\d{3})+$/.test(n) && (mult === 1 || n.match(/,/g).length > 1)) n = n.replace(/,/g, '');
    else if (/^\d{1,3}(\.\d{3})*,\d+$/.test(n) || /^\d+,\d+$/.test(n)) n = n.replace(/\./g, '').replace(',', '.');
    else if (!/^\d+(\.\d+)?$/.test(n)) return NaN;
    const v = Number(n) * mult;
    if (!isFinite(v) || v > 1e12) return NaN;
    const r = Math.round(v);
    return mult === 1 && r !== v ? NaN : r;
  }

  /* Texto do "Copy to Clipboard" do Hunt Analyser do cliente. */
  function lerAnalyser(txt) {
    const pega = nome => { const m = new RegExp('^\\s*' + nome + ':\\s*([\\d.,]+)\\s*$', 'im').exec(txt); return m ? lerGold(m[1]) : null; };
    const loot = pega('Loot'), supplies = pega('Supplies');
    return loot === null && supplies === null ? null : { loot, supplies };
  }

  /* Os bosses escolhidos vão no começo da coluna Observações: "[King Zelos, Drume] texto". */
  const juntaObs = (bosses, obs) => ((bosses.length ? '[' + bosses.join(', ') + '] ' : '') + (obs || '').trim()).trim();
  function separaObs(txt) {
    const m = /^\[([^\]]+)\]\s*/.exec(txt || '');
    if (!m) return { bosses: [], obs: txt || '' };
    const achados = m[1].split(/,\s*/).map(n => SPRITES.bosses.find(b => b.nome === n)).filter(Boolean);
    return achados.length ? { bosses: achados, obs: txt.slice(m[0].length) } : { bosses: [], obs: txt };
  }

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const novoId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12));
  return { KK, gold, kk, tc, reais, comSinal, classe, hoje, somaDias, ddmm, nomeDia, nomeMes, lerGold, lerAnalyser, juntaObs, separaObs, esc, novoId };
})();
if (typeof module !== 'undefined') module.exports = Util;
