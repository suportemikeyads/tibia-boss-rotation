# Rotação de Boss

Site para controlar a rotação de boss de um char de Tibia dividido 50/50 entre dois sócios: loot, supplies, pagamentos em reais e quanto cada um ainda tem a receber em KK e TC.

Abre em https://suportemikeyads.github.io/tibia-boss-rotation/ e pode ser instalado no celular (Adicionar à tela de início).

## Como funciona

- HTML, CSS e JavaScript puros, sem build. Publicado no GitHub Pages.
- Sem configurar nada, os lançamentos ficam só no aparelho.
- Conectado a uma planilha do Google por um Apps Script, os dois sócios veem os mesmos números.

## Ligar a planilha

1. Na planilha: **Extensões → Apps Script**. Apague o que estiver no editor e cole [`apps-script/Code.gs`](apps-script/Code.gs). Salve.
2. Escolha a função `gerarToken`, clique em **Executar** e autorize. O token aparece no registro de execução. Copie.
3. **Implantar → Nova implantação → App da Web**. Executar como: **Eu**. Quem pode acessar: **Qualquer pessoa**. Copie a URL que termina em `/exec`.
4. No site: **Opções → Planilha**, cole a URL e o token e toque em **Conectar**.
5. Para o sócio: **Opções → Copiar convite para o sócio**.

Depois de mudar o `Code.gs`: **Implantar → Gerenciar implantações → Editar → Versão: Nova versão**. A URL continua a mesma.

**Nunca coloque o token neste repositório.** Ele é público. Para trocar o token, apague a propriedade `TOKEN` em Configurações do projeto → Propriedades do script e execute `gerarToken` de novo.

## Testes

```
node --test
```

Os testes executam o `Code.gs` de verdade sobre uma planilha simulada.

## Créditos

Ferramenta de fã, sem ligação com a CipSoft. Tibia e toda a arte do jogo em `assets/` são © CipSoft GmbH. Fonte Martel: SIL Open Font License.
