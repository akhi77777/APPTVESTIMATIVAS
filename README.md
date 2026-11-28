# Camatti Loterias — Painel de resultados para TV

App Android para TV / TV Box que mostra os resultados de todas as loterias da Caixa
desenhados em cima da máscara da Camatti Loterias.

**Sem Google Planilhas, sem Apps Script, sem site.** O próprio app busca os resultados
direto na Caixa e se atualiza sozinho.

```
ANTES:  Caixa → Google Apps Script → Planilha → Site no GitHub → App de digital signage → TV
AGORA:  Caixa → App Camatti Loterias (na TV)
```

---

## O que o app faz

- Busca os resultados direto na **API oficial da Caixa** (`servicebus2.caixa.gov.br`) e,
  como reserva, numa **API pública** (`loteriascaixa-api.herokuapp.com`). Consulta as
  duas e mostra sempre o **concurso mais recente**.
- Atualiza a cada **15 minutos** e a cada **3 minutos entre 19h e 23h59** (horário dos sorteios).
- Quando a Caixa publica as dezenas mas ainda não o rateio, mostra **"APURANDO PRÊMIOS..."**
  e "AGUARDANDO RATEIO", e completa sozinho na próxima busca.
- **Guarda os últimos resultados** na TV: se a internet cair, o painel continua mostrando
  tudo e avisa no rodapé ("SEM INTERNET, exibindo últimos salvos").
- Mostra **"ACUMULOU!"** (vermelho) ou **"N GANHADORES!"** (verde).
- Tela sempre ligada, tela cheia, abre sozinho quando a TV/TV Box liga.
- Recarrega o painel uma vez por dia às 05:00 (evita a TV ficar lenta com o tempo).

### Controle remoto
| Botão | Ação |
|---|---|
| **OK** | Atualizar agora |
| **MENU** | Recarregar o painel |
| **VOLTAR** (2x) | Sair do app |

---

## 1. Colocar no GitHub (uma vez só) — grátis

1. Entre em <https://github.com> (pode usar a conta que você já usa para o site).
2. Clique em **New repository** → nome: `camatti-loterias` → marque **Public** → **Create repository**.
3. Na página do repositório, clique em **uploading an existing file**.
4. Descompacte o zip no computador e **arraste todo o conteúdo da pasta** (incluindo a
   pasta `.github`) para a página. Clique em **Commit changes**.
   > Se o navegador não mostrar a pasta `.github` (ela é "oculta"), crie o arquivo pelo site:
   > **Add file → Create new file**, nome `.github/workflows/gerar-apk.yml`, e cole o conteúdo do arquivo.
5. Abra a aba **Actions**. O GitHub vai compilar o app sozinho (leva uns 3–5 minutos).
   Quando ficar verde ✅, o APK aparece na aba **Releases** (lado direito da página).

Link fixo para baixar sempre a versão mais nova:

```
https://github.com/SEU-USUARIO/camatti-loterias/releases/latest/download/camatti-loterias.apk
```

## 2. Instalar na TV

**Android TV / Google TV / TV Box / Fire TV**

1. Na loja da TV, instale o app **Downloader** (ícone laranja, da AFTVnews).
2. Em *Configurações → Segurança* (ou *Apps → Acesso especial*), permita que o
   **Downloader instale apps desconhecidos**.
3. Abra o Downloader, digite o link fixo acima e confirme. Ele baixa e pede para **Instalar**.
4. O app **Camatti Loterias** aparece na tela inicial da TV.

> Dica: no site <https://aftv.news> dá para transformar o link comprido num código curto
> de números para digitar no Downloader.

**Abrir sozinho ao ligar a TV:** em aparelhos com Android 9 ou mais antigo já funciona.
No Android 10 ou mais novo, vá em *Configurações → Apps → Camatti Loterias → Permissões /
Acesso especial* e ative **"Sobrepor a outros apps"** (o nome varia por marca).

## 3. Atualizar o app

Mexeu em qualquer arquivo no GitHub? O app é compilado de novo sozinho e vira uma nova
versão em **Releases**. Na TV, abra o Downloader, use o mesmo link e instale por cima
(os resultados salvos são mantidos).

---

## Ajustar o painel

Tudo fica na pasta **`web/`**:

| Arquivo | Para que serve |
|---|---|
| `mascara.png` | A arte de fundo (sua máscara, 1366 × 768). |
| `config.js` | **Onde mexer:** fontes de dados, horários de atualização, cores das bolinhas, nomes das faixas e a posição de cada campo. |
| `app.js` | O "motor" (busca, cache, desenho). Normalmente não precisa mexer. |
| `style.css` | Fontes e cores dos textos. |

Exemplos em `config.js`:

- Mudar a frequência: `intervaloNormalMin: 15`, `intervaloPicoMin: 3`, `pico: { inicio: '19:00', fim: '23:59' }`.
- Trocar o que aparece numa barra: cada barra é uma linha
  `['tipo', x, y, largura, altura]`. Ex.: na Mega-Sena, a barra embaixo do concurso é
  `['proximo', 42, 88, 104, 12]` (data do próximo sorteio). Troque `'proximo'` por
  `'texto:QUALQUER COISA'` para um texto fixo.
- Esconder o rodapé "Atualizado às…": `mostrarRodape: false`.

Se você trocar a máscara por outra com as barras em lugares diferentes, as coordenadas
dos slots precisam ser refeitas.

## Testar no computador

Abra `web/index.html` no Chrome. Fora do app, o navegador pode bloquear a API da Caixa
(CORS); nesse caso o painel tenta a API pública de reserva. Na TV, dentro do app, esse bloqueio não existe.

---

### Observação sobre a chave de assinatura

`app/camatti.keystore` é a chave que assina o APK. Ela fica no repositório para que toda
versão nova instale por cima da anterior sem precisar desinstalar. Como o app só exibe
resultados públicos, isso não expõe nenhum dado da lotérica. **Não apague esse arquivo**:
se ele mudar, será preciso desinstalar o app da TV antes de instalar a versão nova.
