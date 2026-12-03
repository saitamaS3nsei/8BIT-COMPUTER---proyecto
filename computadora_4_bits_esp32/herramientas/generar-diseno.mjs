// Diseño de la computadora de 4 bits con ESP32, chip por chip, con los números de pin del datasheet.
// Es la única fuente del diseño: de aquí salen la netlist, los programas de prueba (con el resultado del modelo
// de referencia), los datos del simulador y los archivos de pines y programas del ESP32.
// Uso: node computadora_4_bits_esp32/herramientas/generar-diseno.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const EMU = require(path.join(raiz, 'simulador/js/nucleo/emulador.js'));
const ASM = require(path.join(raiz, 'simulador/js/nucleo/ensamblador.js'));

// ---------------------------------------------------------------- ESP32 DevKit V1 (30 pines)
// Numeración del simulador: lado izquierdo de arriba abajo (1 a 15) y lado derecho de arriba abajo (16 a 30),
// con la antena arriba y el USB abajo. Solo se usan pines que no afectan el arranque (ni GPIO 0, 2, 12 ni 15)
// y que no son del USB (GPIO 1 y 3). Las entradas 34 a 39 no tienen pull-up interno: siempre les llega una señal
// por su resistencia en serie.
const ESP32 = [
  [1, 'EN', null], [2, 'VP', 36], [3, 'VN', 39], [4, 'D34', 34], [5, 'D35', 35], [6, 'D32', 32], [7, 'D33', 33], [8, 'D25', 25],
  [9, 'D26', 26], [10, 'D27', 27], [11, 'D14', 14], [12, 'D12', 12], [13, 'D13', 13], [14, 'GND', null], [15, 'VIN', null],
  [16, 'D23', 23], [17, 'D22', 22], [18, 'TX0', 1], [19, 'RX0', 3], [20, 'D21', 21], [21, 'D19', 19], [22, 'D18', 18], [23, 'D5', 5],
  [24, 'TX2', 17], [25, 'RX2', 16], [26, 'D4', 4], [27, 'D2', 2], [28, 'D15', 15], [29, 'GND', null], [30, '3V3', null]
];
// Señal de cada pin usado. Entradas: PC, A y /STA, cada una por una resistencia de 10 kΩ en serie (señales «e…»).
// Salidas: código, operando y dato de la memoria.
const USO_ESP32 = {
  2: ['ePC0', 'entrada'], 3: ['ePC1', 'entrada'], 4: ['ePC2', 'entrada'], 5: ['eA0', 'entrada'], 6: ['eA1', 'entrada'], 7: ['eA2', 'entrada'], 8: ['eA3', 'entrada'], 9: ['eSTA', 'entrada'],
  16: ['OP0', 'salida'], 17: ['OP1', 'salida'], 20: ['OP2', 'salida'], 21: ['OP3', 'salida'],
  22: ['OPR0', 'salida'], 23: ['OPR1', 'salida'], 24: ['OPR2', 'salida'], 25: ['OPR3', 'salida'],
  26: ['DAT0', 'salida'], 10: ['DAT1', 'salida'], 11: ['DAT2', 'salida'], 13: ['DAT3', 'salida']
};
// De qué señal 74LS sale cada entrada del ESP32 (por su resistencia de 10 kΩ).
const ENTRADAS_ESP32 = [['PC0', 'ePC0'], ['PC1', 'ePC1'], ['PC2', 'ePC2'], ['A0', 'eA0'], ['A1', 'eA1'], ['A2', 'eA2'], ['A3', 'eA3'], ['nSTA', 'eSTA']];
const R_SERIE = 10000;
const PINES_ESP32 = ESP32.map(([pin, etiqueta, gpio]) => {
  const u = USO_ESP32[pin] || (pin === 14 ? ['GND', 'alimentación'] : null);
  return { pin, etiqueta, gpio, senal: u ? u[0] : null, uso: u ? u[1] : null };
});

