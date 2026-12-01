// Diseño de la computadora de 4 bits a nivel de chips 74LS, con los números de pin del datasheet.
// Escribe la netlist, los programas de prueba (con el resultado que da el modelo de referencia)
// y el archivo de datos del simulador de protoboard.
// Uso: node computadora_4_bits/herramientas/generar-diseno.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const EMU = require(path.join(raiz, 'simulador/js/nucleo/emulador.js'));

// ---------------------------------------------------------------- Pines de cada chip
// i: entradas, o: salidas. tri: las salidas son triestado (pueden compartir el bus).
const rng = (a, b) => Array.from({ length: b - a + 1 }, (_, k) => a + k);
const PUERTA4 = { n: 14, i: [1, 2, 4, 5, 9, 10, 12, 13], o: [3, 6, 8, 11] };
const SPEC = {
  '7400': PUERTA4, '7408': PUERTA4, '7432': PUERTA4, '7486': PUERTA4,
  '7404': { n: 14, i: [1, 3, 5, 9, 11, 13], o: [2, 4, 6, 8, 10, 12] },
  '7474': { n: 14, i: [1, 2, 3, 4, 10, 11, 12, 13], o: [5, 6, 8, 9] },
  '74138': { n: 16, i: [1, 2, 3, 4, 5, 6], o: [7, 9, 10, 11, 12, 13, 14, 15] },
  '74151': { n: 16, i: [1, 2, 3, 4, 7, 9, 10, 11, 12, 13, 14, 15], o: [5, 6] },
  '74157': { n: 16, i: [1, 2, 3, 5, 6, 10, 11, 13, 14, 15], o: [4, 7, 9, 12] },
  '74161': { n: 16, i: [1, 2, 3, 4, 5, 6, 7, 9, 10], o: [11, 12, 13, 14, 15] },
  '74173': { n: 16, i: [1, 2, 7, 9, 10, 11, 12, 13, 14, 15], o: [3, 4, 5, 6], tri: true },
  '74283': { n: 16, i: [2, 3, 5, 6, 7, 11, 12, 14, 15], o: [1, 4, 9, 10, 13] },
  // 74LS245 con DIR en 1: los pines A (2 a 9) son entradas y los B (11 a 18), salidas.
  '74245': { n: 20, i: [1, 19, ...rng(2, 9)], o: rng(11, 18), tri: true }
};
const NOMBRE = { '7400': '74LS00', '7404': '74LS04', '7408': '74LS08', '7432': '74LS32', '7486': '74LS86', '7474': '74LS74', '74138': '74LS138', '74151': '74LS151', '74157': '74LS157', '74161': '74LS161', '74173': '74LS173', '74283': '74LS283', '74245': '74LS245' };
const RANURAS = [[1, 2, 3], [4, 5, 6], [9, 10, 8], [12, 13, 11]];
const RANURAS_NOT = [[1, 2], [3, 4], [5, 6], [9, 8], [11, 10], [13, 12]];

// ---------------------------------------------------------------- Armado de la netlist
const modulos = new Map();
const pools = new Map();
const modulo = m => { if (!modulos.has(m)) modulos.set(m, []); return modulos.get(m); };
const chip = (m, tipo, nets, label) => modulo(m).push({ label: label || NOMBRE[tipo], type: tipo, nets });
// Compuertas sueltas: se agrupan en chips de 4 (o 6 inversores) dentro de cada módulo, como en la protoboard.
function puerta(m, tipo, sal, a, b) {
  const k = `${m}|${tipo}`;
  if (!pools.has(k)) pools.set(k, []);
  const lista = pools.get(k);
  const R = tipo === '7404' ? RANURAS_NOT : RANURAS;
  let c = lista[lista.length - 1];
  if (!c || c.usadas >= R.length) {
    c = { nets: {}, usadas: 0 };
    lista.push(c);
    chip(m, tipo, c.nets, `${NOMBRE[tipo]} compuertas ${lista.length}`);
  }
  const r = R[c.usadas++];
  if (tipo === '7404') { c.nets[r[0]] = a; c.nets[r[1]] = sal; } else { c.nets[r[0]] = a; c.nets[r[1]] = b; c.nets[r[2]] = sal; }
}
const AND = (m, o, a, b) => puerta(m, '7408', o, a, b), OR = (m, o, a, b) => puerta(m, '7432', o, a, b);
const XOR = (m, o, a, b) => puerta(m, '7486', o, a, b), NAND = (m, o, a, b) => puerta(m, '7400', o, a, b);
const NOT = (m, o, a) => puerta(m, '7404', o, a);
const bits = (p, n = 4) => rng(0, n - 1).map(k => `${p}${k}`);
const BUS = bits('BUS');

