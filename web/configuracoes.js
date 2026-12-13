/*
 * Configurações na própria TV, com o controle remoto.
 *  - Segure OK por 2 segundos (ou aperte MENU) para abrir.
 *  - ▲▼ escolhe a linha, ◀▶ muda a opção, OK digita / confirma, VOLTAR fecha.
 * O que a lotérica escolher fica guardado na TV.
 */
(function () {
  'use strict';

  var CFG = window.PAINEL_CONFIG;
  var app = window.AppTV || null;
  var KEY = 'estimativas_cliente_v1';

  // avisa o Android que a página abriu sem erro (usado na atualização automática)
  try { if (app && app.painelOk) app.painelOk(); } catch (e) {}

  function ler() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function gravar(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} }
  function copia(o) { return JSON.parse(JSON.stringify(o || {})); }
  function mesclar(a, b) { var r = copia(a); for (var k in b) if (b.hasOwnProperty(k)) r[k] = b[k]; return r; }
  function el(tag, cls, pai, texto) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (texto !== undefined) e.appendChild(document.createTextNode(texto));
    if (pai) pai.appendChild(e);
    return e;
  }

  var salvo = ler();
  // fundo novo "Festa": as TVs que estavam no fundo antigo (Luzes suaves) passam para ele uma vez
  try {
    if (!localStorage.getItem('estimativas_fundo_festa')) {
      if (salvo && salvo.fundo === 'luzes') { salvo.fundo = 'festa'; gravar(salvo); }
      localStorage.setItem('estimativas_fundo_festa', '1');
    }
  } catch (e) {}
  // fonte oficial: as TVs já configuradas passam uma vez para a CAIXA Std (dá para trocar de novo nas Configurações)
  try {
    if (!localStorage.getItem('estimativas_fonte_caixa')) {
      if (salvo) { salvo.fonte = salvo.fonteTitulos = salvo.fonteNome = 'CAIXA Std'; gravar(salvo); }
      localStorage.setItem('estimativas_fonte_caixa', '1');
    }
  } catch (e) {}
  var cliente = mesclar(CFG.cliente || {}, salvo || {});
  window.iniciarPainel(cliente);

  /* ---------------- aviso de atualização do app ---------------- */
  var barra = el('div', 'atualiz', document.body), estadoAviso = '', tAviso;
  window.avisoAtualizacao = function (o) {
    if (!o) return;
    estadoAviso = o.estado || '';
    barra.innerHTML = '';
    barra.appendChild(document.createTextNode(o.texto || ''));
    barra.className = 'atualiz' + (estadoAviso === 'confirmar' ? ' confirmar' : '');
    barra.style.display = 'block';
    clearTimeout(tAviso);
    if (estadoAviso === 'ok' || estadoAviso === 'erro') tAviso = setTimeout(esconderAviso, 15000);
    // segurança: se o download ou a instalação não terminar, o aviso não fica parado cobrindo a tabela
    else if (estadoAviso === 'baixando' || estadoAviso === 'instalando')
      tAviso = setTimeout(function () {
        window.avisoAtualizacao({ estado: 'erro', texto: 'A atualização não terminou. O app tenta de novo mais tarde.' });
      }, estadoAviso === 'baixando' ? 300000 : 180000);
  };
  function esconderAviso() { barra.style.display = 'none'; estadoAviso = ''; }
  try { var av = app && app.avisoApk && app.avisoApk(); if (av) window.avisoAtualizacao(JSON.parse(av)); } catch (e) {}

  /* ---------------- tela de configurações ---------------- */
  var HORARIOS = [null, { de: '19:00', ate: '07:00' }, { de: '20:00', ate: '07:00' }, { de: '21:00', ate: '07:00' },
                  { de: '22:00', ate: '06:00' }, { de: '23:00', ate: '06:00' }];
  function textoHorario(h) { return h ? 'Das ' + +h.de.slice(0, 2) + 'h às ' + +h.ate.slice(0, 2) + 'h' : 'Desligada'; }
  var FONTES = CFG.fontesDisponiveis || ['Roboto Condensed', 'Roboto'];

  var aberto = false, fundo = null, itens = [], foco = 0, rascunho = null;

  function campos() {
    var partes = String(rascunho.nome || '').split('|');
    return [
      { tipo: 'texto', id: 'nome1', rotulo: 'Nome da lotérica', valor: partes[0] || '' },
      { tipo: 'texto', id: 'nome2', rotulo: '2ª linha do nome (opcional)', valor: partes.slice(1).join(' ') },
      { tipo: 'texto', id: 'subtitulo', rotulo: 'Linha pequena (opcional)', valor: rascunho.subtitulo || '' },
      { tipo: 'texto', id: 'recado', rotulo: 'Letreiro (vazio = sem letreiro)', valor: rascunho.recado || '' },
      { tipo: 'texto', id: 'cidade', rotulo: 'Cidade da temperatura (ex.: Canoas - RS)', valor: rascunho.cidade || '' },
      { tipo: 'fonte', id: 'fonteNome', rotulo: 'Fonte do nome' },
      { tipo: 'fonte', id: 'fonte', rotulo: 'Fonte dos valores' },
      { tipo: 'fonte', id: 'fonteTitulos', rotulo: 'Fonte dos jogos' },
      { tipo: 'opcao', id: 'orientacao', rotulo: 'Posição da tela', valores: ['horizontal', 'direita', 'esquerda'],
        textos: ['Horizontal (deitada)', 'Vertical (em pé) — gira ↻', 'Vertical (em pé) — gira ↺'] },
      { tipo: 'opcao', id: 'logoCaixa', rotulo: 'Logo "loterias CAIXA"', valores: [true, false], textos: ['Mostrar', 'Esconder'] },
      { tipo: 'opcao', id: 'brilho', rotulo: 'Brilho nos valores', valores: ['todos', 'acumuladas', false],
        textos: ['Em todos os jogos', 'Só nas acumuladas', 'Desligado'] },
      { tipo: 'opcao', id: 'selo', rotulo: 'Destaque "ACUMULOU!"', valores: [true, false], textos: ['Ligado', 'Desligado'] },
      { tipo: 'opcao', id: 'reflexo', rotulo: 'Reflexo nos cards', valores: [true, false], textos: ['Ligado', 'Desligado'] },
      { tipo: 'opcao', id: 'contagem', rotulo: 'Valores rolando', valores: [true, false], textos: ['Ligado', 'Desligado'] },
      { tipo: 'opcao', id: 'fundo', rotulo: 'Fundo animado', valores: ['festa', 'luzes', 'bolhas', 'raios', 'respirar', 'reflexo', 'aleatorio', 'nenhum'],
        textos: ['Festa (pisca bastante)', 'Luzes suaves', 'Bolinhas subindo', 'Raios girando', 'Azul pulsando', 'Reflexo passando', 'Aleatório (troca a cada 10 min)', 'Parado'] },
      { tipo: 'opcao', id: 'antiBurnin', rotulo: 'Protetor anti burn-in', valores: ['normal', 'forte', false],
        textos: ['Normal (a tela anda e limpa a cada 1 h)', 'Forte (anda mais e limpa a cada 20 min)', 'Desligado'] },
      { tipo: 'opcao', id: 'telaPreta', rotulo: 'Tela preta à noite', valores: HORARIOS, textos: HORARIOS.map(textoHorario) }
    ].concat(app && app.abrirSozinho ? [{ tipo: 'sozinho', id: 'sozinho', rotulo: 'Abrir sozinho ao ligar a TV' }] : [])
     .concat(app && app.abrirAjustes ? [{ tipo: 'sozinho', id: 'wifi', rotulo: 'Internet da TV (Wi-Fi / cabo)' },
       { tipo: 'sozinho', id: 'tv', rotulo: 'Configurações da TV Box' }] : []);
  }

  /* "Abrir sozinho ao ligar a TV": o Android só deixa com a permissão "sobrepor a outros apps" */
  var semOpcaoSozinho = false;
  function textoSozinho(it) {
    if (it && (it.id === 'wifi' || it.id === 'tv')) return semAjustes[it.id] ? 'Esta TV não deixa abrir por aqui' : 'Aperte OK para abrir';
    var ligado = false;
    try { ligado = app.abrirSozinho(); } catch (e) {}
    if (ligado) return 'Ligado ✓';
    return semOpcaoSozinho ? 'Esta TV não tem essa opção' : 'Desligado — aperte OK para ligar';
  }
  var semAjustes = {};
  function liberarSozinho(it) {
    if (it.id === 'wifi' || it.id === 'tv') { // abre as configurações do Android (internet / TV Box)
      var aj = '';
      try { aj = app.abrirAjustes(it.id); } catch (e) {}
      if (aj === 'semOpcao') { semAjustes[it.id] = true; desenharValor(it); }
      return;
    }
    var r = '';
    try { r = app.liberarAbrirSozinho(); } catch (e) {}
    if (r === 'semOpcao') semOpcaoSozinho = true;
    desenharValor(it);
  }
  // ao voltar da tela de permissão do Android, mostra se ficou ligado
  window.aoVoltarAoApp = function () {
    itens.forEach(function (it) { if (it.tipo === 'sozinho') desenharValor(it); });
  };

  function valorOpcao(it) {
    var atual = rascunho[it.id];
    if (it.id === 'logoCaixa' || it.id === 'reflexo' || it.id === 'contagem' || it.id === 'selo') atual = atual !== false;
    if (it.id === 'brilho') atual = (atual === false || atual === 'acumuladas') ? atual : 'todos';
    for (var i = 0; i < it.valores.length; i++) if (JSON.stringify(it.valores[i]) === JSON.stringify(atual === undefined ? null : atual)) return i;
    return 0;
  }

  function desenharValor(it) {
    it.valorEl.innerHTML = '';
    if (it.tipo === 'fonte') {
      var nome = rascunho[it.id] || FONTES[0];
      var s = el('span', 'cfg-amostra', it.valorEl, nome);
      s.style.fontFamily = "'" + nome + "', sans-serif";
      if (window.carregarFonte) window.carregarFonte(nome);
    } else if (it.tipo === 'opcao') {
      el('span', null, it.valorEl, it.textos[valorOpcao(it)]);
    } else if (it.tipo === 'sozinho') {
      el('span', null, it.valorEl, textoSozinho(it));
    }
  }

  function trocar(it, passo) {
    if (it.tipo === 'fonte') {
      var i = FONTES.indexOf(rascunho[it.id]);
      i = (i + passo + FONTES.length) % FONTES.length;
      rascunho[it.id] = FONTES[i];
    } else if (it.tipo === 'opcao') {
      var j = (valorOpcao(it) + passo + it.valores.length) % it.valores.length;
      rascunho[it.id] = it.valores[j];
      if (it.id === 'fundo' && window.trocarFundo) window.trocarFundo(rascunho.fundo); // mostra na hora, atrás da tela
    }
    desenharValor(it);
  }

  function marcar(n) {
    if (!itens.length) return;
    foco = (n + itens.length) % itens.length;
    itens.forEach(function (it, i) { it.el.className = it.el.className.replace(/ foco/g, '') + (i === foco ? ' foco' : ''); });
    // se a lista não couber na tela, rola até a linha escolhida
    var cx = fundo && fundo.firstChild;
    if (cx && cx.getBoundingClientRect) {
      var r = itens[foco].el.getBoundingClientRect(), rc = cx.getBoundingClientRect();
      if (r.bottom > rc.bottom - 8) cx.scrollTop += r.bottom - rc.bottom + 8;
      else if (r.top < rc.top + 8) cx.scrollTop -= rc.top + 8 - r.top;
    }
  }

  function lerCampos() {
    itens.forEach(function (it) { if (it.input) it.valor = it.input.value; });
    var v = {};
    itens.forEach(function (it) { if (it.tipo === 'texto') v[it.id] = String(it.valor || '').replace(/\|/g, ' ').trim(); });
    rascunho.nome = (v.nome1 || 'SUA LOTÉRICA') + (v.nome2 ? '|' + v.nome2 : '');
    rascunho.subtitulo = v.subtitulo;
    rascunho.recado = v.recado;
    rascunho.cidade = v.cidade;
  }

  function abrir() {
    if (aberto) return;
    aberto = true;
    rascunho = copia(cliente);
    fundo = el('div', 'cfg-fundo', document.body);
    var cx = el('div', 'cfg-caixa', fundo);
    el('div', 'cfg-titulo', cx, salvo ? 'Configurações da tela' : 'Bem-vindo! Personalize a sua tela');
    el('div', 'cfg-sub', cx, '▲▼ escolhe   •   ◀▶ muda a opção   •   OK digita ou confirma');
    itens = [];
    campos().forEach(function (it) {
      it.el = el('div', 'cfg-linha', cx);
      el('div', 'cfg-rotulo', it.el, it.rotulo);
      if (it.tipo === 'texto') {
        it.valorEl = el('div', 'cfg-valor', it.el);
        it.input = el('input', null, it.valorEl);
        it.input.type = 'text';
        it.input.value = it.valor;
        it.input.maxLength = it.id === 'recado' ? 120 : 40;
      } else if (it.tipo === 'sozinho') {
        it.valorEl = el('div', 'cfg-valor', it.el);
        desenharValor(it);
      } else {
        el('div', 'cfg-seta', it.el, '◀');
        it.valorEl = el('div', 'cfg-valor', it.el);
        el('div', 'cfg-seta', it.el, '▶');
        desenharValor(it);
      }
      itens.push(it);
    });
    var bt = el('div', 'cfg-botoes', cx);
    itens.push({ tipo: 'botao', acao: 'salvar', el: el('div', 'cfg-botao', bt, 'Salvar') });
    itens.push({ tipo: 'botao', acao: 'cancelar', el: el('div', 'cfg-botao', bt, salvo ? 'Cancelar' : 'Agora não') });
    itens.push({ tipo: 'botao', acao: 'atualizar', el: el('div', 'cfg-botao', bt, 'Procurar atualização') });
    var versao = '';
    try { versao = app && app.versao ? app.versao() : ''; } catch (e) {}
    el('div', 'cfg-dica', cx, 'Para abrir esta tela de novo: segure OK por 2 segundos ou aperte MENU no controle.' +
      (versao ? '   •   Versão do app: ' + versao : ''));
    marcar(0);
  }

  function fechar(salvar) {
    if (!aberto) return;
    lerCampos();
    if (salvar || !salvo) gravar(salvar ? rascunho : cliente); // "Agora não" na 1ª vez: não pergunta de novo
    if (salvar) { location.reload(); return; }
    if (window.trocarFundo) window.trocarFundo(cliente.fundo); // desfaz a prévia do fundo
    fundo.parentNode.removeChild(fundo);
    fundo = null; aberto = false;
    salvo = ler();
  }

  function ultimoCampo() { for (var i = itens.length - 1; i >= 0; i--) if (itens[i].tipo !== 'botao') return i; return 0; }

  // Botão "Procurar atualização": fecha a tela (sem salvar) e confere painel + app agora
  function procurarAtualizacao() {
    fechar(false);
    if (app && app.procurarAtualizacao) {
      try { app.procurarAtualizacao(); return; } catch (e) {}
    }
    window.avisoAtualizacao({ estado: 'erro', texto: 'A atualização só funciona no app instalado na TV.' });
  }

  function editando() { var a = document.activeElement; return a && a.tagName === 'INPUT'; }

  /* ---------------- controle remoto ---------------- */
  var ok = { apertado: false, t0: 0, repetiu: false, acionado: false, timer: null, ignorar: false };

  function okCurto() {
    if (estadoAviso === 'confirmar' && app && app.instalarAtualizacao && app.instalarAtualizacao()) {
      barra.style.display = 'none'; estadoAviso = '';
      return;
    }
    if (window.forceRefresh) window.forceRefresh();
  }

  function teclaNoPainel(e, tipo) {
    var k = e.keyCode;
    if (k === 93 || k === 67) { if (tipo === 'down') abrir(); return true; } // tecla de menu / "C" no computador
    if (k !== 13 && k !== 23) return false;
    if (tipo === 'down') {
      if (!ok.apertado) {
        ok.apertado = true; ok.t0 = Date.now(); ok.repetiu = false; ok.acionado = false;
        clearTimeout(ok.timer);
        // se a TV não mandar o "soltou o botão", trata como toque curto
        ok.timer = setTimeout(function () { if (ok.apertado && !ok.acionado && !ok.repetiu) { ok.acionado = true; ok.apertado = false; okCurto(); } }, 1600);
      } else {
        ok.repetiu = true;
        if (!ok.acionado && Date.now() - ok.t0 >= 1200) { ok.acionado = true; ok.ignorar = true; abrir(); }
      }
    } else {
      clearTimeout(ok.timer);
      if (ok.apertado && !ok.acionado) {
        ok.acionado = true;
        if (Date.now() - ok.t0 >= 1200) { ok.ignorar = true; abrir(); } else okCurto();
      }
      ok.apertado = false; ok.repetiu = false;
    }
    return true;
  }

  function teclaNaConfig(e) {
    var k = e.keyCode, it = itens[foco];
    if ((k === 13 || k === 23) && e.type === 'keyup') { ok.apertado = false; ok.repetiu = false; clearTimeout(ok.timer); }
    if (ok.ignorar) { if ((k === 13 || k === 23) && e.type === 'keyup') ok.ignorar = false; return true; }
    if (e.type !== 'keydown') return k === 13 || k === 23;
    if (editando()) {
      if (k === 13 || k === 23 || k === 38 || k === 40) {
        document.activeElement.blur();
        marcar(foco + (k === 38 ? -1 : 1));
        return true;
      }
      return false; // deixa digitar e mover o cursor
    }
    if (k === 38) { marcar(it.tipo === 'botao' ? ultimoCampo() : foco - 1); return true; }
    if (k === 40) { marcar(foco + 1); return true; }
    if (k === 37 || k === 39) {
      if (it.tipo === 'botao') marcar(foco + (k === 37 ? -1 : 1));
      else trocar(it, k === 37 ? -1 : 1);
      return true;
    }
    if (k === 13 || k === 23) {
      if (it.tipo === 'texto') {
        it.input.focus();
        try { if (app && app.mostrarTeclado) app.mostrarTeclado(); } catch (er) {}
      } else if (it.tipo === 'sozinho') liberarSozinho(it);
      else if (it.tipo === 'botao' && it.acao === 'atualizar') procurarAtualizacao();
      else if (it.tipo === 'botao') fechar(it.acao === 'salvar');
      else trocar(it, 1);
      return true;
    }
    if (k === 27) { fechar(false); return true; } // Esc no computador
    return false;
  }

  function tecla(e) {
    var tratou = aberto ? teclaNaConfig(e) : teclaNoPainel(e, e.type === 'keydown' ? 'down' : 'up');
    if (tratou) { e.preventDefault(); e.stopPropagation(); }
  }
  document.addEventListener('keydown', tecla, true);
  document.addEventListener('keyup', tecla, true);

  window.abrirConfiguracoes = abrir;
  window.voltar = function () {
    if (!aberto) return false;
    if (editando()) { document.activeElement.blur(); return true; }
    fechar(false);
    return true;
  };

  // primeira vez nesta TV: abre as configurações para colocar o nome da lotérica
  if (!salvo) setTimeout(abrir, 1500);
})();