// ---------------------------------------------------------------- Pines de cada chip
// i: entradas, o: salidas, a: pines analógicos (555). tri: las salidas son triestado (pueden compartir el bus).
const rng = (a, b) => Array.from({ length: b - a + 1 }, (_, k) => a + k);
const PUERTA4 = { n: 14, i: [1, 2, 4, 5, 9, 10, 12, 13], o: [3, 6, 8, 11] };
const SPEC = {
  '7400': PUERTA4, '7408': PUERTA4, '7432': PUERTA4, '7486': PUERTA4,
  '7474': { n: 14, i: [1, 2, 3, 4, 10, 11, 12, 13], o: [5, 6, 8, 9] },
  '74138': { n: 16, i: [1, 2, 3, 4, 5, 6], o: [7, 9, 10, 11, 12, 13, 14, 15] },
  '74151': { n: 16, i: [1, 2, 3, 4, 7, 9, 10, 11, 12, 13, 14, 15], o: [5, 6] },
  '74157': { n: 16, i: [1, 2, 3, 5, 6, 10, 11, 13, 14, 15], o: [4, 7, 9, 12] },
  '74161': { n: 16, i: [1, 2, 3, 4, 5, 6, 7, 9, 10], o: [11, 12, 13, 14, 15] },
  '74283': { n: 16, i: [2, 3, 5, 6, 7, 11, 12, 14, 15], o: [1, 4, 9, 10, 13] },
  '74377': { n: 20, i: [1, 11, 3, 4, 7, 8, 13, 14, 17, 18], o: [2, 5, 6, 9, 12, 15, 16, 19] },
  'ne555': { n: 8, i: [4], o: [3], a: [2, 5, 6, 7] },
  'esp32': { n: 30, i: [2, 3, 4, 5, 6, 7, 8, 9], o: [10, 11, 13, 16, 17, 20, 21, 22, 23, 24, 25, 26] }
};
const NOMBRE = { '7400': '74LS00', '7408': '74LS08', '7432': '74LS32', '7486': '74LS86', '7474': '74LS74', '74138': '74LS138', '74151': '74LS151', '74157': '74LS157', '74161': '74LS161', '74283': '74LS283', '74377': '74LS377', 'ne555': 'NE555', 'esp32': 'ESP32' };
// Alimentación de cada tipo: pin de VCC y su señal. El ESP32 va por USB y solo comparte GND.
const ALIM = { 'ne555': { vcc: 8, gnd: 1, net: 'VCC' }, 'esp32': { vcc: null, gnd: 14, net: null } };
const alimDe = t => ALIM[t] || { vcc: SPEC[t].n, gnd: SPEC[t].n / 2, net: 'VCC' };

// ---------------------------------------------------------------- Armado de la netlist
const modulos = [];
const modulo = (paso, titulo) => { const m = { modulo: `PASO ${paso} | ${titulo}`, paso, chips: [], piezas: [], pasivos: [], leds: [] }; modulos.push(m); return m; };
const chip = (m, tipo, nets, label) => m.chips.push({ label, type: tipo, nets });
const pieza = (m, tipo, nets, label, props) => m.piezas.push(Object.assign({ label, type: tipo, nets }, props ? { props } : {}));
const pasivo = (m, tipo, a, b, valor, desc, extra) => m.pasivos.push(Object.assign({ tipo, a, b, valor, desc }, extra));
const leds = (m, ...sigs) => m.leds.push(...sigs);
const bits = (p, n = 4) => rng(0, n - 1).map(k => `${p}${k}`);
const BUS = bits('BUS');
// 74LS377 (los mismos de la computadora de 8 bits): guarda los 8 bits con el flanco de subida de CLK (pin 11) si /E
// (pin 1) vale 0. Aquí se usan los bits 1 a 4 (D en 3, 4, 7 y 8; Q en 2, 5, 6 y 9) y las entradas de los otros cuatro
// (13, 14, 17 y 18) van a GND. No tiene borrado: el RESET no borra los registros, igual que en la de 8 bits.
function reg377(m, label, { D, Q, E }) {
  const nets = { 1: E, 11: 'SYSCLK', 13: 'GND', 14: 'GND', 17: 'GND', 18: 'GND' };
  [3, 4, 7, 8].forEach((p, k) => { if (D[k]) nets[p] = D[k]; });
  [2, 5, 6, 9].forEach((p, k) => { if (Q[k]) nets[p] = Q[k]; });
  chip(m, '74377', nets, label);
}

