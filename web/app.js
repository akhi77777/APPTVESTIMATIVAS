/* PAINEL DE ESTIMATIVAS — valor estimado do próximo concurso de cada jogo (ES5 para rodar em TVs antigas) */
(function () {
  'use strict';

  var CFG = window.PAINEL_CONFIG;
  var LISTA = [];
  CFG.colunas.forEach(function (c) { c.forEach(function (id) { if (id !== 'LOGO') { CFG.loterias[id].id = id; LISTA.push(CFG.loterias[id]); } }); });
  var IN_APP = location.hostname === 'app.local';
  var CACHE_KEY = 'painel_estimativas_v1';
  var W = 1366, H = 768;
  // tela em pé: TV pendurada na vertical. A TV continua "deitada" para o Android, então o app gira a imagem.
  var GIRO = 0, VERTICAL = false, telaW = 0, telaH = 0;
  var ORDEM_VERTICAL = ['LOGO', 'maismilionaria', 'megasena', 'lotofacil', 'quina', 'lotomania', 'timemania', 'duplasena', 'diadesorte', 'supersete'];
  var DIAS = ['DOMINGO', 'SEGUNDA', 'TERÇA', 'QUARTA', 'QUINTA', 'SEXTA', 'SÁBADO'];
  // Hora certa de Brasília, pega da internet (o relógio de TV antiga costuma estar errado).
  // desvio = quanto somar ao relógio da TV para chegar na hora de Brasília.
  var desvio = 0;
  try { desvio = +localStorage.getItem('painel_estimativas_v1_desvio') || 0; } catch (e) {}
  function agora() { return new Date(Date.now() + desvio); }

  var cache = lerCache();
  var cards = {};
  var estado = { ocupado: false, timer: null, proxima: null, ultimaOk: null, falhas: 0, carregadoEm: agora() };
  try { var ok0 = +localStorage.getItem(CACHE_KEY + '_ok'); if (ok0) estado.ultimaOk = new Date(ok0); } catch (e) {}
  var stage, rodape, aviso, cortina, desloc = { x: 0, y: 0 };
  var CLIENTE = {};
  var nomeCentro = null, dataCentro = null, escalaAtual = 1;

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
  function numero(v) {
    if (typeof v === 'number') return v;
    var s = String(v || '0');
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    var n = parseFloat(s.replace(/[^\d.\-]/g, ''));
    return isNaN(n) ? 0 : n;
  }
  function milhar(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function reais(v) {
    var c = Math.round(numero(v) * 100);
    var int = Math.floor(c / 100), dec = String(c % 100);
    if (dec.length < 2) dec = '0' + dec;
    return milhar(int) + ',' + dec;
  }
  function parseData(s) { // dd/mm/aaaa -> Date
    var m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(s || '');
    return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null;
  }
  function z(n) { return (n < 10 ? '0' : '') + n; }
  function hhmm(d) { return z(d.getHours()) + ':' + z(d.getMinutes()); }
  function minutosDe(str) { var p = String(str).split(':'); return (+p[0]) * 60 + (+p[1] || 0); }
  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function mistura(hex, alvo, f) { // f>0 clareia, f<0 escurece
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, t = f > 0 ? 255 : 0, k = Math.abs(f);
    return 'rgb(' + Math.round(r + (t - r) * k) + ',' + Math.round(g + (t - g) * k) + ',' + Math.round(b + (t - b) * k) + ')';
  }
  function clara(hex) { // cor clara (amarelo, verde-limão...): precisa de mais contraste
    var n = parseInt(hex.slice(1), 16);
    return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.6;
  }
  function px(e, x, y, w, h) { e.style.left = x + 'px'; e.style.top = y + 'px'; e.style.width = w + 'px'; e.style.height = h + 'px'; }
  function atrasoAnim(e, s) { e.style.webkitAnimationDelay = s; e.style.animationDelay = s; }

  /* ---------------- rede ---------------- */
  function httpGet(url) {
    return new Promise(function (ok, falha) {
      var x = new XMLHttpRequest();
      // Dentro do app, o pedido passa pelo Android (sem bloqueio de CORS)
      x.open('GET', IN_APP ? '/proxy?u=' + encodeURIComponent(url) : url, true);
      x.timeout = 20000;
      x.onload = function () {
        if (x.status >= 200 && x.status < 300) {
          try { ok(JSON.parse(x.responseText.replace(/^\uFEFF/, ''))); } catch (e) { falha(new Error('resposta inválida')); }
        } else falha(new Error('HTTP ' + x.status));
      };
      x.onerror = function () { falha(new Error('sem conexão')); };
      x.ontimeout = function () { falha(new Error('tempo esgotado')); };
      x.send();
    });
  }

  var LEITORES = {
    caixa: function (j) {
      return { concurso: j.numero | 0, proxData: j.dataProximoConcurso || '', acumulado: !!j.acumulado,
        estimativa: numero(j.valorEstimadoProximoConcurso) };
    },
    guidi: function (j) {
      return { concurso: j.concurso | 0, proxData: j.dataProximoConcurso || '', acumulado: !!j.acumulou,
        estimativa: numero(j.valorEstimadoProximoConcurso) };
    }
  };
  function valido(d) { return d && d.concurso > 0; }

  /* ---------- resultado atrasado ---------- */
  function sorteioEsperado(d) {
    var dt = parseData(d && d.proxData);
    if (!dt) return null;
    var hs = CFG.horarioSorteio || { domingo: '11:00', semana: '21:00' };
    var m = minutosDe(dt.getDay() === 0 ? hs.domingo : hs.semana);
    dt.setHours(Math.floor(m / 60), m % 60, 0, 0);
    return dt;
  }
  function atrasado(d) {
    var e = sorteioEsperado(d);
    if (!e) return false;
    var passou = (agora().getTime() - e.getTime()) / 60000;
    return passou >= (CFG.atrasoMin || 60) && passou <= (CFG.atrasoMaxHoras || 72) * 60;
  }
  function algumAtrasado() {
    for (var i = 0; i < LISTA.length; i++) { var c = cache[LISTA[i].id]; if (c && atrasado(c.d)) return true; }
    return false;
  }

  function pedir(f, url) {
    var tentativa = function () {
      return httpGet(url).then(function (j) { var d = LEITORES[f.tipo](j); d.fonte = f.nome; return valido(d) ? d : null; });
    };
    var p = tentativa();
    if (f.tipo === 'caixa') p = p.then(null, function () { // a Caixa às vezes falha na 1ª tentativa
      return new Promise(function (ok) { setTimeout(ok, 3000); }).then(tentativa);
    });
    return p.then(null, function () { return null; });
  }

  function buscarLoteria(lot) {
    var atual = cache[lot.id] && cache[lot.id].d;
    var pedidos = [];
    CFG.fontes.forEach(function (f) {
      pedidos.push(pedir(f, f.url.replace('{id}', lot.id)));
      if (atual && f.urlConcurso && atrasado(atual)) {
        pedidos.push(pedir(f, f.urlConcurso.replace('{id}', lot.id).replace('{n}', atual.concurso + 1)));
      }
    });
    return Promise.all(pedidos).then(function (lista) {
      var melhor = null;
      lista.forEach(function (d) {
        if (!d) return;
        if (!melhor || d.concurso > melhor.concurso || (d.concurso === melhor.concurso && !melhor.estimativa && d.estimativa)) melhor = d;
      });
      return melhor;
    });
  }

  /* ---------------- quando é o sorteio: HOJE / AMANHÃ / dia da semana ---------------- */
  function quando(d) {
    var dt = parseData(d && d.proxData);
    if (!dt) return { t: '', c: '' };
    var hoje = agora(); hoje.setHours(0, 0, 0, 0);
    var dias = Math.round((dt.getTime() - hoje.getTime()) / 86400000);
    if (dias < 0) return { t: 'APURANDO', c: 'pend' };
    if (dias === 0) return { t: 'HOJE', c: 'hoje' };
    if (dias === 1) return { t: 'AMANHÃ', c: 'amanha' };
    if (dias < 7) return { t: DIAS[dt.getDay()], c: 'dia' };
    return { t: d.proxData.substr(0, 5), c: 'dia' };
  }

  /* ---------------- desenho ---------------- */
  function aplicarGiro() {
    var vw = window.innerWidth, vh = window.innerHeight, b = document.body, t = '';
    if (GIRO) {
      // a página inteira (painel, fundo, avisos e configurações) fica "em pé" dentro da tela deitada
      telaW = vh; telaH = vw;
      t = GIRO > 0 ? 'translate(' + vw + 'px,0px) rotate(90deg)' : 'translate(0px,' + vh + 'px) rotate(-90deg)';
      b.style.position = 'fixed'; b.style.left = '0px'; b.style.top = '0px';
      b.style.width = vh + 'px'; b.style.height = vw + 'px';
      b.style.webkitTransformOrigin = b.style.transformOrigin = '0 0';
    } else { telaW = vw; telaH = vh; }
    b.style.webkitTransform = b.style.transform = t;
  }
  function escala() {
    var s = Math.min(telaW / W, telaH / H);
    escalaAtual = s;
    var x = (telaW - W * s) / 2 + desloc.x * s, y = (telaH - H * s) / 2 + desloc.y * s;
    var t = 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')';
    stage.style.webkitTransform = t;
    stage.style.transform = t;
  }

  var nCards = 0;
  function montarCard(lot, x, y, w, h) {
    var card = { lot: lot, w: w, h: h, mostrado: null };
    var box = el('div', 'card', stage);
    px(box, x, y, w, h);
    box.style.borderRadius = (h / 2) + 'px';
    // em cima a cor da faixa do nome, embaixo a cor do corpo do cartão (como no cartaz oficial)
    // (cores cheias: na TV, cores clareadas ficam pálidas)
    box.style.background = 'linear-gradient(180deg, ' + lot.cor + ' 0%, ' + lot.cor + ' 40%, ' + mistura(lot.cor2 || lot.cor, '', -0.18) + ' 100%)';
    // brilho de vidro na parte de cima
    var vidro = el('div', 'vidro', box);
    px(vidro, h * 0.3, 3, w - h * 0.6, h * 0.36);
    vidro.style.borderRadius = (h * 0.3) + 'px';

    // área branca: aba do dia (em cima, à direita) + barra do valor (embaixo)
    var pl = Math.round(h * 0.26), pr = Math.round(h * 0.2), ph = Math.round(h * 0.45), pt = Math.round(h * 0.47);
    var pw = w - pl - pr;
    var tl = Math.round(w * 0.60), tt = Math.round(h * 0.1), tw = w - pr - tl, th = pt - tt + Math.round(ph / 2);

    var glow = el('div', 'estim-glow', box);  // moldura que pisca em volta do valor
    px(glow, pl, pt, pw, ph);
    glow.style.borderRadius = (ph / 2) + 'px';
    glow.style.boxShadow = '0 0 0 3px ' + lot.brilho + ', 0 0 12px 5px ' + lot.brilho + ', 0 0 24px 9px ' + rgba(lot.brilho, 0.8);
    atrasoAnim(glow, (-(nCards * 0.23) % 0.9).toFixed(2) + 's');

    var aba = el('div', 'aba', box);
    px(aba, tl, tt, tw, th);
    aba.style.borderRadius = Math.round(h * 0.2) + 'px ' + Math.round(h * 0.2) + 'px 0 0';
    var pilula = el('div', 'pilula', box);
    px(pilula, pl, pt, pw, ph);
    pilula.style.borderRadius = (ph / 2) + 'px';

    var tag = el('div', 'tag', box);
    px(tag, tl + 6, tt, tw - 12, pt - tt);
    tag.style.lineHeight = (pt - tt) + 'px';
    var jogo = el('div', 'jogo', box);
    px(jogo, Math.round(h * 0.32), Math.round(h * 0.03), tl - Math.round(h * 0.32) - 8, pt - Math.round(h * 0.03));
    jogo.style.lineHeight = (pt - Math.round(h * 0.03)) + 'px';
    jogo.appendChild(document.createTextNode(lot.nome));
    if (lot.corNome) { jogo.style.color = lot.corNome; jogo.style.textShadow = '0 1px 2px rgba(255,255,255,0.5)'; }
    else if (clara(lot.cor)) jogo.style.textShadow = '0 2px 3px rgba(0,0,0,0.45), 0 0 8px rgba(0,0,0,0.25)'; // branco em fundo claro

    var val = el('div', 'valor', pilula);
    var rs = el('span', 'rs', val); rs.appendChild(document.createTextNode('R$'));
    rs.style.color = lot.corNome || mistura(lot.cor, '', clara(lot.cor) ? -0.38 : -0.12); // "R$" na cor do jogo, como no cartaz
    var num = el('span', 'num', val);
    val.style.lineHeight = ph + 'px';

    var borda = el('div', 'brilho-borda', box);
    borda.style.borderRadius = (h / 2) + 'px';
    // borda fina piscando; sem névoa clara por dentro do card (deixava as cores pálidas na TV)
    borda.style.boxShadow = 'inset 0 0 0 3px ' + lot.brilho + ', inset 0 0 7px ' + rgba(lot.brilho, 0.45);
    atrasoAnim(borda, (-(nCards * 0.4) % 1.6).toFixed(2) + 's');
    var ref = el('div', 'brilho', box);
    ref.style.borderRadius = (h / 2) + 'px';
    var luz = el('div', 'brilho-luz', ref);
    atrasoAnim(luz, (-(nCards * 1.3) % 7).toFixed(1) + 's'); // cada card brilha num momento diferente
    atrasoAnim(val, (-(nCards * 0.35) % 1.6).toFixed(2) + 's');
    atrasoAnim(tag, (-(nCards * 0.3) % 1.2).toFixed(2) + 's');
    nCards++;

    card.box = box; card.tag = tag; card.val = val; card.num = num; card.jogo = jogo; card.ph = ph; card.pw = pw;

    // "ACUMULOU!" em vermelho, inclinado, ao lado do nome do jogo (só nos acumulados)
    var acum = el('div', 'acumulou', box);
    px(acum, 0, Math.round(h * 0.03), 10, pt - Math.round(h * 0.03));
    acum.style.lineHeight = (pt - Math.round(h * 0.03)) + 'px';
    var acTxt = el('span', 'acumulou-txt', acum);
    acTxt.appendChild(document.createTextNode('ACUMULOU!'));
    atrasoAnim(acTxt, (-(nCards * 0.31) % 1).toFixed(2) + 's');
    card.acum = acum; card.acTxt = acTxt; card.tl = tl;
    var jl = Math.round(h * 0.32);
    card.jogoNormal = [jl, tl - jl - 8];
    cards[lot.id] = card;
  }

  /* ---------- bloco com o nome da lotérica, logo "loterias CAIXA" e a data ---------- */
  function montarCentro(x, y, w, h) {
    var c = el('div', 'centro', stage);
    px(c, x, y, w, h);
    var temSub = !!CLIENTE.subtitulo, temCaixa = CLIENTE.logoCaixa !== false;
    var lw = Math.round(w * 0.6), dw = w - lw - 10;
    var linhas = String(CLIENTE.nome || '').split(/\n|\|/);
    var hCaixa = temCaixa ? Math.round(h * 0.5) : 0, hSub = temSub ? 20 : 0;
    var hNome = h - hCaixa - hSub - 4;
    var ne = el('div', 'nome', c);
    px(ne, 0, 0, lw, hNome);
    nomeCentro = { el: ne, h: hNome, linhas: linhas, sozinho: linhas.length === 1 && !temSub };
    if (CLIENTE.corNome) ne.style.color = CLIENTE.corNome;
    if (temSub) {
      var sub = el('div', 'subtitulo', c);
      px(sub, 0, hNome, lw, hSub);
      sub.appendChild(document.createTextNode(CLIENTE.subtitulo));
    }
    if (temCaixa) {
      // imagem em logo.css: marca nova "loterias caixa" (trevo + duas linhas), 540x181
      var lc = el('div', 'logo-caixa logo', c);
      px(lc, 0, h - hCaixa, lw, hCaixa);
      var esc = Math.min(lw / 540, hCaixa / 181);
      lc.style.backgroundSize = Math.round(540 * esc) + 'px ' + Math.round(181 * esc) + 'px';
      lc.style.backgroundPosition = 'center center';
    }
    var dh = Math.round(h * 0.94);
    var dp = el('div', 'data', c);
    px(dp, lw + 10, Math.round((h - dh) / 2), dw, dh);
    dp.style.borderRadius = Math.round(dh * 0.24) + 'px';
    var dd = el('div', 'data-dia', dp), dn = el('div', 'data-num', dp);
    // embaixo da data: hora e temperatura da cidade
    var dl = el('div', 'data-linha', dp), dhora = el('span', 'data-hora', dl), dsep = el('span', 'data-sep', dl), dtemp = el('span', 'data-temp', dl);
    dataCentro = { dia: dd, num: dn, linha: dl, hora: dhora, sep: dsep, temp: dtemp, h: dh, w: dw };
    escreverData();
    ajustarNome();
  }
  function escreverData() {
    if (!dataCentro) return;
    var d = agora();
    dataCentro.dia.innerHTML = ''; dataCentro.num.innerHTML = '';
    dataCentro.dia.appendChild(document.createTextNode(DIAS[d.getDay()]));
    dataCentro.num.appendChild(document.createTextNode(z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear()));
    dataCentro.dia.style.fontSize = Math.round(dataCentro.h * 0.16) + 'px';
    dataCentro.num.style.fontSize = Math.round(dataCentro.h * 0.28) + 'px';
    caber(dataCentro.num, dataCentro.w - 24);
    escreverHora();
  }
  function escreverHora() {
    if (!dataCentro) return;
    var d = agora(), c = dataCentro;
    c.hora.innerHTML = ''; c.sep.innerHTML = ''; c.temp.innerHTML = '';
    c.hora.appendChild(document.createTextNode(hhmm(d)));
    if (clima.temp !== null) {
      c.sep.appendChild(document.createTextNode('•'));
      c.temp.appendChild(document.createTextNode(clima.temp + '°C'));
    }
    c.linha.style.fontSize = Math.round(c.h * 0.25) + 'px';
    caber(c.linha, c.w - 24);
  }

  /* ---------- hora certa pela internet ---------- */
  var FONTES_HORA = [
    'https://timeapi.io/api/time/current/zone?timeZone=America%2FSao_Paulo',
    'https://worldtimeapi.org/api/timezone/America/Sao_Paulo'
  ];
  function sincronizarHora(i) {
    i = i || 0;
    if (i >= FONTES_HORA.length) return; // nenhuma respondeu: fica com o relógio da TV
    var t0 = Date.now();
    httpGet(FONTES_HORA[i]).then(function (j) {
      // "2026-12-02T00:14:23..." = hora de Brasília
      var m = /(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/.exec((j && (j.dateTime || j.datetime)) || '');
      if (!m) throw new Error('sem hora');
      var t1 = Date.now();
      var brasilia = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() + (t1 - t0) / 2;
      desvio = Math.round(brasilia - t1);
      try { localStorage.setItem('painel_estimativas_v1_desvio', String(desvio)); } catch (e) {}
      escreverData();
      LISTA.forEach(function (l) { desenhar(l.id, false); }); // HOJE / AMANHÃ com a data certa
    }).then(null, function () { sincronizarHora(i + 1); });
  }

  /* ---------- temperatura da cidade (Open-Meteo: grátis, sem cadastro) ---------- */
  var clima = { temp: null, cidade: '', lat: null, lon: null };
  var UFS = { AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal',
    ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais',
    PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte',
    RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins' };
  function acharCidade(texto) {
    // aceita "Cidade", "Cidade - UF", "Cidade/UF" ou "Cidade, UF"
    var partes = texto.split(/\s*[,\/]\s*|\s+-\s+/), nome = partes[0], uf = (partes[1] || '').toUpperCase();
    var guardado = null;
    try { guardado = JSON.parse(localStorage.getItem(CACHE_KEY + '_cidade') || 'null'); } catch (e) {}
    if (guardado && guardado.texto === texto) return Promise.resolve(guardado);
    return httpGet('https://geocoding-api.open-meteo.com/v1/search?count=10&language=pt&format=json&name=' + encodeURIComponent(nome))
      .then(function (j) {
        var lista = (j && j.results) || [], achou = null;
        for (var i = 0; i < lista.length && !achou; i++) {
          var r = lista[i];
          if (r.country_code === 'BR' && (!uf || !UFS[uf] || r.admin1 === UFS[uf])) achou = r;
        }
        if (!achou) achou = lista[0];
        if (!achou) return null;
        var g = { texto: texto, lat: achou.latitude, lon: achou.longitude };
        try { localStorage.setItem(CACHE_KEY + '_cidade', JSON.stringify(g)); } catch (e) {}
        return g;
      });
  }
  function atualizarClima() {
    var texto = String(CLIENTE.cidade || '').replace(/^\s+|\s+$/g, '');
    if (!texto) { clima.temp = null; escreverHora(); return; }
    acharCidade(texto).then(function (g) {
      if (!g) return null;
      return httpGet('https://api.open-meteo.com/v1/forecast?current=temperature_2m&timezone=auto&latitude=' + g.lat + '&longitude=' + g.lon);
    }).then(function (j) {
      var t = j && j.current && j.current.temperature_2m;
      if (typeof t === 'number') { clima.temp = Math.round(t); escreverHora(); }
    }).then(null, function () { /* sem internet: mantém a última temperatura */ });
  }
  function escreverNome(linhas) {
    var e = nomeCentro.el;
    e.innerHTML = '';
    linhas.forEach(function (t, i) { if (i) el('br', null, e); e.appendChild(document.createTextNode(t)); });
    e.style.lineHeight = (nomeCentro.h / linhas.length) + 'px';
  }
  function maiorLetra(linhas) {
    var e = nomeCentro.el;
    escreverNome(linhas);
    var cabe = function (t) { e.style.fontSize = t + 'px'; return e.scrollWidth <= e.clientWidth + 0.5 && e.scrollHeight <= e.clientHeight + 0.5; };
    var min = 6, max = Math.floor(nomeCentro.h / linhas.length * 1.05);
    while (max - min > 0.5) { var meio = (min + max) / 2; if (cabe(meio)) min = meio; else max = meio; }
    return Math.floor(min * 2) / 2;
  }
  function ajustarNome() {
    if (!nomeCentro) return;
    var linhas = nomeCentro.linhas, melhor = linhas, tam = maiorLetra(linhas);
    var texto = linhas[0] || '', meio = texto.length / 2, corte = -1;
    if (nomeCentro.sozinho) {
      for (var i = 0; i < texto.length; i++) if (texto.charAt(i) === ' ' && (corte < 0 || Math.abs(i - meio) < Math.abs(corte - meio))) corte = i;
      if (corte > 0) {
        var duas = [texto.slice(0, corte), texto.slice(corte + 1)], t2 = maiorLetra(duas);
        if (t2 > tam * 1.08) { melhor = duas; tam = t2; }
      }
    }
    escreverNome(melhor);
    nomeCentro.el.style.fontSize = tam + 'px';
  }

  /* ---------- fontes personalizadas (Google Fonts, guardadas na TV) ---------- */
  var SISTEMA = ['sans-serif', 'serif', 'monospace', 'sans-serif-condensed'];
  function urlFonte(nome, pesos) {
    return 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(nome).replace(/%20/g, '+') +
      (pesos ? ':wght@' + pesos : '') + '&display=swap';
  }
  function baixarTexto(url) {
    return new Promise(function (ok, falha) {
      var x = new XMLHttpRequest();
      x.open('GET', IN_APP ? '/cache?u=' + encodeURIComponent(url) : url, true);
      x.timeout = 20000;
      x.onload = function () { x.status === 200 ? ok(x.responseText) : falha(new Error('HTTP ' + x.status)); };
      x.onerror = x.ontimeout = function () { falha(new Error('rede')); };
      x.send();
    });
  }
  /* Fonte oficial das Loterias CAIXA: CAIXA Std. O app não guarda cópia dela no GitHub: a TV baixa do próprio
     site de Loterias da Caixa (os mesmos arquivos que o site usa) e guarda na memória da TV, para funcionar sem internet.
     Pesos usados no painel: [arquivo, peso no CSS]. A mais forte da Caixa é a ExtraBold (800). */
  var FONTES_CAIXA = {
    'CAIXA Std': { url: 'https://loterias.caixa.gov.br/Style%20Library/fonts/CAIXAStd-{p}.woff',
      pesos: [['Regular', '400'], ['Bold', '700'], ['ExtraBold', '800']] }
  };
  function baixarBinario(url) {
    return new Promise(function (ok, falha) {
      var x = new XMLHttpRequest();
      x.open('GET', IN_APP ? '/proxy?u=' + encodeURIComponent(url) : url, true);
      x.responseType = 'arraybuffer';
      x.timeout = 30000;
      x.onload = function () { x.status === 200 && x.response && x.response.byteLength > 1000 ? ok(x.response) : falha(new Error('HTTP ' + x.status)); };
      x.onerror = x.ontimeout = function () { falha(new Error('rede')); };
      x.send();
    });
  }
  function paraTexto(buf) {
    var b = new Uint8Array(buf), t = '';
    for (var i = 0; i < b.length; i += 8192) t += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
    return btoa(t);
  }
  function deTexto(t) {
    var d = atob(t), b = new Uint8Array(d.length);
    for (var i = 0; i < d.length; i++) b[i] = d.charCodeAt(i);
    return b.buffer;
  }
  function carregarFonteCaixa(nome) {
    var def = FONTES_CAIXA[nome];
    if (!window.FontFace || !window.Promise || !document.fonts || !document.fonts.add) return Promise.reject(new Error('sem FontFace'));
    return Promise.all(def.pesos.map(function (p) {
      var chave = 'fonte_' + nome.replace(/\W/g, '') + '_' + p[0], guardada = null;
      try { guardada = localStorage.getItem(chave); } catch (e) {}
      var dados = guardada ? Promise.resolve(deTexto(guardada)) : baixarBinario(def.url.replace('{p}', p[0])).then(function (buf) {
        try { localStorage.setItem(chave, paraTexto(buf)); } catch (e) {}
        return buf;
      });
      return dados.then(function (buf) {
        return new FontFace(nome, buf, { weight: p[1], style: 'normal' }).load();
      }).then(function (f) { document.fonts.add(f); return true; }, function () {
        try { localStorage.removeItem(chave); } catch (e) {} // cópia estragada ou sem internet: tenta de novo na próxima vez
        return false;
      });
    })).then(function (r) {
      if (r.indexOf(true) < 0) throw new Error('a fonte da Caixa não carregou');
    });
  }
  var fontesPedidas = {};
  function carregarFonte(nome) {
    if (!nome || SISTEMA.indexOf(nome) >= 0) return Promise.resolve();
    if (FONTES_CAIXA[nome]) {
      // sem a fonte da Caixa (sem internet na primeira vez), usa as fontes de reserva do painel
      if (!fontesPedidas[nome]) fontesPedidas[nome] = carregarFonteCaixa(nome).then(null, function () {
        delete fontesPedidas[nome];
        return Promise.all([carregarFonte('Nunito'), carregarFonte('Roboto Condensed')]);
      });
      return fontesPedidas[nome];
    }
    // tenta com os pesos fortes; se a fonte não tiver, pega o que houver
    return baixarTexto(urlFonte(nome, '400;700;900')).then(null, function () { return baixarTexto(urlFonte(nome, '400;700')); })
      .then(null, function () { return baixarTexto(urlFonte(nome)); })
      .then(function (css) {
        if (IN_APP) css = css.replace(/url\((https:\/\/fonts\.gstatic\.com[^)]+)\)/g, function (m, u) {
          return 'url(/cache?u=' + encodeURIComponent(u) + ')';
        });
        var st = el('style', null, document.head);
        st.appendChild(document.createTextNode(css));
      }).then(null, function () { /* sem internet e sem cópia: usa a fonte padrão */ });
  }
  function familia(nome, reserva) { return nome ? "'" + nome.replace(/'/g, '') + "', " + reserva : reserva; }
  function aplicarFontes() {
    var base = "'Roboto Condensed', 'sans-serif-condensed', Roboto, Arial, sans-serif";
    var tit = "'Nunito', 'sans-serif', Arial, sans-serif";
    var css = '.stage .valor, .stage .tag, .stage .data, .stage .rodape, .stage .letreiro { font-family: ' + familia(CLIENTE.fonte, base) + '; }\n' +
      '.stage .jogo { font-family: ' + familia(CLIENTE.fonteTitulos, tit) + '; }\n' +
      '.stage .centro .nome, .stage .centro .subtitulo { font-family: ' + familia(CLIENTE.fonteNome || CLIENTE.fonteTitulos, tit) + '; }\n';
    var st = el('style', null, document.head);
    st.appendChild(document.createTextNode(css));
    var nomes = [CLIENTE.fonte, CLIENTE.fonteTitulos, CLIENTE.fonteNome].filter(function (n, i, a) { return n && a.indexOf(n) === i; });
    return Promise.all(nomes.map(carregarFonte)).then(function () {
      var redesenhar = function () { medirTudo(); ajustarNome(); escreverData(); };
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(redesenhar);
      setTimeout(redesenhar, 2500);
    });
  }

  /* ---------- fundo animado (escolhido nas configurações) ---------- */
  var fundoEl = null;
  function sorteio(i) { var x = Math.sin(i * 12.9898 + 1) * 43758.5453; return x - Math.floor(x); }
  function svgRaios(cor, id, forca) {
    cor = cor || '#fff'; id = id || 'gr'; forca = forca || 0.4;
    var s = '<svg viewBox="-100 -100 200 200" preserveAspectRatio="none"><defs><radialGradient id="' + id + '">' +
      '<stop offset="0" stop-color="' + cor + '" stop-opacity="' + forca + '"/><stop offset="0.6" stop-color="' + cor + '" stop-opacity="' + (forca / 3).toFixed(2) + '"/>' +
      '<stop offset="1" stop-color="' + cor + '" stop-opacity="0"/></radialGradient></defs><g fill="url(#' + id + ')">';
    for (var i = 0; i < 18; i++) {
      var a1 = i * 20 * Math.PI / 180, a2 = (i * 20 + 9) * Math.PI / 180;
      s += '<path d="M0 0L' + (100 * Math.cos(a1)).toFixed(1) + ' ' + (100 * Math.sin(a1)).toFixed(1) +
        'L' + (100 * Math.cos(a2)).toFixed(1) + ' ' + (100 * Math.sin(a2)).toFixed(1) + 'Z"/>';
    }
    return s + '</g></svg>';
  }
  // estrelinhas piscando espalhadas pelo fundo (aparecem entre os cards e nas bordas)
  var ESTRELA = '<svg viewBox="-10 -10 20 20"><path d="M0-10C1 -2 2 -1 10 0C2 1 1 2 0 10C-1 2 -2 1 -10 0C-2 -1 -1 -2 0-10Z" fill="#fff"/></svg>';
  var CORES_ESTRELA = ['#ffffff', '#fff6a8', '#a8f0ff', '#ffd200'];
  var CORES_BOLA = ['255,210,0', '95,227,255', '255,90,200', '140,255,120'];
  function estrelas(n) {
    for (var i = 0; i < n; i++) {
      var e = el('div', 'f-estrela', fundoEl), t = 14 + sorteio(i + 300) * 26, dur = 1.1 + sorteio(i + 400) * 1.6;
      e.innerHTML = ESTRELA.replace('#fff"', CORES_ESTRELA[i % CORES_ESTRELA.length] + '"');
      e.style.width = t + 'px'; e.style.height = t + 'px';
      e.style.left = (sorteio(i + 500) * 98) + '%'; e.style.top = (sorteio(i + 600) * 98) + '%';
      e.style.webkitAnimationDuration = e.style.animationDuration = dur.toFixed(2) + 's';
      atrasoAnim(e, (-sorteio(i + 700) * dur).toFixed(2) + 's');
    }
  }
  var FUNDOS = ['festa', 'luzes', 'bolhas', 'raios', 'respirar', 'reflexo'], fundoAtual = '', tFundo = null, vezFundo = 0;
  function desenharFundo(tipo) {
    fundoAtual = tipo;
    fundoEl.innerHTML = '';
    var i, b, t, dur;
    if (tipo === 'festa') {
      // cor do fundo trocando entre azul e roxo, dois leques de luz girando, clarão piscando e estrelinhas
      el('div', 'f-cor', fundoEl);
      el('div', 'f-raios f-raios-a', fundoEl).innerHTML = svgRaios('#ffe14d', 'gr-a', 0.55);
      el('div', 'f-raios f-raios-b', fundoEl).innerHTML = svgRaios('#5fe3ff', 'gr-b', 0.45);
      el('div', 'f-clarao', fundoEl);
      el('div', 'f-reflexo', fundoEl);
      estrelas(45);
    }
    else if (tipo === 'luzes') for (i = 0; i < 3; i++) el('div', 'f-luz f-luz' + i, fundoEl);
    else if (tipo === 'bolhas') for (i = 0; i < 16; i++) {
      b = el('div', 'f-bola', fundoEl);
      t = 4 + sorteio(i) * 8; dur = 8 + sorteio(i + 50) * 9;
      var cb = CORES_BOLA[i % CORES_BOLA.length]; // bolinhas coloridas
      b.style.background = 'radial-gradient(circle at 35% 30%, rgba(255,255,255,0.85) 0%, rgba(' + cb + ',0.5) 30%, rgba(' + cb + ',0.18) 62%, rgba(' + cb + ',0) 71%)';
      b.style.width = t + 'vh'; b.style.height = t + 'vh';
      b.style.left = (sorteio(i + 99) * 96) + '%';
      b.style.webkitAnimationDuration = b.style.animationDuration = dur.toFixed(1) + 's';
      atrasoAnim(b, (-sorteio(i + 7) * dur).toFixed(1) + 's');
    }
    else if (tipo === 'raios') {
      el('div', 'f-raios', fundoEl).innerHTML = svgRaios('#ffe14d', 'gr', 0.5);
      el('div', 'f-raios f-raios-b', fundoEl).innerHTML = svgRaios('#ff6ad5', 'gr-c', 0.4);
    }
    else if (tipo === 'respirar') { el('div', 'f-respira', fundoEl); el('div', 'f-respira f-respira2', fundoEl); }
    else if (tipo === 'reflexo') { el('div', 'f-reflexo', fundoEl); el('div', 'f-reflexo f-reflexo-cor', fundoEl); }
    if (tipo !== 'festa' && tipo !== 'nenhum') {
      // todos os fundos animados: cor de base trocando entre azul e roxo, e estrelinhas
      var cor = document.createElement('div');
      cor.className = 'f-cor';
      fundoEl.insertBefore(cor, fundoEl.firstChild);
      estrelas(25);
    }
  }
  // "Aleatório": sorteia um fundo e troca por outro a cada 10 minutos, apagando e acendendo devagar
  window.trocarFundo = function (tipo) {
    if (!fundoEl) return;
    clearInterval(tFundo); tFundo = null;
    var vez = ++vezFundo;
    fundoEl.style.opacity = '1';
    tipo = tipo || 'festa';
    if (tipo !== 'aleatorio') { desenharFundo(tipo); return; }
    desenharFundo(FUNDOS[Math.floor(Math.random() * FUNDOS.length)]);
    tFundo = setInterval(function () {
      var opcoes = FUNDOS.filter(function (f) { return f !== fundoAtual; });
      var novo = opcoes[Math.floor(Math.random() * opcoes.length)];
      fundoEl.style.opacity = '0';
      setTimeout(function () { if (vez !== vezFundo) return; desenharFundo(novo); fundoEl.style.opacity = '1'; }, 1600);
    }, 10 * 60000);
  };

  /* ---------- letreiro: o recado da lotérica correndo embaixo ---------- */
  var LETREIRO_H = 38;
  function montarLetreiro(texto, x, y, w, h) {
    var faixa = el('div', 'letreiro', stage);
    px(faixa, x, y, w, h);
    faixa.style.borderRadius = (h / 2) + 'px';
    var trilho = el('div', 'letreiro-trilho', faixa);
    trilho.style.lineHeight = h + 'px';
    trilho.style.fontSize = Math.round(h * 0.66) + 'px';
    // o texto se repete até passar do dobro da largura; a animação anda metade do trilho e volta sem emenda
    var metade = el('span', 'letreiro-metade', trilho), n = 0;
    do {
      var t = el('span', 'letreiro-txt', metade); t.appendChild(document.createTextNode(texto.toUpperCase()));
      el('span', 'letreiro-estrela', metade).appendChild(document.createTextNode('★'));
      n++;
    } while (larguraTexto(metade) < w && n < 30);
    trilho.appendChild(metade.cloneNode(true));
    var dur = Math.max(8, larguraTexto(metade) / 110); // cerca de 110 px por segundo
    trilho.style.webkitAnimationDuration = trilho.style.animationDuration = dur.toFixed(1) + 's';
  }

  function montar() {
    fundoEl = el('div', 'fundo', document.body);
    window.trocarFundo(CLIENTE.fundo);
    stage = el('div', 'stage', document.body);
    stage.style.width = W + 'px'; stage.style.height = H + 'px';
    var g = CFG.grade, cols = CFG.colunas;
    var cw = (W - 2 * g.margem - (cols.length - 1) * g.espaco) / cols.length;
    var nlin = 0;
    cols.forEach(function (c) { nlin = Math.max(nlin, c.length); });
    var recado = String(CLIENTE.recado || '').replace(/^\s+|\s+$/g, '');
    var base = recado ? g.base + LETREIRO_H + 8 : g.base; // o letreiro ocupa uma faixa embaixo
    var lh = (H - g.topo - base - (nlin - 1) * g.entreLinhas) / nlin;
    if (VERTICAL) {
      // em pé: nome da lotérica + data em cima e os jogos um embaixo do outro
      var ordem = (CFG.ordemVertical || ORDEM_VERTICAL).filter(function (id) { return id === 'LOGO' || CFG.loterias[id]; });
      var nj = ordem.length - (ordem.indexOf('LOGO') >= 0 ? 1 : 0), hc = 168, vx = g.margem, vw = W - 2 * g.margem, vy = g.topo;
      var vh = (H - g.topo - base - hc - nj * g.entreLinhas) / nj;
      ordem.forEach(function (id) {
        if (id === 'LOGO') { montarCentro(vx, Math.round(vy), vw, hc); vy += hc + g.entreLinhas; }
        else { CFG.loterias[id].id = id; montarCard(CFG.loterias[id], vx, Math.round(vy), vw, Math.round(vh)); vy += vh + g.entreLinhas; }
      });
      cols = [];
    }
    cols.forEach(function (col, ci) {
      var x = Math.round(g.margem + ci * (cw + g.espaco)), w = Math.round(cw);
      col.forEach(function (id, i) {
        var y = Math.round(g.topo + i * (lh + g.entreLinhas)), h = Math.round(lh);
        if (id === 'LOGO') montarCentro(x, y, w, h);
        else { CFG.loterias[id].id = id; montarCard(CFG.loterias[id], x, y, w, h); }
      });
    });
    if (recado) montarLetreiro(recado, g.margem, H - g.base - LETREIRO_H, W - 2 * g.margem, LETREIRO_H);
    rodape = el('div', 'rodape', stage);
    rodape.style.width = W + 'px';
    rodape.style.top = (H - g.base + 3) + 'px';
    if (!CFG.mostrarRodape) rodape.style.display = 'none';
    aviso = el('div', 'aviso', document.body);
    cortina = el('div', 'cortina', document.body);
  }

  // largura real do texto (sem a ampliação da tela)
  function larguraTexto(div) {
    if (!document.createRange) return div.scrollWidth;
    var r = document.createRange();
    r.selectNodeContents(div);
    var b = r.getBoundingClientRect();
    return (GIRO ? b.height : b.width) / (escalaAtual || 1); // com a tela girada, a largura do texto aparece na altura
  }
  // diminui a letra até o texto caber na largura
  function caber(div, largura) {
    var tam = parseFloat(div.style.fontSize) || 10, guarda = 0;
    while (larguraTexto(div) > largura + 0.5 && tam > 6 && guarda++ < 120) { tam -= 1; div.style.fontSize = tam + 'px'; }
  }

  /* ---------- valor: tamanho da letra e números "rolando" ---------- */
  function escreverValor(card, texto) {
    card.num.innerHTML = '';
    card.num.appendChild(document.createTextNode(texto));
  }
  function medirValor(card) {
    // o tamanho da letra é medido com o valor final, para não "pular" durante a contagem
    var final = card.final || '';
    var guarda = card.num.firstChild ? card.num.firstChild.nodeValue : '';
    escreverValor(card, final);
    card.val.style.fontSize = Math.round(card.ph * 0.86) + 'px';
    caber(card.val, card.pw - card.ph * 0.5);
    escreverValor(card, guarda);
  }
  function medirTudo() {
    LISTA.forEach(function (l) {
      var c = cards[l.id];
      medirValor(c);
      medirJogo(c);
      c.tag.style.fontSize = Math.round(c.h * 0.28) + 'px';
      caber(c.tag, parseFloat(c.tag.style.width) - 10);
    });
  }

  function medirJogo(c) {
    // o nome de todos os jogos começa no mesmo ponto, à esquerda, para ficarem alinhados um embaixo do outro;
    // nos acumulados, o "ACUMULOU!" vem logo depois do nome
    var L = Math.round(c.h * 0.26), larg = c.tl - L - 8;
    c.jogo.style.left = L + 'px'; c.jogo.style.width = larg + 'px';
    c.jogo.style.fontSize = Math.round(c.h * 0.33) + 'px';
    if (!c.comAcum) { caber(c.jogo, larg); return; }
    larg = c.tl + Math.round(c.h * 0.06) - L;
    c.acTxt.style.fontSize = Math.round(c.h * 0.19) + 'px';
    var la = c.acTxt.offsetWidth, vao = 8, cabe = larg - la - vao;
    c.jogo.style.width = cabe + 'px';
    caber(c.jogo, cabe);
    var ln = Math.min(cabe, Math.ceil(larguraTexto(c.jogo)) + 2);
    c.jogo.style.width = ln + 'px';
    c.acum.style.left = (L + ln + vao) + 'px'; c.acum.style.width = (la + 4) + 'px';
  }

  var raf = window.requestAnimationFrame || window.webkitRequestAnimationFrame || function (f) { return setTimeout(function () { f(Date.now()); }, 40); };
  function rolar(card, de, ate) {
    card.rolando = (card.rolando || 0) + 1;
    var vez = card.rolando, t0 = Date.now(), dur = 1800;
    function passo() {
      if (vez !== card.rolando) return;
      var p = Math.min(1, (Date.now() - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      var v = de + (ate - de) * e;
      escreverValor(card, p < 1 ? milhar(Math.floor(v / 1000) * 1000) + ',00' : reais(ate));
      if (p < 1) raf(passo);
    }
    passo();
  }
  function mostrarValor(card, valor, animar) {
    var antes = card.mostrado;
    card.mostrado = valor;
    card.final = valor > 0 ? reais(valor) : 'APURANDO...';
    medirValor(card);
    card.val.className = 'valor' + (valor > 0 ? '' : ' pend');
    if (valor > 0 && animar && CLIENTE.contagem !== false) rolar(card, antes > 0 && antes < valor ? antes : valor * 0.55, valor);
    else { card.rolando = (card.rolando || 0) + 1; escreverValor(card, card.final); }
  }

  function modoBrilho() {
    var b = CLIENTE.brilho;
    if (b === false || b === 'nao') return '';
    if (b === 'acumuladas') return 'acumuladas';
    return 'todos';
  }

  function desenhar(lotId, animar) {
    var card = cards[lotId], d = cache[lotId] && cache[lotId].d;
    var modo = modoBrilho();
    var brilha = !!(d && d.estimativa > 0 && (modo === 'todos' || (modo === 'acumuladas' && d.acumulado)));
    card.box.className = 'card' + (brilha ? ' brilha' : '') + (CLIENTE.reflexo !== false ? ' reflexo' : '');
    var temSelo = !!(d && d.acumulado && d.estimativa > 0 && CLIENTE.selo !== false);
    if (temSelo) card.box.className += ' acum';
    if (temSelo !== !!card.comAcum) { card.comAcum = temSelo; medirJogo(card); }
    var q = d ? quando(d) : { t: '', c: '' };
    if (d && atrasado(d) && q.c !== 'hoje') q = { t: 'APURANDO', c: 'pend' };
    card.tag.innerHTML = '';
    card.tag.appendChild(document.createTextNode(q.t));
    card.tag.className = 'tag ' + q.c;
    if (!d) { card.mostrado = null; card.final = 'CARREGANDO...'; card.val.className = 'valor pend'; escreverValor(card, card.final); medirValor(card); return; }
    if (card.mostrado !== d.estimativa) mostrarValor(card, d.estimativa, animar);
  }

  function desenharTudo(animar) { LISTA.forEach(function (l) { desenhar(l.id, animar); }); medirTudo(); atualizarRodape(); }

  // de tempos em tempos, um card por vez "rola" o valor de novo (chama atenção sem bagunçar a tela)
  var vezRolar = 0;
  function rolarProximo() {
    if (CLIENTE.contagem === false) return;
    for (var k = 0; k < LISTA.length; k++) {
      var c = cards[LISTA[vezRolar++ % LISTA.length].id];
      if (c.mostrado > 0) { rolar(c, c.mostrado * 0.55, c.mostrado); return; }
    }
  }

  function atualizarRodape() {
    if (!rodape) return;
    var t;
    if (estado.ultimaOk) {
      t = 'Atualizado ' + (estado.ultimaOk.toDateString() === agora().toDateString() ? 'às ' :
        estado.ultimaOk.getDate() + '/' + (estado.ultimaOk.getMonth() + 1) + ' ') + hhmm(estado.ultimaOk);
    } else t = 'Buscando estimativas...';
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
    var d = agora(), m = d.getHours() * 60 + d.getMinutes(), dia = d.getDay();
    var lista = CFG.pico || [];
    for (var i = 0; i < lista.length; i++) {
      var p = lista[i];
      if (p.dias && p.dias.length && p.dias.indexOf(dia) < 0) continue;
      if (m >= minutosDe(p.inicio) && m <= minutosDe(p.fim)) return true;
    }
    return false;
  }
  function agendar() {
    clearTimeout(estado.timer);
    var min = (emPico() || algumAtrasado()) ? CFG.intervaloPicoMin : CFG.intervaloNormalMin;
    estado.proxima = new Date(agora().getTime() + min * 60000);
    estado.timer = setTimeout(atualizarTudo, min * 60000);
    atualizarRodape();
  }
  function atualizarTudo() {
    if (estado.ocupado) return;
    estado.ocupado = true;
    var falhas = 0, fila = LISTA.slice(), ativos = 0, PARALELO = 3;
    function terminou() {
      estado.ocupado = false;
      estado.falhas = falhas;
      if (falhas < LISTA.length) {
        estado.ultimaOk = agora();
        try { localStorage.setItem(CACHE_KEY + '_ok', String(estado.ultimaOk.getTime())); } catch (e) {}
      }
      agendar();
    }
    function proxima() {
      if (!fila.length) { if (ativos === 0) terminou(); return; }
      var lot = fila.shift();
      ativos++;
      buscarLoteria(lot).then(function (d) {
        var atual = cache[lot.id] && cache[lot.id].d;
        if (!d) falhas++;
        else if (!atual || d.concurso > atual.concurso || (d.concurso === atual.concurso && JSON.stringify(d) !== JSON.stringify(atual))) {
          cache[lot.id] = { d: d, em: Date.now() };
          salvarCache();
        }
        desenhar(lot.id, true);
      }).then(null, function () { falhas++; }).then(function () { ativos--; proxima(); });
    }
    for (var k = 0; k < PARALELO; k++) proxima();
  }

  function verificarRecarga() {
    var ag = agora(), alvo = minutosDe(CFG.recarregarDiariamenteAs || '05:00');
    if (ag.toDateString() !== estado.carregadoEm.toDateString() && ag.getHours() * 60 + ag.getMinutes() >= alvo) location.reload();
  }

  /* ---------------- proteção da tela ---------------- */
  // Protetor anti burn-in (escolhido nas Configurações):
  //  - a tela inteira anda devagar alguns pixels, em volta, para nenhum contorno ficar parado no mesmo lugar;
  //  - de tempos em tempos uma faixa de cores (preto, branco, vermelho, verde, azul) passa por toda a tela.
  var NIVEIS_BURNIN = {
    normal: { px: 8, min: 2, limpezaMin: 60 },
    forte: { px: 14, min: 1, limpezaMin: 20 },
    desligado: { px: 0, min: 0, limpezaMin: 0 }
  };
  function nivelBurnin() {
    var n = CLIENTE.antiBurnin === false ? 'desligado' : CLIENTE.antiBurnin;
    return NIVEIS_BURNIN[n] || NIVEIS_BURNIN.normal;
  }
  var PASSOS = [[0, 0], [1, 1], [2, 0], [1, -1], [0, -2], [-1, -1], [-2, 0], [-1, 1], [0, 2]], passo = 0;
  function deslocar() {
    var m = nivelBurnin().px;
    if (!m) return;
    passo = (passo + 1) % PASSOS.length;
    desloc.x = PASSOS[passo][0] * m / 2; desloc.y = PASSOS[passo][1] * m / 2;
    escala();
  }
  function telaOcupada() {
    return (cortina && cortina.style.display === 'block') || !!document.querySelector('.cfg-fundo');
  }
  var limpando = false;
  window.limparTela = function () {
    if (limpando || telaOcupada()) return;
    limpando = true;
    var v = el('div', 'limpeza', document.body);
    el('div', 'limpeza-faixa', v);
    setTimeout(function () { if (v.parentNode) v.parentNode.removeChild(v); limpando = false; }, 9000);
  };
  function verificarCortina() {
    var hor = CFG.protecaoTela && CFG.protecaoTela.telaPretaHorario, ligar = false;
    if (hor && hor.de && hor.ate) {
      var d = agora(), m = d.getHours() * 60 + d.getMinutes(), a = minutosDe(hor.de), b = minutosDe(hor.ate);
      ligar = a <= b ? (m >= a && m < b) : (m >= a || m < b);
    }
    cortina.style.display = ligar ? 'block' : 'none';
  }

  window.forceRefresh = function () {
    cortina.style.display = 'none';
    mostrarAviso('Atualizando estimativas...');
    clearTimeout(estado.timer);
    atualizarTudo();
  };
  window.addEventListener('resize', function () { if (stage) { aplicarGiro(); escala(); } });
  window.carregarFonte = carregarFonte; // usado pela tela de Configurações (prévia das fontes)

  /** Liga o painel com a personalização da lotérica. */
  window.iniciarPainel = function (cliente) {
    if (stage) return;
    CLIENTE = cliente || CFG.cliente || {};
    if (CLIENTE.telaPreta !== undefined) {
      CFG.protecaoTela = CFG.protecaoTela || {};
      CFG.protecaoTela.telaPretaHorario = CLIENTE.telaPreta;
    }
    GIRO = CLIENTE.orientacao === 'direita' ? 90 : CLIENTE.orientacao === 'esquerda' ? -90 : 0;
    aplicarGiro();
    if (GIRO) document.documentElement.className += ' girado';
    VERTICAL = telaH > telaW;
    if (VERTICAL) { W = 768; H = 1366; }
    montar();
    escala();
    aplicarFontes();
    desenharTudo(true);
    atualizarTudo();
    verificarCortina();
    setInterval(function () {
      atualizarRodape(); verificarRecarga(); verificarCortina(); escreverData();
      LISTA.forEach(function (l) { desenhar(l.id, true); }); // HOJE / AMANHÃ mudam à meia-noite
      if (algumAtrasado() && estado.proxima && estado.proxima - agora().getTime() > CFG.intervaloPicoMin * 60000 && !estado.ocupado) {
        clearTimeout(estado.timer); atualizarTudo();
      }
    }, 60000);
    setInterval(rolarProximo, 20000);
    setInterval(escreverHora, 5000);
    atualizarClima();
    setInterval(atualizarClima, 15 * 60000);
    sincronizarHora();
    setInterval(function () { sincronizarHora(0); }, 3 * 3600000);
    var nb = nivelBurnin();
    if (nb.px) setInterval(deslocar, nb.min * 60000);
    if (nb.limpezaMin) setInterval(window.limparTela, nb.limpezaMin * 60000);
    // a tela anda devagar (o movimento não aparece como um "pulo"); liga depois de montar para não animar a abertura
    setTimeout(function () { stage.className += ' stage-movel'; }, 1500);
  };
})();
