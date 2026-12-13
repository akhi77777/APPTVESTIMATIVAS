/*
 * PAINEL DE ESTIMATIVAS — CONFIGURAÇÃO
 * ------------------------------------------------------------------
 * Mostra, para cada jogo, o valor estimado do próximo concurso e quando
 * ele é sorteado: HOJE, AMANHÃ ou o dia da semana. Tudo vem direto da Caixa.
 *
 * Para mudar a ordem/posição dos cards, mexa em "colunas" (cada coluna lista
 * os cards de cima para baixo; 'LOGO' é o bloco com o nome da lotérica).
 * Para mudar cores, mexa em "loterias".
 */
window.PAINEL_CONFIG = {

  // Personalização PADRÃO. Cada lotérica muda isso na própria TV:
  // segure o botão OK do controle por 2 segundos (ou aperte MENU) para abrir as Configurações.
  cliente: {
    nome: 'SUA LOTÉRICA',       // use | para quebrar em 2 linhas: 'SUA|LOTÉRICA'
    subtitulo: '',              // linha pequena opcional (ex.: telefone)
    recado: 'COMPRE NOSSOS BOLÕES', // letreiro correndo embaixo (vazio = sem letreiro)
    cidade: 'Caxias do Sul - RS', // cidade da temperatura (vazio = só a hora)
    logoCaixa: true,            // mostra o logo "loterias CAIXA" embaixo do nome
    fonte: 'CAIXA Std',         // fonte dos valores (a oficial das Loterias CAIXA)
    fonteTitulos: 'CAIXA Std',  // fonte dos nomes dos jogos
    fonteNome: 'CAIXA Std',     // fonte do nome da lotérica
    brilho: 'todos',            // brilho nos valores: 'todos', 'acumuladas' ou false
    reflexo: true,              // faixa de luz passando pelos cards
    contagem: true,             // valores "rolando" até o número certo
    fundo: 'festa',             // fundo animado
    orientacao: 'horizontal',   // 'horizontal' | 'direita' | 'esquerda' (TV em pé)
    antiBurnin: 'normal'        // protetor anti burn-in: 'normal', 'forte' ou false
  },

  // Fontes que aparecem para escolher nas Configurações da TV.
  // A primeira é a oficial das Loterias CAIXA (CAIXA Std), baixada do site de Loterias da Caixa; as outras são do Google Fonts.
  fontesDisponiveis: ['CAIXA Std', 'Nunito', 'Roboto Condensed', 'Roboto', 'Oswald', 'Barlow Condensed', 'Bebas Neue', 'Anton',
    'Montserrat', 'Poppins', 'Archivo Narrow', 'Fira Sans Condensed', 'Saira Condensed', 'Rajdhani', 'Teko',
    'Exo 2', 'Ubuntu Condensed', 'Open Sans', 'Lato', 'Raleway', 'Russo One', 'Kanit',
    'Titillium Web', 'Alfa Slab One', 'Righteous'],

  // Fontes de dados, na ordem de preferência. O app consulta todas e
  // usa a que tiver o concurso MAIS RECENTE (se empatar, vale a primeira).
  fontes: [
    { nome: 'Caixa', tipo: 'caixa', url: 'https://servicebus2.caixa.gov.br/portaldeloterias/api/{id}',
      urlConcurso: 'https://servicebus2.caixa.gov.br/portaldeloterias/api/{id}/{n}' },
    { nome: 'API pública', tipo: 'guidi', url: 'https://loteriascaixa-api.herokuapp.com/api/{id}/latest',
      urlConcurso: 'https://loteriascaixa-api.herokuapp.com/api/{id}/{n}' }
  ],

  // Horário típico dos sorteios (para saber quando um resultado está atrasado)
  horarioSorteio: { domingo: '11:00', semana: '21:00' },
  atrasoMin: 60,
  atrasoMaxHoras: 72,

  // Frequência de atualização (minutos). No horário dos sorteios busca mais vezes,
  // para a estimativa nova aparecer logo depois do resultado.
  intervaloNormalMin: 15,
  intervaloPicoMin: 3,
  pico: [
    { dias: [1, 2, 3, 4, 5], inicio: '19:45', fim: '23:59' },
    { dias: [0], inicio: '10:45', fim: '13:30' },
    { dias: [0, 6], inicio: '19:45', fim: '23:59' }
  ],

  // Recarrega o painel uma vez por dia (limpa a memória da TV)
  recarregarDiariamenteAs: '05:00',

  // Rodapé "Atualizado às..."
  mostrarRodape: false,

  // Proteção contra marcas na tela (burn-in)
  // (o movimento da tela e a faixa de limpeza seguem a opção antiBurnin do cliente)
  protecaoTela: { telaPretaHorario: null },

  // Grade da tela (pixels de referência 1366 x 768; o app amplia por igual para a TV)
  grade: { margem: 22, espaco: 18, topo: 16, base: 20, entreLinhas: 12 },

  // Mesma disposição da planilha: 2 colunas, 5 linhas
  colunas: [
    ['maismilionaria', 'lotofacil', 'lotomania', 'duplasena', 'supersete'],
    ['megasena', 'quina', 'timemania', 'diadesorte', 'LOGO']
  ],

  // cor = cápsula do jogo; brilho = cor do brilho em volta do valor
  loterias: {
    maismilionaria: { nome: '+milionária', cor: '#3a3a3d', brilho: '#ffd84d' },
    megasena:       { nome: 'mega sena',   cor: '#1e9a48', brilho: '#ffd84d' },
    lotofacil:      { nome: 'lotofácil',   cor: '#93309b', brilho: '#ffd84d' },
    quina:          { nome: 'quina',       cor: '#3c3f99', brilho: '#ffd84d' },
    lotomania:      { nome: 'lotomania',   cor: '#d47a08', brilho: '#ffffff' },
    timemania:      { nome: 'timemania',   cor: '#4d5c31', brilho: '#7dff6b' },
    duplasena:      { nome: 'dupla sena',  cor: '#a63a52', brilho: '#ffd84d' },
    diadesorte:     { nome: 'dia de sorte', cor: '#c98410', brilho: '#ffffff' },
    supersete:      { nome: 'super sete',  cor: '#86a414', brilho: '#ffffff' }
  }
};