// 74LS173: M y N (pines 1 y 2) habilitan la salida con 0; /G1 y /G2 (9 y 10) habilitan la carga con 0; CLR (15) borra con 1.
function reg173(m, label, { D, Q, G1, G2 = 'GND', M = 'GND', N = 'GND', CLR = 'RST', CLK = 'SYSCLK' }) {
  const nets = { 1: M, 2: N, 7: CLK, 9: G1, 10: G2, 15: CLR };
  [14, 13, 12, 11].forEach((p, k) => { nets[p] = D[k]; });
  [3, 4, 5, 6].forEach((p, k) => { nets[p] = Q[k]; });
  chip(m, '74173', nets, label);
}
// 74LS245 usado a medias: 4 bits de A1-A4 a B1-B4 (el bus). A5-A8 a GND; B5-B8 sin conectar.
function buf245(m, label, oe, entradas) {
  const nets = { 1: 'VCC', 19: oe };
  entradas.forEach((s, k) => { nets[2 + k] = s; nets[18 - k] = BUS[k]; });
  for (let p = 6; p <= 9; p++) nets[p] = 'GND';
  chip(m, '74245', nets, label);
}

// --- Paso 2: reloj y reset
const R = 'PASO 2 | RELOJ Y RESET';
chip(R, '7400', { 1: 'STEP_A', 2: 'STEPQ', 3: 'STEP_nQ', 4: 'STEP_B', 5: 'STEP_nQ', 6: 'STEPQ', 9: 'WR_A', 10: 'BTN_WRITE', 8: 'WR_nQ', 12: 'WR_B', 13: 'WR_nQ', 11: 'BTN_WRITE' }, '74LS00 antirrebote PASO y ESCRIBIR (latch SR)');
NOT(R, 'nAUTO', 'AUTO'); NOT(R, 'nPROG', 'PROG'); NOT(R, 'nCLKsrc', 'CLKsrc'); NOT(R, 'RST', 'nRST_TOTAL');
AND(R, 'clk_auto', 'AUTO', 'CLK555'); AND(R, 'clk_step', 'nAUTO', 'STEPQ'); OR(R, 'CLKsrc', 'clk_auto', 'clk_step');
AND(R, 'nRST_TOTAL', 'nRESET', 'nPROG');
// Reloj del sistema: con PROG en 1 lo da el pulsador ESCRIBIR (escribe la memoria); con PROG en 0, el reloj elegido, salvo tras HLT.
AND(R, 'clk_run0', 'CLKsrc', 'nHALTQ'); AND(R, 'clk_run', 'clk_run0', 'nPROG'); AND(R, 'clk_prog', 'PROG', 'BTN_WRITE');
OR(R, 'SYSCLK', 'clk_run', 'clk_prog');
chip(R, '7474', { 1: 'nRST_TOTAL', 2: 'HALT_D', 3: 'nCLKsrc', 4: 'VCC', 5: 'HALTQ', 6: 'nHALTQ', 10: 'VCC', 13: 'VCC' }, '74LS74 bandera HLT');

// --- Paso 3: contador de programa
const P = 'PASO 3 | CONTADOR DE PROGRAMA';
chip(P, '74161', { 1: 'nRST_TOTAL', 2: 'SYSCLK', 3: 'MAR0', 4: 'MAR1', 5: 'MAR2', 6: 'MAR3', 7: 'PC_INC', 10: 'PC_INC', 9: 'nPC_LOAD', 14: 'PC0', 13: 'PC1', 12: 'PC2', 11: 'PC3' }, '74LS161 PC');

