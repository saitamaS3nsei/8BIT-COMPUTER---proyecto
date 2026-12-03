// Carga de programas en el ESP32 (como el comando «cargar» del monitor serie) y lectura del estado de la CPU.
(function (G) {
  'use strict';
  const S = G.SIM4E;
  const C = () => S.diseno.CPU;

  // Escribe las 16 palabras en el ESP32: lo que hace el programa memoria_esp32 al recibir «cargar N» o «asm …».
  // La memoria del ESP32 sigue igual al pulsar RESET (como una RAM real); para volver al programa original hay que cargarlo otra vez.
  // nombre: clave de S.PROGRAMAS o 'asm' (escrito a mano); fuente: el texto del programa.
  S.cargarEnEsp32 = function (doc, motor, palabras, nombre, fuente) {
    const p = S.parteDeRol(doc, C().ESP32);
    if (!p) throw new Error('Falta el ESP32');
    p.props.memoria = palabras.slice(0, 16).map(w => w & 15);
    p.props.programa = nombre || null;
    p.props.fuente = fuente || (S.PROGRAMAS[nombre] ? S.PROGRAMAS[nombre].fuente : null);
    const c = motor && motor.comp(p.id);
    if (c && c.st) { c.st.mem = null; motor.sucios.add(c); motor.asentar(); }
    return p;
  };

  // Acciones para cargar un programa: AUTO en 0, el programa al ESP32 y RESET (presionar y soltar), igual que a mano.
  S.accionesCargar = function (palabras, nombre, fuente) {
    return [
      { tipo: 'slide', rol: C().AUTO, pos: 0, texto: 'AUTO en 0 (reloj paso a paso)' },
      { tipo: 'esp32', palabras, nombre, fuente, texto: 'Programa al ESP32' },
      { tipo: 'esperar', s: 0.03 },
      { tipo: 'pulsar', rol: C().RESET, abajo: true, texto: 'RESET' },
      { tipo: 'esperar', s: 0.04 },
      { tipo: 'pulsar', rol: C().RESET, abajo: false },
      { tipo: 'esperar', s: 0.04 }
    ];
  };

  // Qué piezas hacen falta para cargar y ejecutar programas.
  S.faltaParaProgramar = function (doc) {
    return [C().ESP32, C().RESET, C().AUTO].filter(r => !S.parteDeRol(doc, r)).map(r => S.diseno.roles.get(r).nombre);
  };

  // Ejecuta una acción sobre el documento y el motor. Devuelve los segundos a esperar.
  S.ejecutarAccion = function (doc, motor, acc) {
    if (acc.tipo === 'esperar') return acc.s;
    if (acc.tipo === 'esp32') { S.cargarEnEsp32(doc, motor, acc.palabras, acc.nombre, acc.fuente); return 0; }
    const p = S.parteDeRol(doc, acc.rol);
    if (!p) throw new Error(`Falta ${S.diseno.roles.get(acc.rol).nombre}`);
    if (acc.tipo === 'slide') { if (p.props.pos !== acc.pos) { p.props.pos = acc.pos; motor.enlazar(); } }
    else if (acc.tipo === 'pulsar') motor.pulsar(p.id, acc.abajo);
    return 0;
  };

  // Contenido de los registros, leído del estado interno de cada chip (de los 74LS377 se usan los bits 1 a 4).
  // FLAGS es el registro tal como está en el 74LS377: bit 0 = /Z, bit 1 = C, bit 2 = N, bit 3 = Z.
  S.leerCPU = function (doc, motor) {
    const R = C();
    const comp = rol => { const p = S.parteDeRol(doc, rol); const c = p && motor.comp(p.id); return c && c.alimentado && c.st ? c : null; };
    const q = (rol, m = 15) => { const c = comp(rol); return c ? c.st.q & m : null; };
    const ff = comp(R.FASE), esp = comp(R.ESP32), pEsp = S.parteDeRol(doc, R.ESP32);
    const memoria = esp && esp.st.mem ? esp.st.mem.slice() : pEsp ? S.memoriaInicialEsp32(pEsp) : Array(16).fill(null);
    return {
      A: q(R.A), B: q(R.B), IR: q(R.IR), OUT: q(R.OUT), PC: q(R.PC, 7), FLAGS: q(R.BANDERAS),
      FASE: ff ? ff.st.q[0] : null, HALTED: ff ? ff.st.q[1] : null, memoria, esp32: !!esp
    };
  };
  // Banderas legibles a partir del registro.
  S.banderas = f => f === null || f === undefined ? null : { Z: (f >> 3) & 1, C: (f >> 1) & 1, N: (f >> 2) & 1 };

  S.textoMemoria = mem => S.ASM.textoMemoria(mem);
})(globalThis);
