// Modelo de referencia de la computadora de 4 bits, fase por fase (no usa chips).
// Sirve para calcular los resultados esperados de los programas y para comparar, pulso a pulso,
// con la simulación de los chips en la protoboard. Funciona en Node (require) y en el navegador.
//
// Cada instrucción ocupa 2 posiciones de memoria: código (4 bits) y operando (4 bits, una dirección).
// Fases (un pulso de reloj cada una):
//   T0  MAR ← PC
//   T1  IR ← memoria[MAR], PC ← PC + 1
//   T2  MAR ← PC
//   T3  MAR ← memoria[MAR] (el operando), PC ← PC + 1
//   T4  ejecuta la instrucción y vuelve a T0
(function (G) {
  'use strict';
  const NOMBRES = ['ADD', 'SUB', 'AND', 'OR', 'XOR', 'NOT', 'SHL', 'SHR', 'LDA', 'LDB', 'STA', 'JMP', 'JZ', 'OUT', 'HLT', 'NOP'];
  const CON_OPERANDO = new Set([8, 9, 10, 11, 12]);

  // ALU de 4 bits. Las banderas C y V solo valen en ADD y SUB; en las demás operaciones quedan en 0.
  function alu(op, a, b) {
    const arit = op <= 1, resta = op === 1;
    const bx = resta ? (~b & 15) : b;
    const s = a + bx + (resta ? 1 : 0), S = s & 15;
    const r = [S, S, a & b, a | b, a ^ b, ~a & 15, (a << 1) & 15, a >> 1][op];
    return {
      r,
      Z: r === 0 ? 1 : 0,
      C: arit ? (s >> 4) & 1 : 0,
      N: (r >> 3) & 1,
      V: arit ? ((((a ^ S) & (bx ^ S)) >> 3) & 1) : 0
    };
  }
  const banderas = f => f.Z | (f.C << 1) | (f.N << 2) | (f.V << 3);

  // Qué hay en el bus durante una fase (null = nadie lo maneja).
  function bus(e) {
    if (e.PH === 1 || e.PH === 3) return e.MEM[e.MAR];
    if (e.PH !== 4) return null;
    const op = e.IR;
    if (op <= 7) return alu(op, e.A, e.B).r;
    if (op === 8 || op === 9) return e.MEM[e.MAR];
    if (op === 10 || op === 13) return e.A;
    return null;
  }

  // Estado justo después de RESET (o al poner PROG en 0): los registros 74LS173 se borran con CLR.
  function inicio(palabras) {
    return { PC: 0, PH: 0, MAR: 0, MDR: 0, IR: 0, A: 0, B: 0, OUT: 0, FLAGS: 0, HALTED: 0, MEM: palabras.slice(0, 16) };
  }

  // Un pulso de reloj: hace lo que toca en la fase actual y pasa a la siguiente.
  function pulso(e) {
    if (e.HALTED) return e;
    const n = Object.assign({}, e, { MEM: e.MEM.slice() });
    const b = bus(e);
    if (e.PH === 0 || e.PH === 2) n.MAR = e.PC;
    else if (e.PH === 1) { n.IR = b; n.MDR = b; n.PC = (e.PC + 1) & 15; }
    else if (e.PH === 3) { n.MAR = b; n.MDR = b; n.PC = (e.PC + 1) & 15; }
    else {
      const op = e.IR;
      if (op <= 7) { const r = alu(op, e.A, e.B); n.A = r.r; n.FLAGS = banderas(r); }
      else if (op === 8) { n.A = b; n.MDR = b; }
      else if (op === 9) { n.B = b; n.MDR = b; }
      else if (op === 10) { n.MEM[e.MAR] = e.A; n.MDR = e.A; }
      else if (op === 11) n.PC = e.MAR;
      else if (op === 12) { if (e.FLAGS & 1) n.PC = e.MAR; }
      else if (op === 13) n.OUT = e.A;
    }
    n.PH = e.PH === 4 ? 0 : e.PH + 1;
    // HLT: el flip-flop se activa a mitad de la fase T4 (al bajar el reloj) y detiene el reloj.
    if (n.PH === 4 && n.IR === 14) n.HALTED = 1;
    return n;
  }

  // Ejecuta hasta HLT. traza[0] es el estado inicial; traza[k], el estado después del pulso k.
  function emular(palabras, maxPulsos = 400) {
    let e = inicio(palabras);
    const traza = [Object.assign({ BUS: bus(e) }, e)];
    for (let k = 1; k <= maxPulsos && !e.HALTED; k++) {
      e = pulso(e);
      traza.push(Object.assign({ BUS: bus(e) }, e));
    }
    if (!e.HALTED) throw new Error(`El programa no llega a HLT en ${maxPulsos} pulsos`);
    return { final: e, traza, pulsos: traza.length - 1 };
  }

  // Texto de una instrucción: «LDA 14», «ADD».
  function desensamblar(op, operando) {
    if (op === null || op === undefined) return '—';
    return CON_OPERANDO.has(op) ? `${NOMBRES[op]} ${operando ?? '?'}` : NOMBRES[op];
  }

  const E = { NOMBRES, CON_OPERANDO, alu, bus, inicio, pulso, emular, desensamblar, banderas };
  if (typeof module === 'object' && module.exports) module.exports = E;
  const S = G.SIM4 = G.SIM4 || {};
  S.EMU = E;
})(globalThis);