// --- Paso 4: registros y bus
const G = 'PASO 4 | REGISTROS Y BUS';
chip(G, '74157', { 1: 'MAR_SEL', 2: 'PC0', 3: 'BUS0', 4: 'MARD0', 5: 'PC1', 6: 'BUS1', 7: 'MARD1', 11: 'PC2', 10: 'BUS2', 9: 'MARD2', 14: 'PC3', 13: 'BUS3', 12: 'MARD3', 15: 'GND' }, '74LS157 PC o bus al MAR');
reg173(G, '74LS173 MAR', { D: bits('MARD'), Q: bits('MAR'), G1: 'nMAR_LD' });
reg173(G, '74LS173 IR', { D: BUS, Q: bits('IR'), G1: 'nT1' });
reg173(G, '74LS173 A', { D: BUS, Q: bits('A'), G1: 'nA_LD' });
reg173(G, '74LS173 B', { D: BUS, Q: bits('B'), G1: 'nB_LD' });
reg173(G, '74LS173 OUT', { D: BUS, Q: bits('OUT'), G1: 'nOUT_LD' });
reg173(G, '74LS173 MDR', { D: BUS, Q: bits('MDR'), G1: 'nMDR_LD' });
buf245(G, '74LS245 interruptores al bus', 'nPROG', bits('DIPD'));
buf245(G, '74LS245 A al bus', 'nA_OUT', bits('A'));
buf245(G, '74LS245 ALU al bus', 'nALU_OUT', bits('RES'));

// --- Paso 5: memoria (16 posiciones de 4 bits)
const M = 'PASO 5 | MEMORIA';
chip(M, '74157', { 1: 'PROG', 2: 'MAR0', 3: 'DIPA0', 4: 'ADDR0', 5: 'MAR1', 6: 'DIPA1', 7: 'ADDR1', 11: 'MAR2', 10: 'DIPA2', 9: 'ADDR2', 14: 'MAR3', 13: 'DIPA3', 12: 'ADDR3', 15: 'GND' }, '74LS157 dirección: MAR o interruptores');
const dec = (g1, pre) => ({ 1: 'ADDR0', 2: 'ADDR1', 3: 'ADDR2', 4: 'GND', 5: 'GND', 6: g1, 15: `${pre}0`, 14: `${pre}1`, 13: `${pre}2`, 12: `${pre}3`, 11: `${pre}4`, 10: `${pre}5`, 9: `${pre}6`, 7: `${pre}7` });
chip(M, '74138', dec('MEM_RD', 'nR'), '74LS138 lectura (decodificador)');
chip(M, '74138', dec('WE_EN', 'nW'), '74LS138 escritura (DEMUX)');
NAND(M, 'nADDR3', 'ADDR3', 'ADDR3');
NAND(M, 'WE_EN', 'nPROG', 'nMEM_WE');
// Celda i: el 74LS138 elige una de 8 con ADDR0-2 y la segunda habilitación del 74LS173 elige la mitad con ADDR3.
for (let i = 0; i < 16; i++) {
  const k = i & 7, mitad = i < 8 ? 'ADDR3' : 'nADDR3';
  reg173(M, `74LS173 celda ${i}`, { D: BUS, Q: BUS, M: `nR${k}`, N: mitad, G1: `nW${k}`, G2: mitad, CLR: 'GND' });
}

// --- Paso 6: ALU y banderas
const A = 'PASO 6 | ALU Y BANDERAS';
NOT(A, 'nIR1', 'IR1'); NOT(A, 'nIR2', 'IR2'); AND(A, 'ARIT', 'nIR1', 'nIR2'); AND(A, 'SUB', 'ARIT', 'IR0');
for (let k = 0; k < 4; k++) XOR(A, `Bx${k}`, `B${k}`, 'SUB');
chip(A, '74283', { 7: 'SUB', 9: 'CARRY', 5: 'A0', 3: 'A1', 14: 'A2', 12: 'A3', 6: 'Bx0', 2: 'Bx1', 15: 'Bx2', 11: 'Bx3', 4: 'S0', 1: 'S1', 13: 'S2', 10: 'S3' }, '74LS283 sumador');
for (let k = 0; k < 4; k++) { AND(A, `AND${k}`, `A${k}`, `B${k}`); OR(A, `OR${k}`, `A${k}`, `B${k}`); XOR(A, `XOR${k}`, `A${k}`, `B${k}`); NOT(A, `NOT${k}`, `A${k}`); }
for (let k = 0; k < 4; k++) chip(A, '74151', { 4: `S${k}`, 3: `S${k}`, 2: `AND${k}`, 1: `OR${k}`, 15: `XOR${k}`, 14: `NOT${k}`, 13: k === 0 ? 'GND' : `A${k - 1}`, 12: k === 3 ? 'GND' : `A${k + 1}`, 11: 'IR0', 10: 'IR1', 9: 'IR2', 7: 'GND', 5: `RES${k}`, 6: `nRES${k}` }, `74LS151 bit ${k}`);
AND(A, 'z01', 'nRES0', 'nRES1'); AND(A, 'z23', 'nRES2', 'nRES3'); AND(A, 'Zn', 'z01', 'z23');
XOR(A, 'v_a', 'A3', 'S3'); XOR(A, 'v_b', 'Bx3', 'S3'); AND(A, 'Vraw', 'v_a', 'v_b'); AND(A, 'Vn', 'Vraw', 'ARIT');
AND(A, 'Cn', 'CARRY', 'ARIT');
reg173(A, '74LS173 BANDERAS (Z C N V)', { D: ['Zn', 'Cn', 'RES3', 'Vn'], Q: ['Zf', 'Cf', 'Nf', 'Vf'], G1: 'nALU_OUT' });

