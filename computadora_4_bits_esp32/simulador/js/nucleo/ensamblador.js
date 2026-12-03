// Ensamblador y desensamblador de la computadora de 4 bits con ESP32.
// Lo usan el generador del diseño (Node), el simulador (navegador) y las pruebas. El programa del ESP32
// (esp32/memoria_esp32/nucleo.h) acepta exactamente el mismo texto; las pruebas comparan los dos.
//
// Memoria: 16 posiciones de 4 bits. La instrucción k ocupa las posiciones 2k (código) y 2k + 1 (operando),
// así que caben 8 instrucciones. Los datos van en posiciones libres o en el operando de una instrucción que no lo usa.
//
// Texto: instrucciones separadas por «;» o saltos de línea, en orden desde la posición 0, y datos «posición=valor».
//   LDA 14; LDB 15; ADD; OUT; HLT; 14=5; 15=3
// Los números van en decimal (0 a 15) o en binario con 0b (0b0101). Lo que sigue a «#» es un comentario.
(function (G) {
  'use strict';
  const CODIGO = { LDA: 0, LDB: 1, STA: 2, JMP: 3, JZ: 4, OUT: 5, HLT: 6, NOP: 7, LOG: 8, ADD: 10, SUB: 11 };
  // Operaciones lógicas: el operando es la tabla de verdad f(A, B) que aplican los 74LS151 a cada bit.
  // Bit 0 del operando = f con A = 0 y B = 0; bit 1 = A = 1, B = 0; bit 2 = A = 0, B = 1; bit 3 = A = 1, B = 1.
  const LOGICAS = { AND: 0b1000, OR: 0b1110, XOR: 0b0110, NOT: 0b0101, NAND: 0b0111, NOR: 0b0001, XNOR: 0b1001 };
  const NOMBRE_LOGICA = Object.fromEntries(Object.entries(LOGICAS).map(([k, v]) => [v, k]));
  const CON_DIRECCION = new Set(['LDA', 'LDB', 'STA', 'JMP', 'JZ']);
  const SALTOS = new Set(['JMP', 'JZ']);
  const SIN_OPERANDO = new Set(['OUT', 'HLT', 'NOP', 'ADD', 'SUB']);
  const NOMBRES = ['LDA', 'LDB', 'STA', 'JMP', 'JZ', 'OUT', 'HLT', 'NOP'];

  function numero(t) {
    if (/^0b[01]{1,4}$/i.test(t)) return parseInt(t.slice(2), 2);
    if (/^\d{1,2}$/.test(t)) return +t;
    return NaN;
  }

  // Devuelve { ok: true, palabras, lineas } o { ok: false, error }.
  function ensamblar(texto) {
    const palabras = Array(16).fill(0);
    const usa = Array(16).fill(null);          // qué ocupa cada posición: 'codigo', 'operando' (usado) o 'libre'
    const lineas = [], datos = [];
    const partes = String(texto).split(/[;\n]/).map(s => s.replace(/#.*/, '').trim()).filter(Boolean);
    for (const parte of partes) {
      const d = /^(\S+)\s*=\s*(\S+)$/.exec(parte);
      if (d) {
        const dir = numero(d[1]), v = numero(d[2]);
        if (!(dir >= 0 && dir <= 15)) return { ok: false, error: `«${parte}»: la posición debe ir de 0 a 15` };
        if (!(v >= 0 && v <= 15)) return { ok: false, error: `«${parte}»: el valor debe ir de 0 a 15` };
        datos.push({ dir, v, parte });
        continue;
      }
      const t = parte.toUpperCase().split(/\s+/);
      const nom = t[0], arg = t[1];
      if (t.length > 2) return { ok: false, error: `«${parte}»: sobra texto` };
      const k = lineas.length;
      if (k >= 8) return { ok: false, error: 'Hay más de 8 instrucciones: la memoria tiene 16 posiciones y cada instrucción ocupa 2' };
      let op, opr = 0, usaOperando = false;
      if (nom in LOGICAS) {
        if (arg !== undefined) return { ok: false, error: `«${parte}»: ${nom} no lleva operando` };
        op = CODIGO.LOG; opr = LOGICAS[nom]; usaOperando = true;
      } else if (nom === 'LOG') {
        const f = numero(arg ?? '');
        if (!(f >= 0 && f <= 15)) return { ok: false, error: `«${parte}»: LOG necesita una tabla de verdad de 0 a 15` };
        op = CODIGO.LOG; opr = f; usaOperando = true;
      } else if (CON_DIRECCION.has(nom)) {
        const n = numero(arg ?? '');
        if (!(n >= 0 && n <= 15)) return { ok: false, error: `«${parte}»: ${nom} necesita una posición de 0 a 15` };
        if (SALTOS.has(nom) && n % 2) return { ok: false, error: `«${parte}»: el destino de un salto debe ser par (cada instrucción empieza en una posición par)` };
        op = CODIGO[nom]; opr = n; usaOperando = true;
      } else if (SIN_OPERANDO.has(nom)) {
        if (arg !== undefined) return { ok: false, error: `«${parte}»: ${nom} no lleva operando` };
        op = CODIGO[nom];
      } else return { ok: false, error: `«${parte}»: instrucción desconocida` };
      palabras[2 * k] = op; palabras[2 * k + 1] = opr;
      usa[2 * k] = 'codigo'; usa[2 * k + 1] = usaOperando ? 'operando' : 'libre';
      lineas.push(desensamblar(op, opr));
    }
    for (const { dir, v, parte } of datos) {
      if (usa[dir] === 'codigo') return { ok: false, error: `«${parte}»: la posición ${dir} es el código de la instrucción ${dir / 2 + 1}` };
      if (usa[dir] === 'operando') return { ok: false, error: `«${parte}»: la posición ${dir} es el operando de ${lineas[(dir - 1) / 2]}` };
      palabras[dir] = v;
    }
    return { ok: true, palabras, lineas };
  }

  // Texto de una instrucción tal como la decodifica el hardware (los códigos sin nombre se leen igual que el chip).
  function desensamblar(op, opr) {
    if (op === null || op === undefined) return '—';
    if (op < 8) return CON_DIRECCION.has(NOMBRES[op]) ? `${NOMBRES[op]} ${opr ?? '?'}` : NOMBRES[op];
    const arit = (op >> 1) & 1, resta = op & 1;
    if (arit) return resta ? 'SUB' : 'ADD';
    return NOMBRE_LOGICA[opr] || `LOG ${(opr ?? 0).toString(2).padStart(4, '0')}`;
  }
  // ¿La instrucción usa su operando? (si no, su segunda posición puede guardar un dato).
  const usaOperando = op => op >= 8 ? !((op >> 1) & 1) : CON_DIRECCION.has(NOMBRES[op]);

  // Texto de cada posición: recorre el programa desde 0 (siguiendo JMP y JZ hasta HLT) para saber cuáles son instrucciones.
  function textoMemoria(mem) {
    const codigo = new Set(), pendientes = [0];
    while (pendientes.length) {
      let d = pendientes.pop();
      while (d <= 14 && !codigo.has(d) && mem[d] !== null && mem[d] !== undefined) {
        codigo.add(d);
        const op = mem[d];
        if (op === CODIGO.HLT) break;
        if (op === CODIGO.JMP) { pendientes.push(mem[d + 1] & 14); break; }
        if (op === CODIGO.JZ) pendientes.push(mem[d + 1] & 14);
        d += 2;
      }
    }
    return mem.map((w, i) => {
      if (w === null || w === undefined) return '—';
      if (codigo.has(i)) return desensamblar(w, mem[i + 1]);
      if (codigo.has(i - 1)) return usaOperando(mem[i - 1]) ? 'operando' : 'dato';
      return 'dato';
    });
  }

  const E = { CODIGO, LOGICAS, ensamblar, desensamblar, usaOperando, textoMemoria };
  if (typeof module === 'object' && module.exports) module.exports = E;
  const S = G.SIM4E = G.SIM4E || {};
  S.ASM = E;
})(globalThis);
