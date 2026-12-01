# Painel Loterias — resultados das Loterias CAIXA na TV

App Android para TV / TV Box que mostra os resultados de todas as loterias da Caixa,
atualizados sozinhos, direto da Caixa. **Sem Google Planilhas, sem site, sem servidor, sem login.**

```
Caixa → App Painel Loterias (na TV)
```

- **Um único app** (`painel-loterias.apk`), igual para todas as TVs.
- **Cada lotérica personaliza na própria TV**, com o controle remoto: nome, fontes, logo e tela preta à noite.
- **Atualiza sozinho:** os resultados, o painel e o próprio app.

---

## O que o app faz

- Busca os resultados na **API oficial da Caixa** e, como reserva, numa **API pública**,
  e mostra sempre o **concurso mais recente**.
- Atualiza a cada **15 minutos** e a cada **3 minutos** no horário dos sorteios
  (seg–sex à noite; domingo de manhã, por causa dos sorteios das 11h).
- **Resultado atrasado:** se o sorteio já passou e o concurso novo não apareceu, procura o
  concurso pelo número a cada 3 minutos e mostra "AGUARDANDO RESULTADO" no card.
- Mostra **"APURANDO PRÊMIOS..."** quando a Caixa ainda não publicou o rateio.
- **Sem internet:** continua mostrando os últimos resultados salvos e avisa no rodapé.
- Tela sempre ligada, tela cheia, abre sozinho quando a TV liga.
- Proteção contra marcas na tela: o painel se move alguns pixels de tempos em tempos.

---

## Controle remoto

| Botão | Ação |
|---|---|
| **OK** (toque) | Atualizar os resultados agora |
| **OK** (segurar 2 s) ou **MENU** | Abrir as **Configurações** |
| **VOLTAR** (2x) | Sair do app |

### Configurações na TV
Na **primeira vez** que o app abre, as Configurações aparecem sozinhas. Dá para escolher:

- **Nome da lotérica** (e uma 2ª linha opcional) e uma **linha pequena** (ex.: telefone)
- **Fonte do nome**, **fonte da tabela** e **fonte dos títulos** (24 opções do Google Fonts)
- **Logo "loterias CAIXA"**: mostrar ou esconder
- **Tela preta à noite**: desligada, ou das 19h/20h/21h/22h/23h até de manhã
- Botão **Procurar atualização**: confere na hora se há painel ou app novo (e mostra a versão instalada)

Use ▲▼ para escolher a linha, ◀▶ para mudar e OK para digitar (abre o teclado da TV).
Tudo fica guardado na própria TV. As fontes são baixadas uma vez e funcionam sem internet.

---

## Instalar na TV

1. Na loja da TV, instale o app **Downloader** (ícone laranja, da AFTVnews).
2. Em *Configurações → Segurança* (ou *Apps → Acesso especial*), permita que o
   **Downloader instale apps desconhecidos**.
3. No Downloader, digite o link e confirme:
   ```
   https://github.com/akhi77777/APPTVRESULTADOS/releases/latest/download/painel-loterias.apk
   ```
4. O app **Painel de Resultados de Loterias** aparece na tela inicial da TV.

**Abrir sozinho ao ligar a TV:** no Android 9 ou mais antigo já funciona. No Android 10 ou
mais novo, ative **"Sobrepor a outros apps"** para o Painel Loterias em
*Configurações → Apps → Acesso especial* (o nome varia por marca).

---

## Atualizações automáticas

Você só mexe no GitHub; as TVs se atualizam sozinhas:

| O que você mudou | Como chega nas TVs |
|---|---|
| Pasta `web/` (layout, cores, horários, fontes disponíveis) | Em até **1 hora**, sem reinstalar e sem ninguém fazer nada |
| Pasta `app/` (código Android) | O GitHub gera um APK novo; a TV **baixa sozinha** em até 1 hora |

Quando um APK novo é baixado, o Android pode pedir confirmação. Para não cobrir os resultados,
o app mostra no rodapé **"Nova versão do app pronta — aperte OK no controle para instalar"**.
Basta apertar OK uma vez. No Android 12 ou mais novo, depois da primeira atualização feita
pelo próprio app, as próximas costumam instalar sem perguntar. Na primeira vez, a TV pode
pedir para permitir que o "Painel Loterias" instale apps: é só permitir.

**Segurança:**
- Se uma versão nova do painel não abrir direito em 60 s, o app volta sozinho para a anterior.
- O app só aceita um APK novo se for do mesmo app, mais novo e assinado com a mesma chave.

---

## Ajustar o painel (pasta `web/`)

| Arquivo | Para que serve |
|---|---|
| `config.js` | **Onde mexer:** fontes de dados, horários, cores, ordem dos cards, o que aparece em cada card, personalização padrão, lista de fontes. |
| `app.js` | O "motor" (busca, cache, desenho da grade). Normalmente não precisa mexer. |
| `configuracoes.js` | Tela de Configurações na TV e aviso de atualização. |
| `style.css` | Fontes, cantos e sombras dos cards. |
| `logo.css` | Logo "loterias CAIXA" embutido. |

Exemplos em `config.js`:
- **Ordem dos cards:** `colunas` (cada coluna lista os cards de cima para baixo).
- **O que aparece num card:** a lista `linhas` de cada loteria.
- **Cores:** `cabecalho`, `corpo`, `bola` e `texto` de cada loteria.
- **Frequência:** `intervaloNormalMin`, `intervaloPicoMin`, `pico`.
- **Fontes oferecidas na TV:** `fontesDisponiveis`.

## Testar no computador

Abra `web/index.html` no Chrome. Para abrir as Configurações, aperte **C**.
Fora do app, o navegador pode bloquear a API da Caixa; aí o painel tenta a API reserva.

---

### Observação sobre a chave de assinatura

`app/camatti.keystore` assina o APK. Ela fica no repositório para que toda versão nova
instale por cima da anterior e para que a atualização automática funcione.
**Não apague esse arquivo**: se ele mudar, será preciso desinstalar o app das TVs e instalar de novo.