// --- Paso 2: reloj, fase y reset
const M2 = modulo(2, 'RELOJ, FASE Y RESET');
chip(M2, 'ne555', { 2: 'RC555', 3: 'CLK555', 4: 'VCC', 5: 'CV555', 6: 'RC555', 7: 'DIS555' }, 'NE555 reloj');
// Compuertas 1 y 2: latch SR antirrebote del pulsador PASO. Compuerta 3: /ALU (instrucción de la ALU en T1). Compuerta 4: Z = NOT(NZ).
chip(M2, '7400', { 1: 'STEP_A', 2: 'STEPQ', 3: 'STEP_nQ', 4: 'STEP_B', 5: 'STEP_nQ', 6: 'STEPQ', 9: 'IR3', 10: 'T1', 8: 'nALU', 12: 'NZ', 13: 'NZ', 11: 'Z' }, '74LS00 antirrebote y compuertas');
// Flip-flop 1: la fase (T0 o T1), cambia en cada pulso. Flip-flop 2: HLT, se activa con /PRE y solo lo borra RESET.
chip(M2, '7474', { 1: 'nRESET', 2: 'nT1', 3: 'SYSCLK', 4: 'VCC', 5: 'T1', 6: 'nT1', 13: 'nRESET', 12: 'GND', 11: 'GND', 10: 'nHLT', 9: 'HALT', 8: 'nHALT' }, '74LS74 fase y HLT');
chip(M2, '7408', { 1: 'CLKsrc', 2: 'nHALT', 3: 'SYSCLK', 4: 'nLDA', 5: 'nALU', 6: 'nA_LD', 9: 'nLDA', 10: 'nLDB', 8: 'nMEM_RD', 12: 'nJMP', 13: 'jz_n', 11: 'nPC_LOAD' }, '74LS08 reloj y control');
// AUTO elige el reloj sin compuertas: en 1 une el común con el 555; en 0, con el latch del pulsador PASO.
pieza(M2, 'slide', { 1: 'CLK555', 2: 'CLKsrc', 3: 'STEPQ' }, 'Interruptor AUTO', { pos: 0 });
pieza(M2, 'btnspdt', { 1: 'STEP_A', 2: 'GND', 3: 'STEP_B' }, 'Pulsador PASO');
pieza(M2, 'btn2', { 1: 'nRESET', 2: 'GND' }, 'Pulsador RESET');
pieza(M2, 'pot', { 1: 'POT_A', 2: 'RC555', 3: 'RC555' }, 'Potenciómetro velocidad', { pos: 0.5 });
pasivo(M2, 'res', 'VCC', 'DIS555', 1000, 'R1 del 555: 1 kΩ entre +5 V y el pin 7');
pasivo(M2, 'res', 'DIS555', 'POT_A', 1000, 'R2 del 555: 1 kΩ entre el pin 7 y el potenciómetro');
pasivo(M2, 'cap', 'RC555', 'GND', 1e-6, 'Condensador de 1 µF entre los pines 2-6 del 555 y GND');
pasivo(M2, 'cap', 'CV555', 'GND', 1e-8, 'Condensador de 10 nF entre el pin 5 del 555 y GND');
pasivo(M2, 'res', 'STEP_A', 'VCC', 10000, 'Pull-up de 10 kΩ en STEP_A (NC del pulsador PASO)');
pasivo(M2, 'res', 'STEP_B', 'VCC', 10000, 'Pull-up de 10 kΩ en STEP_B (NA del pulsador PASO)');
pasivo(M2, 'res', 'nRESET', 'VCC', 10000, 'Pull-up de 10 kΩ en nRESET');
leds(M2, 'T1', 'HALT');

// --- Paso 3: contador de programa
const M3 = modulo(3, 'CONTADOR DE PROGRAMA');
// Cuenta instrucciones (0 a 7). En un salto carga el operando sin su bit 0: la instrucción k empieza en la posición 2k.
chip(M3, '74161', { 1: 'nRESET', 2: 'SYSCLK', 3: 'OPR1', 4: 'OPR2', 5: 'OPR3', 6: 'GND', 7: 'T1', 9: 'nPC_LOAD', 10: 'T1', 14: 'PC0', 13: 'PC1', 12: 'PC2' }, '74LS161 PC');
leds(M3, ...bits('PC', 3));