// --- Paso 7: unidad de control
const C = 'PASO 7 | UNIDAD DE CONTROL';
chip(C, '74161', { 1: 'nRST_TOTAL', 2: 'SYSCLK', 3: 'GND', 4: 'GND', 5: 'GND', 6: 'GND', 7: 'VCC', 10: 'VCC', 9: 'nT4', 14: 'PH0', 13: 'PH1', 12: 'PH2' }, '74LS161 fases T0-T4');
chip(C, '74138', { 1: 'PH0', 2: 'PH1', 3: 'PH2', 4: 'GND', 5: 'GND', 6: 'VCC', 14: 'nT1', 12: 'nT3', 11: 'nT4' }, '74LS138 fases');
chip(C, '74138', { 1: 'IR0', 2: 'IR1', 3: 'IR2', 4: 'GND', 5: 'GND', 6: 'IR3', 15: 'nLDA', 14: 'nLDB', 13: 'nSTA', 12: 'nJMP', 11: 'nJZ', 10: 'nOUT', 9: 'nHLT' }, '74LS138 instrucción');
NAND(C, 'nMAR_LD', 'nT1', 'nT4');              // MAR carga en T0, T2 y T3
NOT(C, 'MAR_SEL', 'nT3');                        // en T3 el MAR toma el operando del bus
NAND(C, 'PC_INC', 'nT1', 'nT3');                 // el PC avanza en T1 y T3
NOT(C, 'T4', 'nT4');
NAND(C, 'LDX', 'nLDA', 'nLDB'); AND(C, 't4x', 'T4', 'LDX'); OR(C, 'MEM_RD', 'PC_INC', 't4x');
NAND(C, 'ld_o_alu', 'nLDA', 'IR3'); NAND(C, 'nA_LD', 'T4', 'ld_o_alu');
OR(C, 'nB_LD', 'nT4', 'nLDB');
NAND(C, 'sta_o_out', 'nSTA', 'nOUT'); NAND(C, 'nA_OUT', 'T4', 'sta_o_out');
NOT(C, 'ALUC', 'IR3'); NAND(C, 'nALU_OUT', 'T4', 'ALUC');
OR(C, 'nMEM_WE', 'nT4', 'nSTA');
OR(C, 'nOUT_LD', 'nT4', 'nOUT');
NOT(C, 'JZ', 'nJZ'); NAND(C, 'jz_z', 'JZ', 'Zf'); NAND(C, 'jmp_o_jz', 'nJMP', 'jz_z'); NAND(C, 'nPC_LOAD', 'T4', 'jmp_o_jz');
NOT(C, 'HLT', 'nHLT'); AND(C, 'HLT_SET', 'T4', 'HLT'); OR(C, 'HALT_D', 'HALTQ', 'HLT_SET');
NOT(C, 'nMEM_RD', 'MEM_RD'); AND(C, 'nMDR_LD', 'nMEM_RD', 'nMEM_WE');

