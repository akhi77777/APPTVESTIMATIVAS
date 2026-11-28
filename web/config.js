/*
 * CAMATTI LOTERIAS — CONFIGURAÇÃO DO PAINEL
 * ------------------------------------------------------------------
 * Este é o único arquivo que você precisa mexer no dia a dia.
 *
 * Cada loteria tem uma lista de "slots": [tipo, x, y, largura, altura]
 * As coordenadas são em pixels da máscara (mascara.png, 1366 x 768) e
 * correspondem às barras brancas da máscara. O app desenha o texto
 * dentro de cada barra e ajusta o tamanho da letra para caber.
 *
 * Tipos de slot:
 *   concurso   -> "CONCURSO 2473"
 *   data       -> data do sorteio
 *   proximo    -> data do próximo sorteio
 *   dezenas    -> bolinhas com as dezenas (1º sorteio)
 *   dezenas2   -> bolinhas do 2º sorteio (Dupla Sena)
 *   grade      -> dezenas em grade (Lotofácil / Lotomania)
 *   trevos     -> trevos da +Milionária
 *   status     -> "ACUMULOU!" ou "2 GANHADORES" (faixa principal)
 *   status2    -> idem para o 2º sorteio da Dupla Sena
 *   faixaN     -> linha de premiação N (0 = primeira faixa)
 *   time       -> Time do Coração (Timemania)
 *   mes        -> Mês da Sorte (Dia de Sorte)
 *   bilheteN / premioN -> Federal (N = 0..4)
 *   estimativa -> estimativa do próximo concurso
 *   texto:XYZ  -> texto fixo "XYZ"
 */