// --- Paso 4: el ESP32 (memoria) y el bus
const M4 = modulo(4, 'ESP32 (MEMORIA) Y BUS');
const netsEsp = {};
for (const p of PINES_ESP32) if (p.senal && p.uso !== 'alimentación') netsEsp[p.pin] = p.senal;
chip(M4, 'esp32', netsEsp, 'ESP32 (memoria)');
// Las entradas del ESP32 aguantan 3.6 V y una salida 74LS en 1 puede dar un poco más. Cada una le llega por una
// resistencia de 10 kΩ en serie: el nivel lógico pasa igual (la entrada del ESP32 casi no consume corriente) y,
// si la salida 74LS pasa de 3.6 V, la resistencia deja la corriente por debajo de 0.1 mA.
for (const [s, e] of ENTRADAS_ESP32) {
  const p = PINES_ESP32.find(x => x.senal === e);
  pasivo(M4, 'res', s, e, R_SERIE, `Resistencia de 10 kΩ en serie de ${s.replace(/^n/, '/')} al pin ${p.etiqueta} (GPIO${p.gpio}) del ESP32`, { serie: true });
}
// El bus: el 74LS157 elige qué llega a A y B. Con /MEM_RD en 0 (LDA y LDB) pasa el dato del ESP32 (entradas A);
// si no, el resultado de la ALU (entradas B). Es un multiplexor: el bus siempre tiene una sola salida.
chip(M4, '74157', { 1: 'nMEM_RD', 15: 'GND', 2: 'DAT0', 3: 'RES0', 4: 'BUS0', 5: 'DAT1', 6: 'RES1', 7: 'BUS1', 11: 'DAT2', 10: 'RES2', 9: 'BUS2', 14: 'DAT3', 13: 'RES3', 12: 'BUS3' }, '74LS157 al bus (ESP32 o ALU)');
leds(M4, ...BUS);

// --- Paso 5: registros
const M5 = modulo(5, 'REGISTROS');
reg377(M5, '74LS377 IR', { D: bits('OP'), Q: bits('IR'), E: 'T1' });
reg377(M5, '74LS377 A', { D: BUS, Q: bits('A'), E: 'nA_LD' });
reg377(M5, '74LS377 B', { D: BUS, Q: bits('B'), E: 'nLDB' });
reg377(M5, '74LS377 OUT', { D: bits('A'), Q: bits('OUT'), E: 'nOUT' });
leds(M5, ...bits('IR'), ...bits('A'), ...bits('B'), ...bits('OUT'));

// --- Paso 6: unidad de control
const M6 = modulo(6, 'UNIDAD DE CONTROL');
// Decodifica las instrucciones 0 a 7 solo en la fase T1 (G1 = T1) y con IR3 en 0 (/G2A = IR3).
chip(M6, '74138', { 1: 'IR0', 2: 'IR1', 3: 'IR2', 4: 'IR3', 5: 'GND', 6: 'T1', 15: 'nLDA', 14: 'nLDB', 13: 'nSTA', 12: 'nJMP', 11: 'nJZ', 10: 'nOUT', 9: 'nHLT' }, '74LS138 instrucción');

// --- Paso 7: ALU y banderas
const M7 = modulo(7, 'ALU Y BANDERAS');
chip(M7, '7486', { 1: 'B0', 2: 'IR0', 3: 'Bx0', 4: 'B1', 5: 'IR0', 6: 'Bx1', 9: 'B2', 10: 'IR0', 8: 'Bx2', 12: 'B3', 13: 'IR0', 11: 'Bx3' }, '74LS86 resta (B XOR IR0)');
chip(M7, '74283', { 7: 'IR0', 9: 'CARRY', 5: 'A0', 3: 'A1', 14: 'A2', 12: 'A3', 6: 'Bx0', 2: 'Bx1', 15: 'Bx2', 11: 'Bx3', 4: 'S0', 1: 'S1', 13: 'S2', 10: 'S3' }, '74LS283 sumador');
// Cada 74LS151 elige el resultado de un bit con A = A[k], B = B[k] y C = IR1: con C en 0 sale el bit del operando que dice
// la tabla de verdad (D0 a D3); con C en 1, la suma (D4 a D7).
for (let k = 0; k < 4; k++) chip(M7, '74151', { 4: 'OPR0', 3: 'OPR1', 2: 'OPR2', 1: 'OPR3', 15: `S${k}`, 14: `S${k}`, 13: `S${k}`, 12: `S${k}`, 11: `A${k}`, 10: `B${k}`, 9: 'IR1', 7: 'GND', 5: `RES${k}` }, `74LS151 bit ${k}`);
chip(M7, '7432', { 1: 'RES0', 2: 'RES1', 3: 'nz01', 4: 'RES2', 5: 'RES3', 6: 'nz23', 9: 'nz01', 10: 'nz23', 8: 'NZ', 12: 'nJZ', 13: 'nZf', 11: 'jz_n' }, '74LS32 cero y JZ');
reg377(M7, '74LS377 BANDERAS (Z C N)', { D: ['NZ', 'CARRY', 'RES3', 'Z'], Q: ['nZf', 'Cf', 'Nf', 'Zf'], E: 'nALU' });
leds(M7, 'Nf', 'Cf', 'Zf');