// ---------------------------------------------------------------- Revisión estática de la netlist
// Señales que manejan piezas que no son chips (interruptores, pulsadores, 555) o la fuente.
const EXTERNAS = new Set(['VCC', 'GND', 'CLK555', 'STEP_A', 'STEP_B', 'WR_A', 'WR_B', 'nRESET', 'AUTO', 'PROG', ...bits('DIPD'), ...bits('DIPA')]);
const LEDS = [...bits('PC'), ...BUS, ...bits('MAR'), ...bits('MDR'), ...bits('IR'), ...bits('A'), ...bits('B'), ...bits('OUT'), 'Zf', 'Cf', 'Nf', 'Vf', 'PH0', 'PH1', 'PH2'];
const red = new Map();
const nota = (s, tipo, x) => { if (!red.has(s)) red.set(s, { drv: [], tri: [], lee: [] }); red.get(s)[tipo].push(x); };
for (const [m, lista] of modulos) for (const ch of lista) {
  const sp = SPEC[ch.type];
  for (const [pin, s] of Object.entries(ch.nets)) {
    const p = +pin, x = `${ch.label} pin ${p}`;
    if (sp.o.includes(p)) nota(s, sp.tri ? 'tri' : 'drv', x);
    else if (sp.i.includes(p)) nota(s, 'lee', x);
    else throw new Error(`${ch.label}: el pin ${p} no existe (${m})`);
  }
}
const errores = [];
for (const [s, r] of red) {
  if (EXTERNAS.has(s)) { if (r.drv.length || r.tri.length) errores.push(`${s} es externa y la maneja ${[...r.drv, ...r.tri].join(', ')}`); continue; }
  if (r.drv.length > 1 || (r.drv.length && r.tri.length)) errores.push(`${s} tiene varias salidas: ${[...r.drv, ...r.tri].join(', ')}`);
  if (!r.drv.length && !r.tri.length) errores.push(`${s} no la maneja nadie (la leen ${r.lee.join(', ')})`);
  if (!r.lee.length && !LEDS.includes(s)) errores.push(`${s} no la lee nadie (sale de ${[...r.drv, ...r.tri].join(', ')})`);
}
for (const s of LEDS) if (!red.has(s)) errores.push(`El LED de ${s} no tiene señal`);
if (errores.length) { console.error('Errores en la netlist:\n  ' + errores.join('\n  ')); process.exit(1); }