window.PAINEL_CONFIG = {

  // Fontes de dados, na ordem de preferência. O app consulta todas e
  // usa a que tiver o concurso MAIS RECENTE (se empatar, vale a primeira).
  fontes: [
    { nome: 'Caixa',  tipo: 'caixa', url: 'https://servicebus2.caixa.gov.br/portaldeloterias/api/{id}' },
    { nome: 'API pública', tipo: 'guidi', url: 'https://loteriascaixa-api.herokuapp.com/api/{id}/latest' }
  ],

  // Frequência de atualização (minutos)
  intervaloNormalMin: 15,
  intervaloPicoMin: 3,            // durante o horário dos sorteios
  pico: { inicio: '19:00', fim: '23:59' },

  // Recarrega o painel inteiro uma vez por dia (limpa memória da TV)
  recarregarDiariamenteAs: '05:00',

  // Mostra a linha "Atualizado às..." no rodapé central
  mostrarRodape: true,

  loterias: [
    { id: 'megasena', nome: 'Mega-Sena', bola: '#209869', texto: '#0b5e49',
      rotulos: ['SENA', 'QUINA', 'QUADRA'],
      slots: [
        ['concurso', 46, 66, 101, 14], ['data', 186, 66, 96, 14], ['proximo', 42, 88, 104, 12],
        ['dezenas', 46, 108, 235, 29], ['status', 103, 146, 140, 11],
        ['faixa0', 46, 165, 235, 12], ['faixa1', 47, 185, 235, 11], ['faixa2', 47, 204, 235, 12],
        ['estimativa', 42, 242, 240, 11]
      ] },

    { id: 'timemania', nome: 'Timemania', bola: '#00a83a', texto: '#2f6b00',
      rotulos: ['7 ACERTOS', '6 ACERTOS', '5 ACERTOS', '4 ACERTOS', '3 ACERTOS', 'TIME CORAÇÃO'],
      slots: [
        ['concurso', 311, 66, 100, 14], ['data', 451, 66, 95, 14], ['proximo', 308, 88, 160, 11],
        ['dezenas', 311, 108, 235, 29], ['status', 369, 146, 134, 11],
        ['time', 308, 165, 200, 12],
        ['faixa0', 309, 185, 199, 11], ['faixa1', 309, 203, 199, 12], ['faixa2', 308, 222, 200, 11],
        ['faixa3', 309, 241, 199, 11], ['faixa4', 308, 260, 201, 11], ['faixa5', 308, 279, 200, 11],
        ['estimativa', 308, 316, 201, 11]
      ] },

    { id: 'supersete', nome: 'Super Sete', bola: '#7fae1c', texto: '#4b6b0c',
      rotulos: ['7 ACERTOS', '6 ACERTOS', '5 ACERTOS', '4 ACERTOS', '3 ACERTOS'],
      slots: [
        ['concurso', 576, 66, 101, 14], ['data', 716, 66, 96, 14], ['proximo', 573, 88, 160, 12],
        ['dezenas', 576, 109, 235, 29], ['status', 635, 146, 132, 12],
        ['faixa0', 574, 166, 200, 11], ['faixa1', 574, 185, 200, 11], ['faixa2', 574, 203, 200, 12],
        ['faixa3', 574, 222, 199, 11], ['faixa4', 574, 242, 200, 11],
        ['estimativa', 574, 279, 200, 11]
      ] },

    { id: 'duplasena', nome: 'Dupla Sena', bola: '#a61324', texto: '#7a1f2c',
      rotulos: ['SENA', 'QUINA', 'QUADRA', 'TERNO', 'SENA', 'QUINA', 'QUADRA', 'TERNO'],
      slots: [
        ['concurso', 843, 66, 100, 14], ['data', 983, 66, 95, 14], ['proximo', 840, 88, 195, 12],
        ['dezenas', 843, 109, 235, 29], ['status', 902, 146, 133, 12],
        ['faixa0', 840, 166, 200, 11], ['faixa1', 841, 186, 199, 11], ['faixa2', 841, 204, 199, 11],
        ['faixa3', 840, 223, 200, 11],
        ['texto:2º SORTEIO', 840, 260, 191, 11],
        ['dezenas2', 843, 280, 235, 30], ['status2', 901, 318, 134, 11],
        ['faixa4', 840, 337, 200, 11], ['faixa5', 841, 356, 199, 12], ['faixa6', 841, 375, 199, 11],
        ['faixa7', 840, 394, 200, 11],
        ['estimativa', 901, 432, 174, 11]
      ] },

    { id: 'diadesorte', nome: 'Dia de Sorte', bola: '#cb852b', texto: '#7d6a12',
      rotulos: ['7 ACERTOS', '6 ACERTOS', '5 ACERTOS', '4 ACERTOS', 'MÊS DA SORTE'],
      slots: [
        ['concurso', 1108, 68, 101, 14], ['data', 1248, 68, 96, 14], ['proximo', 1105, 90, 114, 11],
        ['dezenas', 1108, 110, 236, 29], ['status', 1167, 148, 133, 10],
        ['faixa0', 1106, 165, 199, 12], ['faixa1', 1106, 184, 200, 11], ['faixa2', 1106, 204, 200, 11],
        ['faixa3', 1106, 222, 199, 12],
        ['mes', 1106, 261, 181, 11], ['faixa4', 1106, 280, 181, 11],
        ['estimativa', 1106, 317, 177, 11]
      ] },

    { id: 'federal', nome: 'Federal', bola: '#103099', texto: '#0a4f9c',
      rotulos: ['1º PRÊMIO', '2º PRÊMIO', '3º PRÊMIO', '4º PRÊMIO', '5º PRÊMIO'],
      slots: [
        ['concurso', 44, 371, 114, 17], ['data', 169, 371, 114, 17],
        ['bilhete0', 107, 390, 173, 36], ['premio0', 44, 427, 236, 17],
        ['bilhete1', 108, 467, 173, 36], ['premio1', 45, 504, 236, 17],
        ['bilhete2', 108, 540, 173, 36], ['premio2', 45, 577, 236, 17],
        ['bilhete3', 108, 615, 173, 36], ['premio3', 45, 652, 236, 17],
        ['bilhete4', 108, 692, 173, 35], ['premio4', 45, 728, 236, 17]
      ] },

    { id: 'lotomania', nome: 'Lotomania', bola: '#f78100', texto: '#9a5a12',
      rotulos: ['20 ACERTOS', '19 ACERTOS', '18 ACERTOS', '17 ACERTOS', '16 ACERTOS', '15 ACERTOS', '0 ACERTOS'],
      colunas: 5,
      slots: [
        ['concurso', 311, 372, 100, 14], ['data', 451, 371, 95, 14], ['proximo', 308, 393, 160, 11],
        ['grade', 342, 413, 178, 143], ['status', 370, 565, 130, 11],
        ['faixa0', 348, 584, 169, 12], ['faixa1', 348, 603, 169, 11], ['faixa2', 348, 621, 169, 12],
        ['faixa3', 348, 640, 169, 11], ['faixa4', 348, 659, 169, 11], ['faixa5', 348, 677, 169, 11],
        ['faixa6', 348, 696, 169, 11],
        ['estimativa', 308, 734, 168, 11]
      ] },

    { id: 'lotofacil', nome: 'Lotofácil', bola: '#930089', texto: '#5e2a72',
      rotulos: ['15 ACERTOS', '14 ACERTOS', '13 ACERTOS', '12 ACERTOS', '11 ACERTOS'],
      colunas: 5,
      slots: [
        ['concurso', 576, 449, 101, 13], ['data', 723, 449, 89, 14], ['proximo', 573, 469, 104, 12],
        ['grade', 604, 491, 181, 103], ['status', 633, 602, 138, 11],
        ['faixa0', 614, 621, 171, 11], ['faixa1', 614, 639, 171, 12], ['faixa2', 614, 658, 171, 11],
        ['faixa3', 614, 677, 171, 11], ['faixa4', 614, 695, 171, 11],
        ['estimativa', 574, 734, 171, 12]
      ] },

    { id: 'quina', nome: 'Quina', bola: '#260085', texto: '#01507f',
      rotulos: ['QUINA', 'QUADRA', 'TERNO', 'DUQUE'],
      slots: [
        ['concurso', 842, 543, 101, 14], ['data', 989, 543, 89, 14], ['proximo', 839, 564, 114, 12],
        ['dezenas', 842, 585, 235, 29], ['status', 901, 622, 133, 10],
        ['faixa0', 840, 640, 199, 11], ['faixa1', 840, 659, 200, 11], ['faixa2', 840, 678, 200, 12],
        ['faixa3', 840, 697, 199, 11],
        ['estimativa', 840, 734, 181, 12]
      ] },

    { id: 'maismilionaria', nome: '+Milionária', bola: '#2e3192', texto: '#2e3a7a', trevo: '#00a651',
      rotulos: ['6 + 2 TREVOS', '6 + 1/0 TREVO', '5 + 2 TREVOS', '5 + 1/0 TREVO', '4 + 2 TREVOS',
                '4 + 1/0 TREVO', '3 + 2 TREVOS', '3 + 1 TREVO', '2 + 2 TREVOS', '2 + 1 TREVO'],
      slots: [
        ['concurso', 1108, 373, 100, 13], ['data', 1255, 373, 88, 13], ['proximo', 1105, 394, 114, 11],
        ['dezenas', 1105, 414, 238, 29], ['texto:TREVOS', 1165, 451, 41, 11],
        ['trevos', 1191, 471, 74, 29], ['status', 1168, 507, 132, 10],
        ['faixa0', 1104, 525, 239, 11], ['faixa1', 1104, 544, 239, 12], ['faixa2', 1104, 563, 239, 11],
        ['faixa3', 1104, 582, 239, 11], ['faixa4', 1104, 601, 239, 11], ['faixa5', 1104, 621, 239, 11],
        ['faixa6', 1104, 640, 239, 11], ['faixa7', 1104, 659, 239, 11], ['faixa8', 1104, 678, 239, 11],
        ['faixa9', 1104, 697, 239, 11],
        ['estimativa', 1106, 734, 179, 12]
      ] }
  ]
};