// ---------------------------------------------------------------- Revisión estática de la netlist
// Señales que manejan piezas que no son chips (pulsadores, interruptor AUTO, pasivos del 555) o la fuente,
// y señales que solo leen piezas que no son chips (el interruptor AUTO).
const EXTERNAS = new Set(['VCC', 'GND', 'CLKsrc', 'STEP_A', 'STEP_B', 'nRESET', 'RC555', 'DIS555', 'CV555', 'POT_A']);
const LEIDAS_FUERA = new Set(['CLK555', 'STEPQ']);
const LEDS = modulos.flatMap(m => m.leds);
const red = new Map();
const nota = (s, tipo, x) => { if (!red.has(s)) red.set(s, { drv: [], tri: [], lee: [], serie: [] }); red.get(s)[tipo].push(x); };
const errores = [];
for (const m of modulos) for (const ch of m.chips) {
  const sp = SPEC[ch.type], al = alimDe(ch.type);
  for (const [pin, s] of Object.entries(ch.nets)) {
    const p = +pin, x = `${ch.label} pin ${p}`;
    if (p === al.vcc || p === al.gnd) { errores.push(`${x}: la alimentación se agrega sola, no va en la lista de señales`); continue; }
    if (sp.o.includes(p)) nota(s, sp.tri ? 'tri' : 'drv', x);
    else if (sp.i.includes(p)) nota(s, 'lee', x);
    else if (!(sp.a || []).includes(p)) errores.push(`${ch.label}: el pin ${p} no existe o no se usa así (${m.modulo})`);
  }
  // Toda entrada de chip debe tener señal (las que no se usan van a GND en la netlist).
  for (const p of sp.i) if (ch.nets[p] === undefined) errores.push(`${ch.label}: la entrada ${p} no tiene señal`);
}
// Las resistencias en serie: la señal 74LS de un lado la «lee» la resistencia y la del ESP32 la «maneja» la resistencia.
const SERIE = modulos.flatMap(m => m.pasivos.filter(p => p.serie));
for (const r of SERIE) { nota(r.a, 'lee', `resistencia ${r.a}-${r.b}`); nota(r.b, 'serie', `resistencia ${r.a}-${r.b}`); }
// Con la revisión hecha, se agregan los pines de alimentación a cada chip para que la netlist quede completa.
for (const m of modulos) for (const ch of m.chips) {
  const al = alimDe(ch.type);
  if (al.vcc) ch.nets[al.vcc] = al.net;
  ch.nets[al.gnd] = 'GND';
}
for (const [s, r] of red) {
  if (EXTERNAS.has(s)) { if (r.drv.length || r.tri.length) errores.push(`${s} es externa y la maneja ${[...r.drv, ...r.tri].join(', ')}`); continue; }
  const salidas = [...r.drv, ...r.tri, ...r.serie];
  if (r.drv.length > 1 || (r.drv.length && (r.tri.length || r.serie.length)) || (r.serie.length && r.tri.length)) errores.push(`${s} tiene varias salidas: ${salidas.join(', ')}`);
  if (!salidas.length) errores.push(`${s} no la maneja nadie (la leen ${r.lee.join(', ')})`);
  if (!r.lee.length && !LEDS.includes(s) && !LEIDAS_FUERA.has(s)) errores.push(`${s} no la lee nadie (sale de ${salidas.join(', ')})`);
}
for (const s of LEDS) if (!red.has(s)) errores.push(`El LED de ${s} no tiene señal`);
for (const s of LEIDAS_FUERA) if (!red.has(s)) errores.push(`${s} no la maneja ningún chip`);
// Cada entrada del ESP32 viene solo de su resistencia en serie, y del otro lado de la resistencia hay una salida 74LS
// (las salidas 74LS pueden pasar de 3.6 V, lo máximo que aguanta el ESP32).
for (const p of PINES_ESP32.filter(x => x.uso === 'entrada')) {
  const r = red.get(p.senal), res = SERIE.filter(x => x.b === p.senal);
  const origen = res.length === 1 && red.get(res[0].a);
  if (!r || r.drv.length || r.tri.length || r.serie.length !== 1 || !origen || origen.drv.length + origen.tri.length !== 1) errores.push(`La entrada ${p.etiqueta} del ESP32 (${p.senal}) debe venir de una salida 74LS por una sola resistencia en serie`);
}
// Y al revés: el lado de 3.3 V de las resistencias (señales «e…») solo va al ESP32.
for (const [s, r] of red) if (/^e/.test(s) && r.lee.some(x => !x.startsWith('ESP32'))) errores.push(`${s} (3.3 V) llega a ${r.lee.filter(x => !x.startsWith('ESP32')).join(', ')}`);
if (errores.length) { console.error('Errores en la netlist:\n  ' + errores.join('\n  ')); process.exit(1); }

