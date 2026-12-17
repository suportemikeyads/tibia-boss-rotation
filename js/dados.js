/* De onde vêm os dados: da planilha (Apps Script) ou só deste aparelho. Mesma interface para os dois. */
const Dados = (() => {
  const le = (k, p) => { try { return JSON.parse(localStorage.getItem('rdb:' + k)) ?? p; } catch { return p; } };
  const grava = (k, v) => { try { localStorage.setItem('rdb:' + k, JSON.stringify(v)); } catch { /* sem espaço ou modo privado */ } };
  const apaga = k => { try { localStorage.removeItem('rdb:' + k); } catch { /* idem */ } };
  const CFG_PADRAO = { precoTC: 51, cotacao: 4.3, socios: ['Sócio 1', 'Sócio 2'] };
  const URL_OK = /^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/;

  class Falha extends Error { constructor(codigo, msg) { super(msg); this.codigo = codigo; } }

  const conexao = () => le('conexao', null);
  const modo = () => (conexao() ? 'planilha' : le('modoLocal', false) ? 'local' : null);

  async function chama(con, corpo) {
    const corte = new AbortController(), relogio = setTimeout(() => corte.abort(), 30000);
    let r;
    try {
      r = corpo
        ? await fetch(con.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...corpo, token: con.token }), signal: corte.signal })
        : await fetch(con.url + '?token=' + encodeURIComponent(con.token), { signal: corte.signal, cache: 'no-store' });
    } catch {
      throw navigator.onLine === false
        ? new Falha('SEM_INTERNET', 'Sem internet.')
        : new Falha('API_FORA', 'A planilha não respondeu. Confira a internet e se a implantação do Apps Script está ativa.');
    } finally { clearTimeout(relogio); }
    let j;
    try { j = await r.json(); } catch { throw new Falha('API_FORA', 'A resposta não veio da API. Confira se a URL termina em /exec e se o acesso está como "Qualquer pessoa".'); }
    if (!j.ok) throw new Falha(j.erro.codigo, j.erro.mensagem);
    return j.dados;
  }

  function montaLocal() {
    const cfg = { ...CFG_PADRAO, ...le('cfgLocal', {}) };
    const rotacoes = le('rotacoes', []).map((r, i) => ({ ...r, linha: i + 2, saldo: r.profit - r.supplies - r.outros }));
    const pagamentos = le('pagamentos', []).map((p, i) => ({ ...p, linha: i + 2 }));
    return { config: cfg, hoje: Util.hoje(), atualizadoEm: new Date().toISOString(), rotacoes, pagamentos, calculo: calcular(rotacoes, pagamentos, cfg), avisos: [] };
  }
  const guarda = d => { grava('cache', d); return d; };

  return {
    Falha, URL_OK, le, grava, modo, conexao,
    emCache: () => (modo() === 'planilha' ? le('cache', null) : null),
    async ler() { return modo() === 'planilha' ? guarda(await chama(conexao())) : montaLocal(); },
    async lancar(acao, id, dados) {
      if (modo() === 'planilha') return guarda((await chama(conexao(), { acao, id, dados })).tudo);
      const k = acao === 'rotacao' ? 'rotacoes' : 'pagamentos', lista = le(k, []);
      if (!lista.some(x => x.id === id)) grava(k, [...lista, { obs: '', ...dados, id }]);
      return montaLocal();
    },
    async desfazer(id) {
      if (modo() === 'planilha') return guarda((await chama(conexao(), { acao: 'desfazer', id, dados: {} })).tudo);
      for (const k of ['rotacoes', 'pagamentos']) grava(k, le(k, []).filter(x => x.id !== id));
      return montaLocal();
    },
    /* Só troca a conexão se a nova responder. */
    async conectar(url, token) {
      url = url.trim(); token = token.trim();
      if (!URL_OK.test(url)) throw new Falha('URL', 'A URL precisa ser a do App da Web e terminar em /exec.');
      if (!token) throw new Falha('TOKEN_INVALIDO', 'Cole o token criado no Apps Script.');
      const d = await chama({ url, token });
      grava('conexao', { url, token });
      return guarda(d);
    },
    desconectar() { apaga('conexao'); apaga('cache'); },
    usarLocal() { grava('modoLocal', true); },
    salvarCfgLocal(c) { grava('cfgLocal', c); },
    pendentesLocais: () => le('rotacoes', []).length + le('pagamentos', []).length,
    /* Cada item sai do aparelho só depois que a planilha confirmou. O id repetido evita duplicar. */
    async enviarLocais() {
      let ultimo;
      // Os nomes daqui viram os da planilha pela posição (sócio 1, sócio 2).
      const aqui = { ...CFG_PADRAO, ...le('cfgLocal', {}) }.socios, la = le('cache', null).config.socios;
      const nome = n => (aqui.includes(n) ? la[aqui.indexOf(n)] : n);
      for (const [k, acao] of [['rotacoes', 'rotacao'], ['pagamentos', 'pagamento']]) {
        for (const { id, ...dados } of le(k, [])) {
          if (dados.pagoPor) dados.pagoPor = nome(dados.pagoPor);
          ultimo = (await chama(conexao(), { acao, id, dados })).tudo;
          grava(k, le(k, []).filter(x => x.id !== id));
        }
      }
      return ultimo && guarda(ultimo);
    }
  };
})();