// ---------------------------------------------------------------- Programas de prueba
// Cada instrucción son 2 nibbles: [código, operando]. Las direcciones 14 y 15 guardan los datos.
const I = { ADD: 0, SUB: 1, AND: 2, OR: 3, XOR: 4, NOT: 5, SHL: 6, SHR: 7, LDA: 8, LDB: 9, STA: 10, JMP: 11, JZ: 12, OUT: 13, HLT: 14 };
function ensamblar(lineas, datos = {}) {
  const w = Array(16).fill(0);
  let dir = 0;
  for (const l of lineas) { const [op, x = 0] = l.split(' '); w[dir] = I[op]; w[dir + 1] = +x; dir += 2; }
  if (dir > 16) throw new Error('El programa no cabe en 16 posiciones');
  for (const [d, v] of Object.entries(datos)) { if (+d < dir) throw new Error(`El dato en ${d} pisa una instrucción`); w[+d] = v; }
  return { asm: lineas, words: w };
}
const suma = op => ['LDA 14', 'LDB 15', op, 'OUT', 'HLT'];
const jz = ['LDA 14', 'OUT', 'LDB 15', 'SUB', 'JZ 12', 'OUT', 'HLT'];
const DEF = {
  P1_SUMA: ['Programa 1: 5 + 3', suma('ADD'), { 14: 5, 15: 3 }],
  P2_AND: ['Programa 2: 1111 AND 0101', suma('AND'), { 14: 15, 15: 5 }],
  P2_OR: ['Programa 2: 1111 OR 0101', suma('OR'), { 14: 15, 15: 5 }],
  P2_XOR: ['Programa 2: 1111 XOR 0101', suma('XOR'), { 14: 15, 15: 5 }],
  P3_JZ_SALTA: ['Programa 3: JZ salta (7 − 7 = 0)', jz, { 14: 7, 15: 7 }],
  P3_JZ_NO_SALTA: ['Programa 3: JZ no salta (7 − 5 = 2)', jz, { 14: 7, 15: 5 }],
  STA_LDA: ['STA y LDA: guardar en memoria y volver a leer', ['LDA 14', 'STA 15', 'LDB 15', 'ADD', 'OUT', 'HLT'], { 14: 3, 15: 0 }],
  STA_MITAD_BAJA: ['STA en la mitad baja de la memoria (celda 7)', ['LDA 15', 'STA 7', 'LDB 7', 'ADD', 'OUT', 'HLT'], { 15: 9 }],
  JMP: ['JMP: salto incondicional', ['JMP 6', 'HLT', 'HLT', 'LDA 15', 'OUT', 'HLT'], { 15: 10 }],
  NOT_SHL_SHR: ['NOT, SHL y SHR', ['LDA 15', 'NOT', 'SHL', 'SHR', 'OUT', 'HLT'], { 15: 3 }],
  OVERFLOW: ['Overflow con signo: −8 + (−1)', suma('ADD'), { 14: 8, 15: 15 }],
  RESTA_NEG: ['Resta negativa: 3 − 5', suma('SUB'), { 14: 3, 15: 5 }],
  ACARREO_CERO: ['Acarreo y cero: 1111 + 0001', suma('ADD'), { 14: 15, 15: 1 }]
};
const programas = {};
for (const [k, [title, lineas, datos]] of Object.entries(DEF)) {
  const p = ensamblar(lineas, datos);
  const r = EMU.emular(p.words);
  const f = r.final;
  programas[k] = { title, asm: p.asm, words: p.words, pulsos: r.pulsos, expect: { OUT: f.OUT, A: f.A, B: f.B, PC: f.PC, FLAGS: f.FLAGS, HALTED: f.HALTED, MEM: f.MEM } };
}
// Comprobaciones a mano de los resultados del PDF del proyecto (adaptados a 4 bits).
const esperado = { P1_SUMA: 0b1000, P2_AND: 0b0101, P2_OR: 0b1111, P2_XOR: 0b1010, P3_JZ_SALTA: 7, P3_JZ_NO_SALTA: 2 };
for (const [k, v] of Object.entries(esperado)) if (programas[k].expect.OUT !== v) throw new Error(`${k}: el modelo da OUT=${programas[k].expect.OUT} y debería ser ${v}`);

// ---------------------------------------------------------------- Escritura
const lista = [...modulos].map(([m, chips]) => ({ modulo: m, chips }));
const dirDiseno = path.join(raiz, 'diseno');
fs.mkdirSync(dirDiseno, { recursive: true });
fs.writeFileSync(path.join(dirDiseno, 'netlist.json'), JSON.stringify({ spec: SPEC, modulos: lista }, null, 1));
fs.writeFileSync(path.join(dirDiseno, 'programas.json'), JSON.stringify(programas, null, 1));
const cuenta = {}, porModulo = {};
for (const { modulo: m, chips } of lista) for (const ch of chips) {
  const n = NOMBRE[ch.type];
  cuenta[n] = (cuenta[n] || 0) + 1;
  (porModulo[m] ||= {})[n] = (porModulo[m][n] || 0) + 1;
}
fs.writeFileSync(path.join(dirDiseno, 'chips.json'), JSON.stringify({ porModulo, total: cuenta }, null, 1));
fs.writeFileSync(path.join(raiz, 'simulador/js/nucleo/datos.js'), `// Archivo generado por computadora_4_bits/herramientas/generar-diseno.mjs. No editar a mano.
(function(G){const S=G.SIM4=G.SIM4||{};
S.NETLIST=${JSON.stringify({ modulos: lista })};
S.PROGRAMAS=${JSON.stringify(programas)};
})(globalThis);
`);
const total = Object.values(cuenta).reduce((a, b) => a + b, 0);
console.log(`Netlist: ${total} chips 74LS (más el NE555), ${red.size} señales, sin errores.`);
console.log('Chips:', Object.entries(cuenta).sort().map(([k, v]) => `${k}×${v}`).join(' '));
for (const [k, p] of Object.entries(programas)) console.log(`  ${k.padEnd(15)} OUT=${p.expect.OUT.toString(2).padStart(4, '0')} FLAGS(VNCZ)=${p.expect.FLAGS.toString(2).padStart(4, '0')} PC=${p.expect.PC} · HLT en el pulso ${p.pulsos}`);