// ---------------------------------------------------------------- Programas de prueba
const DEF = {
  P1_SUMA: ['Programa 1: 5 + 3', 'LDA 14; LDB 15; ADD; OUT; HLT; 14=5; 15=3'],
  P2_AND: ['Programa 2: 1111 AND 0101', 'LDA 14; LDB 15; AND; OUT; HLT; 14=15; 15=5'],
  P2_OR: ['Programa 2: 1111 OR 0101', 'LDA 14; LDB 15; OR; OUT; HLT; 14=15; 15=5'],
  P2_XOR: ['Programa 2: 1111 XOR 0101', 'LDA 14; LDB 15; XOR; OUT; HLT; 14=15; 15=5'],
  P3_JZ_SALTA: ['Programa 3: JZ salta (7 − 7 = 0)', 'LDA 14; OUT; LDB 15; SUB; JZ 12; OUT; HLT; 14=7; 15=7'],
  P3_JZ_NO_SALTA: ['Programa 3: JZ no salta (7 − 5 = 2)', 'LDA 14; OUT; LDB 15; SUB; JZ 12; OUT; HLT; 14=7; 15=5'],
  CUENTA_ATRAS: ['Cuenta atrás de 3 a 0 con JZ y JMP', 'LDA 14; LDB 15; SUB; OUT; JZ 12; JMP 4; HLT; 14=3; 15=1'],
  STA_LDA: ['STA y LDA: guardar en memoria y volver a leer', 'LDA 14; STA 15; LDB 15; ADD; OUT; HLT; 14=3'],
  STA_OPERANDO: ['STA en el operando libre de ADD (posición 7)', 'LDA 15; STA 7; LDB 7; ADD; OUT; HLT; 15=9'],
  JMP: ['JMP: salto incondicional', 'JMP 6; HLT; HLT; LDA 15; OUT; HLT; 15=10'],
  LOGICA: ['NAND, NOT y XNOR', 'LDA 14; LDB 15; NAND; NOT; XNOR; OUT; HLT; 14=12; 15=10'],
  RESTA_NEG: ['Resta negativa: 3 − 5', 'LDA 14; LDB 15; SUB; OUT; HLT; 14=3; 15=5'],
  ACARREO_CERO: ['Acarreo y cero: 1111 + 0001', 'LDA 14; LDB 15; ADD; OUT; HLT; 14=15; 15=1']
};
const programas = {};
for (const [k, [title, fuente]] of Object.entries(DEF)) {
  const a = ASM.ensamblar(fuente);
  if (!a.ok) throw new Error(`${k}: ${a.error}`);
  // Los registros no se borran con RESET: se ejecuta dos veces, con todo en 0 y con todo en 1, y solo se espera lo que
  // el programa deja igual en las dos (lo que no depende de cómo estaban los registros antes).
  const r0 = EMU.emular(a.palabras, { IR: 0, A: 0, B: 0, OUT: 0, FLAGS: 0 });
  const r1 = EMU.emular(a.palabras, { IR: 15, A: 15, B: 15, OUT: 15, FLAGS: 15 });
  if (r0.pulsos !== r1.pulsos) throw new Error(`${k}: la cantidad de pulsos depende de los registros iniciales`);
  const expect = {};
  for (const c of ['OUT', 'A', 'B', 'FLAGS', 'PC', 'HALTED']) if (r0.final[c] === r1.final[c]) expect[c] = r0.final[c];
  if (r0.final.MEM.join() === r1.final.MEM.join()) expect.MEM = r0.final.MEM;
  programas[k] = { title, fuente, asm: a.lineas, words: a.palabras, pulsos: r0.pulsos, expect };
}
// Comprobaciones a mano de los resultados del PDF del proyecto (adaptados a 4 bits).
const esperado = { P1_SUMA: 0b1000, P2_AND: 0b0101, P2_OR: 0b1111, P2_XOR: 0b1010, P3_JZ_SALTA: 7, P3_JZ_NO_SALTA: 2, CUENTA_ATRAS: 0, STA_LDA: 6, STA_OPERANDO: 2, JMP: 10, LOGICA: 0b1101, RESTA_NEG: 0b1110, ACARREO_CERO: 0 };
for (const [k, v] of Object.entries(esperado)) if (programas[k].expect.OUT !== v) throw new Error(`${k}: el modelo da OUT=${programas[k].expect.OUT} y debería ser ${v}`);

