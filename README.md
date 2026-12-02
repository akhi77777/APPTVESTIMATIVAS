# Painel de Estimativas — prêmios estimados das Loterias CAIXA na TV

App Android para TV / TV Box que mostra, para cada jogo, **o valor estimado do próximo concurso**
e **quando é o sorteio: HOJE, AMANHÃ ou o dia da semana**. Tudo vem direto da Caixa e se atualiza sozinho.
**Sem Google Planilhas, sem site, sem servidor, sem login.**

É o irmão do [Painel de Resultados](https://github.com/akhi77777/APPTVRESULTADOS): mesmo jeito de instalar,
de configurar com o controle e de se atualizar. Os dois podem ficar instalados na mesma TV.

## O que aparece na tela

- 9 jogos, na mesma disposição da planilha "Estimativas": +Milionária, Mega-Sena, Lotofácil, Quina,
  Lotomania, Timemania, Dupla Sena, Dia de Sorte e Super Sete.
- Em cada um: o **valor estimado** e a etiqueta **HOJE** (vermelha, pulsando), **AMANHÃ** ou o **dia da semana**.
  Logo depois do sorteio, enquanto a Caixa não divulga a estimativa nova, aparece **APURANDO**.
- No canto: nome da lotérica, logo "loterias CAIXA" e a data de hoje.
- **Animações nos valores:** moldura brilhante piscando, borda do card pulsando, valor crescendo e diminuindo,
  reflexo de luz passando e os números "rolando" até o valor (um card por vez, a cada 20 s).
  Nas Configurações: "Brilho nos valores" (em todos / só nas acumuladas / desligado), "Reflexo nos cards" e "Valores rolando".
- **Fundo animado:** luzes, bolinhas, raios, azul pulsando, reflexo, aleatório ou parado.

---

## Controle remoto

| Botão | Ação |
|---|---|
| **OK** (toque) | Atualizar as estimativas agora |
| **OK** (segurar 2 s) ou **MENU** | Abrir as **Configurações** |
| **VOLTAR** (2x) | Sair do app |

### Configurações na TV
Na **primeira vez** que o app abre, as Configurações aparecem sozinhas. Dá para escolher:

- **Nome da lotérica** (e uma 2ª linha opcional) e uma **linha pequena** (ex.: telefone)
- **Fonte do nome**, **fonte dos valores** e **fonte dos jogos** (24 opções do Google Fonts)
- **Logo "loterias CAIXA"**: mostrar ou esconder
- **Brilho nos valores**, **Reflexo nos cards**, **Valores rolando** e **Fundo animado**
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
   https://github.com/akhi77777/APPTVESTIMATIVAS/releases/latest/download/painel-estimativas.apk
   ```
4. O app **Painel de Estimativas** aparece na tela inicial da TV.

**Abrir sozinho ao ligar a TV:** no Android 9 ou mais antigo já funciona. No Android 10 ou
mais novo, ative **"Sobrepor a outros apps"** para o Painel de Estimativas em
*Configurações → Apps → Acesso especial* (o nome varia por marca).

---

## Atualizações automáticas

Você só mexe no GitHub; as TVs se atualizam sozinhas:

| O que você mudou | Como chega nas TVs |
|---|---|
| Pasta `web/` (layout, cores, horários, fontes disponíveis) | Em até **1 hora**, sem reinstalar e sem ninguém fazer nada |
| Pasta `app/` (código Android) | O GitHub gera um APK novo; a TV **baixa sozinha** em até 1 hora |

Quando um APK novo é baixado, o Android pode pedir confirmação. Para não cobrir os valores,
o app mostra no rodapé **"Nova versão do app pronta — aperte OK no controle para instalar"**.
Basta apertar OK uma vez. No Android 12 ou mais novo, depois da primeira atualização feita
pelo próprio app, as próximas costumam instalar sem perguntar. Na primeira vez, a TV pode
pedir para permitir que o "Painel de Estimativas" instale apps: é só permitir.

**Segurança:**
- Se uma versão nova do painel não abrir direito em 60 s, o app volta sozinho para a anterior.
- O app só aceita um APK novo se for do mesmo app, mais novo e assinado com a mesma chave.

---

## Ajustar o painel (pasta `web/`)

| Arquivo | Para que serve |
|---|---|
| `config.js` | **Onde mexer:** fontes de dados, horários, ordem dos cards, cores, personalização padrão, lista de fontes. |
| `app.js` | O "motor" (busca, cache, desenho da grade). Normalmente não precisa mexer. |
| `configuracoes.js` | Tela de Configurações na TV e aviso de atualização. |
| `style.css` | Fontes, cantos e sombras dos cards. |
| `logo.css` | Logo "loterias CAIXA" embutido. |

Exemplos em `config.js`:
- **Ordem dos cards:** `colunas` (cada coluna lista os cards de cima para baixo).
- **Cores:** `cor` (cápsula) e `brilho` (brilho em volta do valor) de cada loteria.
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
