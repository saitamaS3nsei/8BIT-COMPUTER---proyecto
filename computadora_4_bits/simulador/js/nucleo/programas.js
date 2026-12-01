// Programación de la memoria con los interruptores (igual que a mano) y lectura del estado de la CPU.
(function (G) {
  'use strict';
  const S = G.SIM4;

  // Lista de acciones para escribir las 16 posiciones: AUTO=0, PROG=1, y por cada dirección
  // pone los DIP y pulsa ESCRIBIR (la celda se escribe al presionar). Al final apaga los DIP de datos.
  // AUTO va primero en 0 para que el cambio de PROG no dé un pulso de reloj suelto.
  S.accionesProgramar = function (palabras) {
    const a = [];
    a.push({ tipo: 'slide', rol: '2:AUTO', pos: 0, texto: 'AUTO en 0 (reloj paso a paso)' });
    a.push({ tipo: 'slide', rol: '2:PROG', pos: 1, texto: 'PROG en 1 (modo programación)' });
    a.push({ tipo: 'esperar', s: 0.05 });
    palabras.forEach((w, dir) => {
      for (let i = 0; i < 4; i++) a.push({ tipo: 'dip', rol: '5:DIP DIRECCION', i, on: !!((dir >> i) & 1) });
      for (let i = 0; i < 4; i++) a.push({ tipo: 'dip', rol: '4:DIP DATOS', i, on: !!((w >> i) & 1) });
      a.push({ tipo: 'esperar', s: 0.03, texto: `Dirección ${dir} (${S.bin(dir, 4)}): dato ${S.bin(w, 4)}` });
      a.push({ tipo: 'pulsar', rol: '5:ESCRIBIR', abajo: true });
      a.push({ tipo: 'esperar', s: 0.04 });
      a.push({ tipo: 'pulsar', rol: '5:ESCRIBIR', abajo: false });
      a.push({ tipo: 'esperar', s: 0.04 });
    });
    for (let i = 0; i < 4; i++) a.push({ tipo: 'dip', rol: '4:DIP DATOS', i, on: false });
    a.push({ tipo: 'esperar', s: 0.02 });
    return a;
  };

  // Qué piezas hacen falta para programar con los interruptores.
  S.faltaParaProgramar = function (doc) {
    const necesarios = ['2:AUTO', '2:PROG', '4:DIP DATOS', '5:DIP DIRECCION', '5:ESCRIBIR'];
    return necesarios.filter(r => !S.parteDeRol(doc, r)).map(r => S.diseno.roles.get(r).nombre);
  };

  // Ejecuta una acción sobre el documento y el motor. Devuelve los segundos a esperar.
  S.ejecutarAccion = function (doc, motor, acc) {
    if (acc.tipo === 'esperar') return acc.s;
    const p = S.parteDeRol(doc, acc.rol);
    if (!p) throw new Error(`Falta ${S.diseno.roles.get(acc.rol).nombre}`);
    if (acc.tipo === 'slide') { if (p.props.pos !== acc.pos) { p.props.pos = acc.pos; motor.enlazar(); } }
    else if (acc.tipo === 'dip') { if (p.props.sw[acc.i] !== acc.on) { p.props.sw[acc.i] = acc.on; motor.enlazar(); } }
    else if (acc.tipo === 'pulsar') motor.pulsar(p.id, acc.abajo);
    return 0;
  };

  // Contenido de los registros, leído del estado interno de cada chip.
  S.leerCPU = function (doc, motor) {
    const C = S.diseno.CPU;
    const comp = rol => { const p = S.parteDeRol(doc, rol); const c = p && motor.comp(p.id); return c && c.alimentado && c.st ? c : null; };
    const q = (rol, m = 15) => { const c = comp(rol); return c ? c.st.q & m : null; };
    const hlt = comp(C.HLT);
    return {
      A: q(C.A), B: q(C.B), IR: q(C.IR), OUT: q(C.OUT), MAR: q(C.MAR), MDR: q(C.MDR),
      PC: q(C.PC), FASE: q(C.FASE, 7), FLAGS: q(C.BANDERAS),
      HALTED: hlt ? hlt.st.q[0] : null, memoria: S.diseno.CELDAS.map(r => q(r))
    };
  };

  // Texto de cada posición de memoria. Recorre el programa desde la dirección 0 (siguiendo JMP y JZ hasta HLT)
  // para saber qué posiciones son instrucciones; las que no se ejecutan son datos.
  S.textoMemoria = function (mem) {
    const codigo = new Set(), pendientes = [0];
    while (pendientes.length) {
      let d = pendientes.pop();
      while (d < 15 && !codigo.has(d) && mem[d] !== null && mem[d] !== undefined) {
        codigo.add(d);
        const op = mem[d];
        if (op === 14) break;
        if (op === 11) { pendientes.push(mem[d + 1]); break; }
        if (op === 12) pendientes.push(mem[d + 1]);
        d += 2;
      }
    }
    return mem.map((w, i) => {
      if (w === null || w === undefined) return '—';
      if (codigo.has(i)) return S.EMU.desensamblar(w, mem[i + 1]);
      if (codigo.has(i - 1)) return S.EMU.CON_OPERANDO.has(mem[i - 1]) ? 'operando' : 'sin uso';
      return 'dato';
    });
  };
})(globalThis);