// ---------------------------------------------------------------- Escritura
const dirDiseno = path.join(raiz, 'diseno');
fs.mkdirSync(dirDiseno, { recursive: true });
const salida = { esp32: PINES_ESP32, alimentacion: ALIM, spec: SPEC, modulos };
fs.writeFileSync(path.join(dirDiseno, 'netlist.json'), JSON.stringify(salida, null, 1));
fs.writeFileSync(path.join(dirDiseno, 'programas.json'), JSON.stringify(programas, null, 1));
const cuenta = {}, porModulo = {};
for (const m of modulos) for (const ch of m.chips) {
  if (ch.type === 'esp32') continue;
  const n = NOMBRE[ch.type];
  cuenta[n] = (cuenta[n] || 0) + 1;
  (porModulo[m.modulo] ||= {})[n] = (porModulo[m.modulo][n] || 0) + 1;
}
fs.writeFileSync(path.join(dirDiseno, 'chips.json'), JSON.stringify({ porModulo, total: cuenta, esp32: 1 }, null, 1));
// Roles de los registros de la CPU, para que el simulador lea su contenido.
const rol = (m, label) => `${m.paso}:${label}`;
const CPU = { PC: rol(M3, '74LS161 PC'), FASE: rol(M2, '74LS74 fase y HLT'), IR: rol(M5, '74LS377 IR'), A: rol(M5, '74LS377 A'), B: rol(M5, '74LS377 B'), OUT: rol(M5, '74LS377 OUT'), BANDERAS: rol(M7, '74LS377 BANDERAS (Z C N)'), ESP32: rol(M4, 'ESP32 (memoria)'), AUTO: rol(M2, 'Interruptor AUTO'), PASO: rol(M2, 'Pulsador PASO'), RESET: rol(M2, 'Pulsador RESET'), POT: rol(M2, 'Potenciómetro velocidad') };
fs.writeFileSync(path.join(raiz, 'simulador/js/nucleo/datos.js'), `// Archivo generado por computadora_4_bits_esp32/herramientas/generar-diseno.mjs. No editar a mano.
(function(G){const S=G.SIM4E=G.SIM4E||{};
S.NETLIST=${JSON.stringify({ modulos })};
S.ESP32_PINES=${JSON.stringify(PINES_ESP32)};
S.ALIM=${JSON.stringify(ALIM)};
S.CPU_ROLES=${JSON.stringify(CPU)};
S.PROGRAMAS=${JSON.stringify(programas)};
})(globalThis);
`);

// Archivos del ESP32: pines (de la netlist) y programas de prueba (con las palabras que da el ensamblador del simulador).
const dirEsp = path.join(raiz, 'esp32/memoria_esp32');
fs.mkdirSync(dirEsp, { recursive: true });
const gpio = senal => PINES_ESP32.find(p => p.senal === senal).gpio;
const lista = pre => bits(pre, pre === 'ePC' ? 3 : 4).map(gpio).join(', ');
fs.writeFileSync(path.join(dirEsp, 'pines.h'), `// Generado por herramientas/generar-diseno.mjs a partir de la netlist. No editar a mano.
// Número de GPIO de cada señal. Las entradas llegan de salidas 74LS por una resistencia de 10 kΩ en serie;
// las salidas van directo a entradas 74LS, que leen 3.3 V como 1.
#pragma once
#include <stdint.h>

// Entradas
const uint8_t PIN_PC[3] = { ${lista('ePC')} };   // PC0, PC1, PC2: número de instrucción (0 a 7)
const uint8_t PIN_A[4] = { ${lista('eA')} };   // A0 a A3: registro A (lo que guarda STA)
const uint8_t PIN_STA = ${gpio('eSTA')};                 // /STA: vale 0 mientras se ejecuta STA

// Salidas
const uint8_t PIN_OP[4] = { ${lista('OP')} };    // código de la instrucción, al IR
const uint8_t PIN_OPR[4] = { ${lista('OPR')} };   // operando: dirección, destino de salto o tabla de verdad
const uint8_t PIN_DAT[4] = { ${lista('DAT')} };   // dato de la posición del operando, al bus por el 74LS157
`);
const cad = s => JSON.stringify(s);
fs.writeFileSync(path.join(dirEsp, 'programas.h'), `// Generado por herramientas/generar-diseno.mjs con el ensamblador del simulador. No editar a mano.
// Las pruebas del ESP32 comprueban que su ensamblador da las mismas palabras a partir del texto.
#pragma once
#include <stdint.h>

struct ProgramaPrueba {
  const char *clave;
  const char *titulo;
  const char *fuente;
  uint8_t palabras[16];
  uint8_t out;        // valor esperado en los LEDs OUT al terminar
  uint8_t pulsos;     // pulsos de reloj hasta que HLT lo detiene
};

const ProgramaPrueba PROGRAMAS[] = {
${Object.entries(programas).map(([k, p]) => `  { ${cad(k)}, ${cad(p.title)}, ${cad(p.fuente)}, { ${p.words.join(', ')} }, ${p.expect.OUT}, ${p.pulsos} }`).join(',\n')}
};
const uint8_t N_PROGRAMAS = ${Object.keys(programas).length};
`);

