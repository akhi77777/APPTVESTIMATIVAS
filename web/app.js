/* CAMATTI LOTERIAS — painel de resultados (ES5 para rodar em TVs antigas) */
(function () {
  'use strict';

  var CFG = window.PAINEL_CONFIG;
  var LISTA = [];
  CFG.colunas.forEach(function (c) { c.forEach(function (id) { if (id !== 'LOGO') { CFG.loterias[id].id = id; LISTA.push(CFG.loterias[id]); } }); });
  var IN_APP = location.hostname === 'app.local';
  var CACHE_KEY = 'camatti_resultados_v1';
  var W = 1366, H = 768, PAD = 1;
  var DIAS = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];

  var cache = lerCache();
  var cards = {};
  var estado = { ocupado: false, timer: null, proxima: null, ultimaOk: null, falhas: 0, carregadoEm: new Date() };
  try { var ok0 = +localStorage.getItem(CACHE_KEY + '_ok'); if (ok0) estado.ultimaOk = new Date(ok0); } catch (e) {}
  var stage, rodape, aviso, cortina, desloc = { x: 0, y: 0 };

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
    var x = (window.innerWidth - W * s) / 2 + desloc.x * s, y = (window.innerHeight - H * s) / 2 + desloc.y * s;
    var t = 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')';
    stage.style.webkitTransform = t;
    stage.style.transform = t;
  }

  /* ---------- geometria: a "máscara" desenhada sobre uma grade ---------- */
  var CAB = 30, PAD_T = 8, PAD_B = 9, PAD_X = 10, LOGO_H = 84;
  var ALTURA = { p: 19, rotulo: 16, dezenas: 36, trevos: 36, bilhete: 44 };
  var BARRA = { p: 14, dezenas: 30, trevos: 30, bilhete: 36 };

  function tipoBase(t) {
    if (t === 'flex') return 'flex';
    if (t.indexOf('rotulo:') === 0) return 'rotulo';
    if (t === 'dezenas' || t === 'dezenas2') return 'dezenas';
    if (t === 'trevos') return 'trevos';
    if (t === 'grade') return 'grade';
    if (/^bilhete\d$/.test(t)) return 'bilhete';
    return 'p';
  }
  function alturaLinha(lot, t) {
    var b = tipoBase(t);
    if (b === 'flex') return 0;
    if (b === 'grade') return gradeLinhas(lot) * 34 + 6;
    return ALTURA[b];
  }
  function gradeLinhas(lot) { return lot.id === 'lotomania' ? 4 : 3; }
  function alturaNatural(lot) {
    if (lot === 'LOGO') return LOGO_H;
    var h = CAB + PAD_T + PAD_B;
    lot.linhas.forEach(function (t) { h += alturaLinha(lot, t); });
    return h;
  }
  function clarear(hex, f) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    r = Math.round(r + (255 - r) * f); g = Math.round(g + (255 - g) * f); b = Math.round(b + (255 - b) * f);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  function trevoSvg(cor) {
    return '<svg viewBox="0 0 24 24" width="22" height="22"><g fill="' + cor + '">' +
      '<circle cx="8" cy="8" r="5"/><circle cx="16" cy="8" r="5"/><circle cx="8" cy="16" r="5"/>' +
      '<circle cx="16" cy="16" r="5"/></g><circle cx="12" cy="12" r="2.2" fill="rgba(0,0,0,0.15)"/></svg>';
  }

  function novaBarra(card, lot, tipo, x, y, w, h) {
    var div = el('div', 'slot', stage);
    div.style.left = x + 'px'; div.style.top = y + 'px';
    div.style.width = w + 'px'; div.style.height = h + 'px';
    div.style.borderRadius = (h >= 40 ? 10 : h >= 25 ? 8 : h / 2) + 'px';
    div.style.color = lot.texto;
    card.slots.push({ tipo: tipo, el: div, w: w, h: h });
  }

  function montarCard(lot, x, y, w, h) {
    var card = { lot: lot, slots: [] };
    var box = el('div', 'card', stage);
    box.style.left = x + 'px'; box.style.top = y + 'px';
    box.style.width = w + 'px'; box.style.height = h + 'px';
    box.style.background = lot.corpo;
    var cab = el('div', 'cab', box);
    cab.style.background = lot.cabecalho;
    var aba = el('div', 'aba', cab);
    aba.style.background = clarear(lot.cabecalho, 0.28);
    aba.innerHTML = trevoSvg(lot.tituloCor || '#ffffff');
    var tit = el('div', 'titulo', cab);
    tit.style.color = lot.tituloCor || '#ffffff';
    tit.appendChild(document.createTextNode(lot.nome));

    // espaço extra (se o card esticar) é dividido entre as linhas "flex"
    var nat = alturaNatural(lot), extra = Math.max(0, h - nat);
    var nflex = lot.linhas.filter(function (t) { return t === 'flex'; }).length;
    var nlin = lot.linhas.length - nflex;
    // parte da sobra vira um respiro maior entre as linhas (até +5 px cada); o resto vai para os "flex"
    var porLinha = nflex ? Math.min(5, (extra * 0.7) / nlin) : extra / nlin;
    var porFlex = nflex ? (extra - porLinha * nlin) / nflex : 0;

    var cy = y + CAB + PAD_T, ix = x + PAD_X, iw = w - 2 * PAD_X;
    lot.linhas.forEach(function (t) {
      var b = tipoBase(t), lh = alturaLinha(lot, t);
      if (b === 'flex') { cy += porFlex; return; }
      lh += porLinha;
      var bh = b === 'grade' ? alturaLinha(lot, t) - 6 : (BARRA[b] || 0);
      var by = Math.round(cy + (lh - bh) / 2);
      if (t === 'concurso|data') {
        var meio = Math.floor((iw - 6) / 2);
        novaBarra(card, lot, 'concurso', ix, by, meio, bh);
        novaBarra(card, lot, 'data', ix + iw - meio, by, meio, bh);
      } else if (b === 'rotulo') {
        var r = el('div', 'rotulo', stage);
        r.style.left = ix + 'px'; r.style.top = Math.round(cy) + 'px';
        r.style.width = iw + 'px'; r.style.height = lh + 'px'; r.style.lineHeight = lh + 'px';
        r.style.color = lot.tituloCor || '#ffffff';
        r.appendChild(document.createTextNode(t.substr(7)));
      } else if (b === 'bilhete') {
        var o = el('div', 'ordinal', stage);
        o.style.left = ix + 'px'; o.style.top = by + 'px'; o.style.height = bh + 'px'; o.style.lineHeight = bh + 'px';
        o.appendChild(document.createTextNode((+t.slice(-1) + 1) + 'º'));
        novaBarra(card, lot, t, ix + 46, by, iw - 46, bh);
      } else if (t === 'status' || t === 'status2') {
        var sw = Math.round(iw * 0.62);
        novaBarra(card, lot, t, ix + Math.round((iw - sw) / 2), by, sw, bh);
      } else if (b === 'trevos') {
        novaBarra(card, lot, t, ix + Math.round((iw - 96) / 2), by, 96, bh);
      } else if (b === 'grade') {
        var gw = Math.min(iw, 5 * 36 + 4);
        novaBarra(card, lot, t, ix + Math.round((iw - gw) / 2), by, gw, bh);
      } else {
        novaBarra(card, lot, t, ix, by, iw, bh);
      }
      cy += lh;
    });
    cards[lot.id] = card;
  }

  function montar() {
    stage = el('div', 'stage', document.body);
    var g = CFG.grade, cols = CFG.colunas;
    var cw = (W - 2 * g.margem - (cols.length - 1) * g.espaco) / cols.length;
    var y0 = g.topo, y1 = H - g.base;
    cols.forEach(function (col, ci) {
      var x = Math.round(g.margem + ci * (cw + g.espaco)), w = Math.round(cw);
      var itens = col.map(function (id) {
        if (id === 'LOGO') return 'LOGO';
        var l = CFG.loterias[id]; l.id = id; return l;
      });
      var y = y0;
      itens.forEach(function (lot, i) {
        var ultimo = i === itens.length - 1;
        var h = ultimo ? (y1 - y) : alturaNatural(lot);
        if (lot === 'LOGO') {
          var lg = el('div', 'logo', stage);
          lg.style.left = x + 'px'; lg.style.top = y + 'px'; lg.style.width = w + 'px'; lg.style.height = h + 'px';
        } else {
          montarCard(lot, x, y, w, h);
        }
        y += h + g.espaco;
      });
    });
    rodape = el('div', 'rodape', stage);
    rodape.style.top = (H - g.base + 4) + 'px';
    if (!CFG.mostrarRodape) rodape.style.display = 'none';
    aviso = el('div', 'aviso', document.body);
    cortina = el('div', 'cortina', document.body);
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

  function desenharTudo() { LISTA.forEach(function (l) { desenhar(l.id); }); atualizarRodape(); }

  function atualizarRodape() {
    if (!rodape) return;
    var t;
    if (estado.ultimaOk) {
      t = 'Atualizado ' + (estado.ultimaOk.toDateString() === new Date().toDateString() ? 'às ' :
        estado.ultimaOk.getDate() + '/' + (estado.ultimaOk.getMonth() + 1) + ' ') + hhmm(estado.ultimaOk);
    }
    else t = 'Buscando resultados...';
    if (estado.falhas > 0) t += '  •  ' + (estado.falhas >= LISTA.length ? 'SEM INTERNET' : estado.falhas + ' sem resposta') + ', exibindo últimos salvos';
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
    var d = new Date(), m = d.getHours() * 60 + d.getMinutes(), dia = d.getDay();
    var lista = CFG.pico && CFG.pico.length !== undefined ? CFG.pico : [CFG.pico];
    for (var i = 0; i < lista.length; i++) {
      var p = lista[i];
      if (!p) continue;
      if (p.dias && p.dias.length && p.dias.indexOf(dia) < 0) continue;
      if (m >= minutosDe(p.inicio) && m <= minutosDe(p.fim)) return true;
    }
    return false;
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
    var falhas = 0, i = 0, lots = LISTA;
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

  /* ---------------- proteção da tela ---------------- */
  var PASSOS = [[0, 0], [1, 1], [2, 0], [1, -1], [0, -2], [-1, -1], [-2, 0], [-1, 1], [0, 2]];
  var passo = 0;
  function deslocar() {
    var p = CFG.protecaoTela || {}, m = p.deslocamentoPx || 0;
    if (!m) return;
    passo = (passo + 1) % PASSOS.length;
    desloc.x = PASSOS[passo][0] * m / 2; desloc.y = PASSOS[passo][1] * m / 2;
    escala();
  }
  function verificarCortina() {
    var hor = CFG.protecaoTela && CFG.protecaoTela.telaPretaHorario;
    var ligar = false;
    if (hor && hor.de && hor.ate) {
      var d = new Date(), m = d.getHours() * 60 + d.getMinutes(), a = minutosDe(hor.de), b = minutosDe(hor.ate);
      ligar = a <= b ? (m >= a && m < b) : (m >= a || m < b);
    }
    cortina.style.display = ligar ? 'block' : 'none';
  }

  window.forceRefresh = function () {
    cortina.style.display = 'none';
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
  verificarCortina();
  setInterval(function () { atualizarRodape(); verificarRecarga(); verificarCortina(); }, 60000);
  setInterval(deslocar, ((CFG.protecaoTela && CFG.protecaoTela.intervaloMin) || 4) * 60000);
  // avisa o app Android que o painel abriu sem erro (usado na atualização automática)
  try { if (window.AppTV && window.AppTV.painelOk) window.AppTV.painelOk(); } catch (e) {}
})();
