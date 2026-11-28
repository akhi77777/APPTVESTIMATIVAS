/* CAMATTI LOTERIAS — painel de resultados (ES5 para rodar em TVs antigas) */
(function () {
  'use strict';

  var CFG = window.PAINEL_CONFIG;
  var IN_APP = location.hostname === 'app.local';
  var CACHE_KEY = 'camatti_resultados_v1';
  var W = 1366, H = 768, PAD = 1;
  var DIAS = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];

  var cache = lerCache();
  var cards = {};
  var estado = { ocupado: false, timer: null, proxima: null, ultimaOk: null, falhas: 0, carregadoEm: new Date() };
  try { var ok0 = +localStorage.getItem(CACHE_KEY + '_ok'); if (ok0) estado.ultimaOk = new Date(ok0); } catch (e) {}
  var stage, rodape, aviso;

  /* ---------------- utilidades ---------------- */
  function el(tag, cls, pai) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (pai) pai.appendChild(e);
    return e;
  }
  function lerCache() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function salvarCache() {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch (e) { /* sem espaço */ }
  }
  function limpa(s) {
    if (s === null || s === undefined) return '';
    return String(s).replace(/\u0000/g, '').replace(/\s+/g, ' ').replace(/\s*\/\s*/g, '/').replace(/^\s+|\s+$/g, '');
  }
  function numero(v) {
    if (typeof v === 'number') return v;
    var s = String(v || '0');
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    var n = parseFloat(s.replace(/[^\d.\-]/g, ''));
    return isNaN(n) ? 0 : n;
  }
  function milhar(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }
  function reais(v) {
    var c = Math.round(numero(v) * 100);
    var int = Math.floor(c / 100), dec = String(c % 100);
    if (dec.length < 2) dec = '0' + dec;
    return 'R$ ' + milhar(int) + ',' + dec;
  }
  function parseData(s) { // dd/mm/aaaa -> Date
    var m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(s || '');
    return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null;
  }
  function dataCurta(s) {
    var d = parseData(s);
    return d ? DIAS[d.getDay()] + ' ' + s.substr(0, 5) : (s || '');
  }
  function hhmm(d) {
    function z(n) { return (n < 10 ? '0' : '') + n; }
    return z(d.getHours()) + ':' + z(d.getMinutes());
  }
  function minutosDe(str) {
    var p = String(str).split(':');
    return (+p[0]) * 60 + (+p[1] || 0);
  }

  /* ---------------- rede ---------------- */
  function httpGet(url) {
    return new Promise(function (ok, falha) {
      var x = new XMLHttpRequest();
      // Dentro do app, o pedido passa pelo Android (sem bloqueio de CORS)
      var alvo = IN_APP ? '/proxy?u=' + encodeURIComponent(url) : url;
      x.open('GET', alvo, true);
      x.timeout = 20000;
      x.onload = function () {
        if (x.status >= 200 && x.status < 300) {
          try { ok(JSON.parse(x.responseText.replace(/^﻿/, ''))); } catch (e) { falha(new Error('resposta inválida')); }
        } else falha(new Error('HTTP ' + x.status));
      };
      x.onerror = function () { falha(new Error('sem conexão')); };
      x.ontimeout = function () { falha(new Error('tempo esgotado')); };
      x.send();
    });
  }

  /* ---------------- conversão das fontes ---------------- */
  var LEITORES = {
    caixa: function (j) {
      return {
        concurso: j.numero | 0,
        data: j.dataApuracao || '',
        proxData: j.dataProximoConcurso || '',
        dezenas: j.listaDezenas || [],
        dezenas2: j.listaDezenasSegundoSorteio || [],
        ordem: j.dezenasSorteadasOrdemSorteio || [],
        trevos: j.trevosSorteados || [],
        extra: limpa(j.nomeTimeCoracaoMesSorte),
        faixas: (j.listaRateioPremio || []).map(function (f) {
          return { desc: f.descricaoFaixa, ganh: f.numeroDeGanhadores | 0, valor: numero(f.valorPremio) };
        }),
        acumulado: !!j.acumulado,
        estimativa: numero(j.valorEstimadoProximoConcurso)
      };
    },
    guidi: function (j) {
      var dz = j.dezenas || [], dz2 = j.dezenas2 || j.dezenasSegundoSorteio || [];
      if (j.loteria === 'duplasena' && dz.length === 12 && !dz2.length) { dz2 = dz.slice(6); dz = dz.slice(0, 6); }
      return {
        concurso: j.concurso | 0,
        data: j.data || '',
        proxData: j.dataProximoConcurso || '',
        dezenas: dz,
        dezenas2: dz2,
        ordem: j.dezenasOrdemSorteio || [],
        trevos: j.trevos || [],
        extra: limpa(j.timeCoracao || j.mesSorte),
        faixas: (j.premiacoes || []).map(function (f) {
          return { desc: f.descricao, ganh: f.ganhadores | 0, valor: numero(f.valorPremio) };
        }),
        acumulado: !!j.acumulou,
        estimativa: numero(j.valorEstimadoProximoConcurso)
      };
    }
  };

  function rateioPendente(d) {
    if (!d.faixas || !d.faixas.length) return true;
    for (var i = 0; i < d.faixas.length; i++) if (d.faixas[i].ganh > 0 || d.faixas[i].valor > 0) return false;
    return true;
  }
  function valido(d) { return d && d.concurso > 0 && (d.dezenas.length > 0 || d.ordem.length > 0); }

  function buscarLoteria(lot) {
    var pedidos = CFG.fontes.map(function (f) {
      return httpGet(f.url.replace('{id}', lot.id)).then(function (j) {
        var d = LEITORES[f.tipo](j);
        d.fonte = f.nome;
        return valido(d) ? d : null;
      }, function () { return null; });
    });
    return Promise.all(pedidos).then(function (lista) {
      var melhor = null;
      lista.forEach(function (d) {
        if (!d) return;
        if (!melhor || d.concurso > melhor.concurso ||
            (d.concurso === melhor.concurso && rateioPendente(melhor) && !rateioPendente(d))) melhor = d;
      });
      return melhor;
    });
  }

  /* ---------------- desenho ---------------- */
  function escala() {
    var s = Math.min(window.innerWidth / W, window.innerHeight / H);
    var x = (window.innerWidth - W * s) / 2, y = (window.innerHeight - H * s) / 2;
    var t = 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')';
    stage.style.webkitTransform = t;
    stage.style.transform = t;
  }

  function montar() {
    stage = el('div', 'stage', document.body);
    var img = el('img', 'mascara', stage);
    img.src = 'mascara.png';
    CFG.loterias.forEach(function (lot) {
      var card = { lot: lot, slots: [] };
      lot.slots.forEach(function (s) {
        var tipo = s[0], x = s[1] - PAD, y = s[2] - PAD, w = s[3] + 2 * PAD, h = s[4] + 2 * PAD;
        var div = el('div', 'slot', stage);
        div.style.left = x + 'px'; div.style.top = y + 'px';
        div.style.width = w + 'px'; div.style.height = h + 'px';
        div.style.borderRadius = (h >= 40 ? 10 : h >= 25 ? 9 : h / 2) + 'px';
        div.style.color = lot.texto;
        card.slots.push({ tipo: tipo, el: div, w: w, h: h });
      });
      cards[lot.id] = card;
    });
    rodape = el('div', 'rodape', stage);
    if (!CFG.mostrarRodape) rodape.style.display = 'none';
    aviso = el('div', 'aviso', document.body);
  }

  function texto(div, t, h, cls) {
    div.innerHTML = '';
    var s = el('span', 'txt' + (cls ? ' ' + cls : ''), div);
    s.appendChild(document.createTextNode(t));
    div.style.fontSize = Math.round(h * 0.78) + 'px';
  }

  function bolas(div, lista, w, h, cor, colunas) {
    div.innerHTML = '';
    div.style.padding = '0';
    var n = lista.length;
    if (!n) return;
    var cols = colunas || n, linhas = Math.ceil(n / cols);
    var cw = w / cols, ch = h / linhas;
    var d = Math.floor(Math.min(cw - (colunas ? 4 : 3), ch - (colunas ? 5 : 4)));
    d = Math.min(d, 30);
    var box = el('div', 'bolas' + (colunas ? ' grade' : ''), div);
    lista.forEach(function (v) {
      var cel = el('div', 'cel', box);
      cel.style.width = cw + 'px'; cel.style.height = ch + 'px';
      var b = el('div', 'bola', cel);
      b.style.width = d + 'px'; b.style.height = d + 'px';
      b.style.lineHeight = d + 'px';
      b.style.fontSize = Math.round(d * 0.56) + 'px';
      b.style.background = cor;
      b.appendChild(document.createTextNode(limpa(v)));
    });
  }

  function linhaFaixa(div, lot, d, i, h) {
    div.innerHTML = '';
    div.style.fontSize = Math.round(h * 0.78) + 'px';
    var f = d.faixas[i];
    var linha = el('div', 'linha', div);
    var a = el('span', 'd', linha), b = el('span', 'g', linha), c = el('span', 'v', linha);
    a.appendChild(document.createTextNode((lot.rotulos && lot.rotulos[i]) || limpa(f && f.desc).toUpperCase()));
    if (!f || rateioPendente(d)) {
      b.appendChild(document.createTextNode('AGUARDANDO RATEIO'));
    } else if (f.ganh === 0) {
      b.appendChild(document.createTextNode('NÃO HOUVE GANHADOR'));
      b.className = 'g zero';
    } else {
      b.appendChild(document.createTextNode(f.ganh === 1 ? '1 GANHADOR' : milhar(f.ganh) + ' GANHADORES'));
      c.appendChild(document.createTextNode(reais(f.valor)));
    }
  }

  function statusTexto(d, idx) {
    if (rateioPendente(d)) return { t: 'APURANDO PRÊMIOS...', c: 'pend' };
    var f = d.faixas[idx];
    if (!f || f.ganh === 0) return { t: 'ACUMULOU!', c: 'acum' };
    return { t: f.ganh === 1 ? '1 GANHADOR!' : milhar(f.ganh) + ' GANHADORES!', c: 'ganhou' };
  }

  function ajustar(div) {
    // diminui a letra até o texto caber na barra
    var tam = parseFloat(div.style.fontSize) || 10, guarda = 0;
    while (div.scrollWidth > div.clientWidth + 0.5 && tam > 5 && guarda++ < 40) {
      tam -= 0.5;
      div.style.fontSize = tam + 'px';
    }
  }

  function desenhar(lotId) {
    var card = cards[lotId], lot = card.lot, d = cache[lotId] && cache[lotId].d;
    card.slots.forEach(function (s) {
      var div = s.el, tipo = s.tipo, m;
      div.className = 'slot';
      if (!d) { div.innerHTML = ''; if (tipo === 'concurso') texto(div, 'CARREGANDO...', s.h); return; }

      if (tipo === 'concurso') texto(div, 'CONCURSO ' + d.concurso, s.h, 'forte');
      else if (tipo === 'data') texto(div, d.data, s.h, 'forte');
      else if (tipo === 'proximo') texto(div, d.proxData ? 'PRÓXIMO: ' + dataCurta(d.proxData) : '', s.h);
      else if (tipo === 'dezenas') bolas(div, d.dezenas, s.w, s.h, lot.bola);
      else if (tipo === 'dezenas2') bolas(div, d.dezenas2, s.w, s.h, lot.bola);
      else if (tipo === 'grade') bolas(div, d.dezenas, s.w, s.h, lot.bola, lot.colunas || 5);
      else if (tipo === 'trevos') bolas(div, d.trevos, s.w, s.h, lot.trevo || lot.bola);
      else if (tipo === 'status' || tipo === 'status2') {
        var st = statusTexto(d, tipo === 'status2' ? 4 : 0);
        texto(div, st.t, s.h, 'forte');
        div.className = 'slot st-' + st.c;
      }
      else if ((m = /^faixa(\d+)$/.exec(tipo))) linhaFaixa(div, lot, d, +m[1], s.h);
      else if (tipo === 'time') texto(div, 'TIME DO CORAÇÃO: ' + (d.extra || '-'), s.h, 'forte');
      else if (tipo === 'mes') texto(div, 'MÊS DA SORTE: ' + (d.extra || '-').toUpperCase(), s.h, 'forte');
      else if ((m = /^bilhete(\d+)$/.exec(tipo))) {
        var bil = (d.ordem.length ? d.ordem : d.dezenas)[+m[1]] || '';
        texto(div, limpa(bil), s.h * 1.05, 'bilhete');
        div.style.color = lot.bola;
      }
      else if ((m = /^premio(\d+)$/.exec(tipo))) {
        var fx = d.faixas[+m[1]];
        texto(div, (lot.rotulos[+m[1]] || '') + (fx && fx.valor ? ':  ' + reais(fx.valor) : ''), s.h, 'forte');
      }
      else if (tipo === 'estimativa') {
        texto(div, d.estimativa > 0 ? 'ESTIMATIVA PRÓXIMO: ' + reais(d.estimativa)
          : (d.proxData ? 'PRÓXIMO SORTEIO: ' + dataCurta(d.proxData) : ''), s.h, 'forte');
      }
      else if (tipo.indexOf('texto:') === 0) texto(div, tipo.substr(6), s.h, 'forte');

      if (tipo !== 'dezenas' && tipo !== 'dezenas2' && tipo !== 'grade' && tipo !== 'trevos') ajustar(div);
    });
  }

  function desenharTudo() { CFG.loterias.forEach(function (l) { desenhar(l.id); }); atualizarRodape(); }

  function atualizarRodape() {
    if (!rodape) return;
    var t;
    if (estado.ultimaOk) {
      t = 'Atualizado ' + (estado.ultimaOk.toDateString() === new Date().toDateString() ? 'às ' :
        estado.ultimaOk.getDate() + '/' + (estado.ultimaOk.getMonth() + 1) + ' ') + hhmm(estado.ultimaOk);
    }
    else t = 'Buscando resultados...';
    if (estado.falhas > 0) t += '  •  ' + (estado.falhas >= CFG.loterias.length ? 'SEM INTERNET' : estado.falhas + ' sem resposta') + ', exibindo últimos salvos';
    if (estado.proxima) t += '  •  próxima busca ' + hhmm(estado.proxima);
    rodape.innerHTML = '';
    rodape.appendChild(document.createTextNode(t));
  }

  function mostrarAviso(t) {
    aviso.innerHTML = '';
    aviso.appendChild(document.createTextNode(t));
    aviso.style.opacity = '1';
    clearTimeout(mostrarAviso.t);
    mostrarAviso.t = setTimeout(function () { aviso.style.opacity = '0'; }, 2500);
  }

  /* ---------------- ciclo de atualização ---------------- */
  function emPico() {
    var d = new Date(), m = d.getHours() * 60 + d.getMinutes();
    return m >= minutosDe(CFG.pico.inicio) && m <= minutosDe(CFG.pico.fim);
  }

  function agendar() {
    clearTimeout(estado.timer);
    var min = emPico() ? CFG.intervaloPicoMin : CFG.intervaloNormalMin;
    estado.proxima = new Date(Date.now() + min * 60000);
    estado.timer = setTimeout(atualizarTudo, min * 60000);
    atualizarRodape();
  }

  function atualizarTudo() {
    if (estado.ocupado) return;
    estado.ocupado = true;
    var falhas = 0, i = 0, lots = CFG.loterias;
    function proxima() {
      if (i >= lots.length) {
        estado.ocupado = false;
        estado.falhas = falhas;
        if (falhas < lots.length) {
          estado.ultimaOk = new Date();
          try { localStorage.setItem(CACHE_KEY + '_ok', String(estado.ultimaOk.getTime())); } catch (e) {}
        }
        agendar();
        return;
      }
      var lot = lots[i++];
      buscarLoteria(lot).then(function (d) {
        var atual = cache[lot.id] && cache[lot.id].d;
        if (!d) { falhas++; }
        else if (!atual || d.concurso > atual.concurso ||
                 (d.concurso === atual.concurso && JSON.stringify(d) !== JSON.stringify(atual))) {
          cache[lot.id] = { d: d, em: Date.now() };
          desenhar(lot.id);
          salvarCache();
        }
      }).then(proxima, proxima);
    }
    proxima();
  }

  function verificarRecarga() {
    var agora = new Date();
    var alvo = minutosDe(CFG.recarregarDiariamenteAs || '05:00');
    var m = agora.getHours() * 60 + agora.getMinutes();
    if (agora.toDateString() !== estado.carregadoEm.toDateString() && m >= alvo) location.reload();
  }

  window.forceRefresh = function () {
    mostrarAviso('Atualizando resultados...');
    clearTimeout(estado.timer);
    atualizarTudo();
  };

  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;
    if (k === 13 || k === 23 || k === 82) window.forceRefresh(); // OK / Enter / R
  });

  window.addEventListener('resize', escala);

  montar();
  escala();
  desenharTudo();
  atualizarTudo();
  setInterval(function () { atualizarRodape(); verificarRecarga(); }, 60000);
})();