// Casos para la prueba del núcleo del ESP32 (esp32/prueba/prueba_nucleo.cpp): lo que da el ensamblador del simulador
// con cada texto, el texto de cada código y lo que muestra la memoria de cada programa. El ESP32 debe dar lo mismo.
const CASOS_ASM = [
  ...Object.values(programas).map(p => p.fuente),
  'JMP 5', 'LDA 16', 'ADD 3', 'FOO', 'LDA 14; 1=3', 'NOP;NOP;NOP;NOP;NOP;NOP;NOP;NOP;NOP', 'LDA 14; 0=3', 'LOG', 'LOG 0b1x', 'LOG 0b1001',
  'AND 3', 'lda 0b1110 # comentario; out; hlt; 14=0B0101', 'A B C', '5=', '=5', '1=2=3', 'LDA 14; LDB 15; ADD; OUT; HLT; 14 = 5 ; 15=3',
  'JZ 12\nOUT\r\nHLT', 'LDA 007', '14=16', 'STA 7; ADD; 3=1', 'LDA 14; 14=3; 14=4', '# solo un comentario', ''
];
const dirPrueba = path.join(raiz, 'esp32/prueba');
fs.mkdirSync(dirPrueba, { recursive: true });
const caso = t => { const r = ASM.ensamblar(t); return `  { ${cad(t)}, ${r.ok}, { ${(r.ok ? r.palabras : Array(16).fill(0)).join(', ')} }, ${cad(r.ok ? '' : r.error)} }`; };
const tabla = Array.from({ length: 16 }, (_, op) => `  { ${Array.from({ length: 16 }, (_, opr) => cad(ASM.desensamblar(op, opr))).join(', ')} }`);
fs.writeFileSync(path.join(dirPrueba, 'casos_ensamblador.h'), `// Generado por herramientas/generar-diseno.mjs con el ensamblador del simulador. No editar a mano.
// prueba_nucleo.cpp exige que el núcleo del ESP32 (memoria_esp32/nucleo.h) dé exactamente lo mismo.
#pragma once
#include <stdint.h>

// Texto, si se ensambla, las 16 palabras y el mensaje de error.
struct CasoEnsamblador { const char *texto; bool ok; uint8_t palabras[16]; const char *error; };
const CasoEnsamblador CASOS_ENSAMBLADOR[] = {
${CASOS_ASM.map(caso).join(',\n')}
};
const unsigned N_CASOS_ENSAMBLADOR = ${CASOS_ASM.length};

// Texto de cada código (fila) con cada operando (columna).
const char *const DESENSAMBLADO[16][16] = {
${tabla.join(',\n')}
};

// Lo que muestra la memoria de cada programa de prueba (mismo orden que PROGRAMAS en programas.h).
const char *const TEXTO_MEMORIA[${Object.keys(programas).length}][16] = {
${Object.values(programas).map(p => `  { ${ASM.textoMemoria(p.words).map(cad).join(', ')} }`).join(',\n')}
};
`);

const total = Object.values(cuenta).reduce((a, b) => a + b, 0);
console.log(`Netlist: ${total} chips y el ESP32, ${red.size} señales, sin errores.`);
console.log('Chips:', Object.entries(cuenta).sort().map(([k, v]) => `${k}×${v}`).join(' '));
for (const [k, p] of Object.entries(programas)) console.log(`  ${k.padEnd(15)} OUT=${p.expect.OUT.toString(2).padStart(4, '0')} · ${p.pulsos} pulsos · ${p.words.join(' ')}`);
