// Modelo de referencia de la computadora de 4 bits con ESP32, fase por fase (no usa chips).
// Sirve para calcular el resultado esperado de los programas y para comparar, pulso a pulso, con la
// simulación de los chips en la protoboard. Funciona en Node (require) y en el navegador.
//
// El ESP32 es la memoria: con el PC (instrucción k) entrega a la vez el código (posición 2k), el operando
// (posición 2k + 1) y el dato de la posición que dice el operando. Cada instrucción dura 2 pulsos de reloj:
//   T0  búsqueda: el IR guarda el código que entrega el ESP32
//   T1  ejecución: la instrucción hace su trabajo y el PC avanza (o salta). STA escribe en cuanto empieza T1
//       (el ESP32 ve bajar /STA); los registros cambian al final de T1, con el flanco del reloj.
// HLT detiene el reloj en cuanto empieza su fase T1. Los registros no se borran con RESET: solo el PC, la fase y HLT.
(function (G) {
  'use strict';
  const LDA = 0, LDB = 1, STA = 2, JMP = 3, JZ = 4, OUT = 5, HLT = 6;

  // ALU: el 74LS283 suma A con B (invertido si el bit 0 del código vale 1, más 1 de acarreo); los 74LS151 eligen
  // la suma (bit 1 del código en 1) o la tabla de verdad del operando aplicada a cada bit de A y B.
  function alu(op, a, b, f) {
    const arit = (op >> 1) & 1, resta = op & 1;
    const s = a + (resta ? (~b & 15) : b) + resta;
    let r = s & 15;
    if (!arit) {
      r = 0;
      for (let i = 0; i < 4; i++) r |= ((f >> ((((b >> i) & 1) << 1) | ((a >> i) & 1))) & 1) << i;
    }
    return { r, Z: r === 0 ? 1 : 0, C: (s >> 4) & 1, N: (r >> 3) & 1 };
  }
  // Registro de banderas tal como queda en el 74LS173: bit 0 = /Z (lo usa JZ), bit 1 = C, bit 2 = N, bit 3 = Z.
  const banderas = f => (f.Z ^ 1) | (f.C << 1) | (f.N << 2) | (f.Z << 3);
  const zDe = flags => (flags >> 3) & 1;

  // Qué hay en el bus durante la fase actual (null = nadie lo maneja).
  function bus(e) {
    if (e.PH !== 1) return null;
    const op = e.IR, o = e.MEM[2 * e.PC + 1];
    if (op >= 8) return alu(op, e.A, e.B, o).r;
    if (op === LDA || op === LDB) return e.MEM[o];
    return null;
  }

  // Estado justo después de RESET. Los registros conservan lo que tenían (al encender, valores al azar).
  function inicio(palabras, regs = {}) {
    return { PC: 0, PH: 0, IR: regs.IR ?? 0, A: regs.A ?? 0, B: regs.B ?? 0, OUT: regs.OUT ?? 0, FLAGS: regs.FLAGS ?? 0, HALTED: 0, MEM: palabras.slice(0, 16) };
  }

  // Un pulso de reloj.
  function pulso(e) {
    if (e.HALTED) return e;
    const n = Object.assign({}, e, { MEM: e.MEM.slice() });
    if (e.PH === 0) {
      n.IR = e.MEM[2 * e.PC];
      n.PH = 1;
      if (n.IR === HLT) n.HALTED = 1;
      // STA: el ESP32 guarda A en cuanto empieza T1, al ver que /STA baja (una sola vez por instrucción).
      if (n.IR === STA) n.MEM[e.MEM[2 * e.PC + 1]] = e.A;
      return n;
    }
    const op = e.IR, o = e.MEM[2 * e.PC + 1];
    let pc = (e.PC + 1) & 7;
    if (op >= 8) { const r = alu(op, e.A, e.B, o); n.A = r.r; n.FLAGS = banderas(r); }
    else if (op === LDA) n.A = e.MEM[o];
    else if (op === LDB) n.B = e.MEM[o];
    else if (op === JMP) pc = o >> 1;
    else if (op === JZ) { if (zDe(e.FLAGS)) pc = o >> 1; }
    else if (op === OUT) n.OUT = e.A;
    n.PC = pc; n.PH = 0;
    return n;
  }

  // Ejecuta hasta HLT. traza[0] es el estado inicial; traza[k], el estado después del pulso k.
  function emular(palabras, regs = {}, maxPulsos = 300) {
    let e = inicio(palabras, regs);
    const traza = [Object.assign({ BUS: bus(e) }, e)];
    for (let k = 1; k <= maxPulsos && !e.HALTED; k++) {
      e = pulso(e);
      traza.push(Object.assign({ BUS: bus(e) }, e));
    }
    if (!e.HALTED) throw new Error(`El programa no llega a HLT en ${maxPulsos} pulsos`);
    return { final: e, traza, pulsos: traza.length - 1 };
  }

  const E = { alu, banderas, zDe, bus, inicio, pulso, emular };
  if (typeof module === 'object' && module.exports) module.exports = E;
  const S = G.SIM4E = G.SIM4E || {};
  S.EMU = E;
})(globalThis);
