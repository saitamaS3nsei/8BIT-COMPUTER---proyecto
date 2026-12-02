// Pruebas del núcleo del simulador de 4 bits con Node: arma la computadora automáticamente, revisa el armado,
// carga los programas con los interruptores y compara cada pulso con el modelo de referencia (emulador.js).
// Uso: node computadora_4_bits/simulador/pruebas/prueba-nucleo.js
'use strict';
const path = require('path');
const dir = path.join(__dirname, '..', 'js', 'nucleo');
for (const f of ['base', 'geometria', 'chips', 'piezas', 'datos', 'emulador', 'diseno', 'motor', 'verificador', 'autoarmado', 'programas']) require(path.join(dir, `${f}.js`));
const S = globalThis.SIM4;

let fallos = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`); if (!cond) fallos++; };
const b4 = v => S.bin(v, 4);

// 1. Armado automático paso a paso: cada paso armado debe quedar completo y sin cortos.
for (let hasta = 1; hasta <= 8; hasta++) {
  const doc = S.autoArmar(hasta);
  const m = new S.Motor(doc);
  const v = S.verificar(doc, m);
  const pasos = v.pasos.filter(p => p.n <= hasta);
  const incompletos = pasos.filter(p => !p.completo).map(p => {
    const r = p.revisiones.filter(x => x.st !== 'ok' && x.def.tipo !== 'desacople').map(x => x.msg);
    const roles = p.roles.filter(x => !x.id || x.cuenta.ok + x.cuenta.pendiente < x.pines).map(x => `${x.nombre} ${JSON.stringify(x.cuenta)}`);
    return `paso ${p.n}: ${p.hechos}/${p.total} ${roles.concat(r).slice(0, 4).join(' | ')}`;
  });
  ok(!incompletos.length && !v.cortos.length && !v.entradasLibres.length,
    `Solución hasta el paso ${hasta}: ${doc.boards.length} protoboards, ${doc.parts.length} piezas, ${doc.wires.length} cables` +
    (incompletos.length ? ` | ${incompletos.join(' || ')}` : '') + (v.cortos.length ? ` | cortos: ${v.cortos.map(c => c.senales.join('+')).join(', ')}` : '') +
    (v.entradasLibres.length ? ` | entradas libres: ${v.entradasLibres.length}` : '') + (v.temporales.length ? ` | cables temporales: ${v.temporales.map(t => t.join('-')).join(', ')}` : ''));
}

// 2. Computadora completa: sin errores eléctricos y con los desacoples recomendados.
const doc = S.autoArmar(8);
const motor = new S.Motor(doc, { semilla: 7 });
const diag = motor.diagnostico().filter(d => d.nivel !== 'info');
ok(diag.length === 0, `Computadora completa sin avisos eléctricos${diag.length ? ': ' + diag.slice(0, 5).map(d => d.texto).join(' | ') : ''}`);
const desac = S.verificar(doc, motor).pasos[7].revisiones.find(r => r.def.tipo === 'desacople');
ok(desac.st === 'ok', desac.msg);
const c555 = motor.comps.find(c => c.def.reloj);
ok(c555 && c555.tiempos.ok, `NE555: ${c555 && c555.tiempos.msg} (R1=${c555 && S.ohm(c555.tiempos.R1)}, R2=${c555 && S.ohm(c555.tiempos.R2)}, C=${c555 && S.faradio(c555.tiempos.C)})`);
console.log(`     Consumo estimado: ${motor.corriente().toFixed(2)} A`);

function correr(acciones) {
  for (const a of acciones) { const s = S.ejecutarAccion(doc, motor, a); motor.avanzar(s || 0.001); }
}
const pot = doc.parts.find(p => p.rol === '2:POT');
const pulsoPaso = [{ tipo: 'pulsar', rol: '2:PASO', abajo: true }, { tipo: 'esperar', s: 0.02 }, { tipo: 'pulsar', rol: '2:PASO', abajo: false }, { tipo: 'esperar', s: 0.02 }];
const CAMPOS = ['PC', 'FASE', 'MAR', 'MDR', 'IR', 'A', 'B', 'OUT', 'FLAGS', 'HALTED'];
const delEmu = e => ({ PC: e.PC, FASE: e.PH, MAR: e.MAR, MDR: e.MDR, IR: e.IR, A: e.A, B: e.B, OUT: e.OUT, FLAGS: e.FLAGS, HALTED: e.HALTED });
const diferencias = (cpu, esp) => CAMPOS.filter(k => cpu[k] !== esp[k]).map(k => `${k}: ${cpu[k]} en vez de ${esp[k]}`);

function cargar(prog) {
  correr(S.accionesProgramar(prog.words));
  const mem = S.leerCPU(doc, motor).memoria;
  return mem.every((w, i) => w === prog.words[i]) ? null : mem.map(b4).join(' ');
}
function revisarFinal(nombre, prog, modo, extra = '') {
  const cpu = S.leerCPU(doc, motor), e = prog.expect;
  const malos = ['OUT', 'A', 'B', 'PC', 'FLAGS', 'HALTED'].filter(k => cpu[k] !== e[k]).map(k => `${k} esperado ${e[k]} obtenido ${cpu[k]}`);
  if (cpu.memoria.some((w, i) => w !== e.MEM[i])) malos.push(`memoria final ${cpu.memoria.map(b4).join(' ')}`);
  ok(!malos.length, `${nombre} (${modo}): OUT=${b4(cpu.OUT)} A=${b4(cpu.A)} B=${b4(cpu.B)} PC=${cpu.PC} VNCZ=${b4(cpu.FLAGS)}${extra}${malos.length ? ' | ' + malos.join('; ') : ''}`);
}

// Modo automático (reloj del 555), con todos los programas.
const t0 = Date.now();
for (const [nombre, prog] of Object.entries(S.PROGRAMAS)) {
  const mal = cargar(prog);
  if (mal) { ok(false, `${nombre}: la memoria quedó ${mal}`); continue; }
  pot.props.pos = 0.1; motor.enlazar();
  correr([{ tipo: 'slide', rol: '2:PROG', pos: 0 }, { tipo: 'esperar', s: 0.02 }, { tipo: 'slide', rol: '2:AUTO', pos: 1 }]);
  motor.avanzar(3);
  revisarFinal(nombre, prog, 'reloj 555');
}
// Paso a paso, con rebotes: después de cada pulsación de PASO, los registros deben coincidir con el modelo de referencia.
for (const [nombre, prog] of Object.entries(S.PROGRAMAS)) {
  const mal = cargar(prog);
  if (mal) { ok(false, `${nombre}: la memoria quedó ${mal}`); continue; }
  correr([{ tipo: 'slide', rol: '2:PROG', pos: 0 }, { tipo: 'esperar', s: 0.02 }]);
  const traza = S.EMU.emular(prog.words).traza;
  let primero = diferencias(S.leerCPU(doc, motor), delEmu(traza[0])).length ? 'inicio' : null;
  for (let k = 1; k <= prog.pulsos + 3 && !primero; k++) {
    correr(pulsoPaso);
    const d = diferencias(S.leerCPU(doc, motor), delEmu(traza[Math.min(k, traza.length - 1)]));
    if (d.length) primero = `pulso ${k}: ${d.join(', ')}`;
  }
  revisarFinal(nombre, prog, 'paso a paso', primero ? ` | difiere del modelo en el ${primero}` : ` · ${prog.pulsos} pulsos iguales al modelo, y 3 más sin cambios tras HLT`);
}
// RESET a mitad de un programa: vuelve a empezar y llega al mismo resultado.
{
  const prog = S.PROGRAMAS.P3_JZ_NO_SALTA;
  cargar(prog);
  correr([{ tipo: 'slide', rol: '2:PROG', pos: 0 }, { tipo: 'esperar', s: 0.02 }]);
  for (let k = 0; k < 13; k++) correr(pulsoPaso);
  correr([{ tipo: 'pulsar', rol: '2:RESET', abajo: true }, { tipo: 'esperar', s: 0.02 }]);
  const r = S.leerCPU(doc, motor);
  const borrado = ['PC', 'FASE', 'MAR', 'IR', 'A', 'B', 'OUT', 'FLAGS'].every(k => r[k] === 0);
  correr([{ tipo: 'pulsar', rol: '2:RESET', abajo: false }, { tipo: 'esperar', s: 0.02 }]);
  for (let k = 0; k < prog.pulsos + 2; k++) correr(pulsoPaso);
  const f = S.leerCPU(doc, motor);
  ok(borrado && f.OUT === prog.expect.OUT && f.HALTED === 1, `RESET a mitad del programa borra los registros (${borrado ? 'sí' : 'no'}) y al repetirlo OUT=${b4(f.OUT)}`);
}
console.log(`     Tiempo de las ejecuciones: ${((Date.now() - t0) / 1000).toFixed(1)} s`);

// 3. Las pruebas que la guía pide al terminar los pasos intermedios funcionan con el armado de ese paso.
{
  const geo = S.geo;
  const parte = (d, rol) => d.parts.find(p => p.rol === rol);
  const accion = (d, m, lista) => { for (const a of lista) { const s = S.ejecutarAccion(d, m, a); m.avanzar(s || 0.001); } };
  const pinesDe = (d, sig) => d.parts.filter(p => p.rol && S.diseno.roles.has(p.rol)).flatMap(p => Object.entries(S.diseno.roles.get(p.rol).nets).filter(([, s]) => s === sig).map(([pin]) => ({ p, pin })));
  const valor = (d, m, sig) => { const x = pinesDe(d, sig)[0]; return S.leer(m.valorRed(m.redDePin(x.p.id, x.pin))); };
  const nibble = (d, m, pre) => [0, 1, 2, 3].reduce((a, k) => a | (valor(d, m, `${pre}${k}`) << k), 0);
  // Cable temporal desde un agujero libre de la tira de la señal hasta el riel + o − de esa mitad de la protoboard.
  function aRiel(d, sig, pol) {
    const o = S.ocupacion(d);
    for (const { p, pin } of pinesDe(d, sig)) {
      const k = geo.leerClave(S.huella(p).find(h => String(h.pin) === String(pin)).clave);
      const filas = geo.mitad(k.fila) === 'U' ? ['a', 'b', 'c', 'd', 'e'] : ['j', 'i', 'h', 'g', 'f'];
      const a = filas.map(f => geo.clave(k.tablero, f, k.col)).find(c => !o.has(c));
      const b = geo.COLS_RIEL.map(c => geo.clave(k.tablero, (geo.mitad(k.fila) === 'U' ? 'T' : 'B') + pol, c)).find(c => !o.has(c));
      if (a && b) { d.wires.push({ id: `t${d.wires.length}`, a, b, color: '#e67e22' }); return; }
    }
    throw new Error(`No hay agujeros libres para unir ${sig}`);
  }
  const pasoPulso = [{ tipo: 'pulsar', rol: '2:PASO', abajo: true }, { tipo: 'esperar', s: 0.02 }, { tipo: 'pulsar', rol: '2:PASO', abajo: false }, { tipo: 'esperar', s: 0.02 }];

  // Paso 2: con PROG en 0 y AUTO en 1 el reloj del sistema oscila; con PROG en 1 no.
  {
    const d = S.autoArmar(2), m = new S.Motor(d, { semilla: 11 });
    const muestras = prog => { parte(d, '2:PROG').props.pos = prog; parte(d, '2:AUTO').props.pos = 1; m.enlazar(); let c = 0, ant = valor(d, m, 'SYSCLK'); for (let i = 0; i < 100; i++) { m.avanzar(0.01); const v = valor(d, m, 'SYSCLK'); if (v !== ant) c++; ant = v; } return c; };
    const run = muestras(0), prog = muestras(1);
    ok(run > 4 && prog === 0, `Prueba del paso 2: con PROG en 0 y AUTO en 1, SYSCLK cambia ${run} veces en 1 s; con PROG en 1 se queda quieto (${prog} cambios)`);
  }
  // Paso 3: cada pulsación de PASO (con rebotes) avanza el PC en 1.
  {
    const d = S.autoArmar(3), m = new S.Motor(d, { semilla: 12 });
    accion(d, m, [{ tipo: 'slide', rol: '2:AUTO', pos: 0 }, { tipo: 'slide', rol: '2:PROG', pos: 0 }, { tipo: 'esperar', s: 0.02 }]);
    const pcs = [];
    for (let k = 0; k < 6; k++) { accion(d, m, pasoPulso); pcs.push(nibble(d, m, 'PC')); }
    ok(pcs.join() === '1,2,3,4,5,6', `Prueba del paso 3: los LEDs del PC cuentan ${pcs.join(', ')} con 6 pulsaciones de PASO`);
  }
  // Paso 4: los interruptores llegan al bus con PROG en 1 y los registros quedan en 0. Con 4 cables temporales
  // en el bus y /G1 del registro A a GND, un pulso carga 0101; RESET lo borra.
  {
    const d = S.autoArmar(4), m = new S.Motor(d, { semilla: 13 });
    parte(d, '4:DIP DATOS').props.sw = [false, true, false, true]; m.enlazar();
    const bus = nibble(d, m, 'BUS'), cpu = S.leerCPU(d, m);
    const ceros = ['MAR', 'IR', 'A', 'B', 'OUT', 'MDR'].every(k => cpu[k] === 0);
    accion(d, m, [{ tipo: 'slide', rol: '2:PROG', pos: 0 }, { tipo: 'esperar', s: 0.02 }]);
    aRiel(d, 'BUS0', '+'); aRiel(d, 'BUS1', '-'); aRiel(d, 'BUS2', '+'); aRiel(d, 'BUS3', '-'); aRiel(d, 'nA_LD', '-');
    m.construir();
    accion(d, m, pasoPulso);
    const c2 = S.leerCPU(d, m);
    accion(d, m, [{ tipo: 'pulsar', rol: '2:RESET', abajo: true }, { tipo: 'esperar', s: 0.02 }, { tipo: 'pulsar', rol: '2:RESET', abajo: false }, { tipo: 'esperar', s: 0.02 }]);
    const c3 = S.leerCPU(d, m);
    ok(bus === 0b1010 && ceros && c2.A === 0b0101 && c2.B === 0 && c3.A === 0,
      `Prueba del paso 4: bus = ${b4(bus)} con los DIP en 1010, registros en 0 (${ceros}); con los cables temporales A carga ${b4(c2.A)} (B sigue en ${b4(c2.B)}) y RESET lo deja en ${b4(c3.A)}`);
  }
  // Paso 5: se graban las 16 celdas con PROG en 1. Con PROG en 0 (MAR en 0) y el cable temporal de MEM_RD
  // pasado de GND a +5 V, el bus muestra la celda 0.
  {
    const d = S.autoArmar(5), m = new S.Motor(d, { semilla: 14 });
    const palabras = [11, 1, 2, 3, 4, 5, 6, 7, 8, 6, 10, 12, 13, 14, 15, 9];
    accion(d, m, S.accionesProgramar(palabras));
    const mem = S.leerCPU(d, m).memoria;
    accion(d, m, [{ tipo: 'slide', rol: '2:PROG', pos: 0 }, { tipo: 'esperar', s: 0.02 }]);
    const w = d.wires.find(x => x.temporal && x.sig === 'MEM_RD');
    const k = geo.leerClave(w.b), o = S.ocupacion(d);
    w.b = geo.COLS_RIEL.map(c => geo.clave(k.tablero, k.fila[0] + '+', c)).find(c => !o.has(c));
    m.construir();
    const bus = nibble(d, m, 'BUS');
    ok(mem.join() === palabras.join() && bus === 11 && !m.diagnostico().some(x => x.nivel === 'error'),
      `Prueba del paso 5: las 16 celdas quedan grabadas (${mem.map(b4).join(' ')}) y al leer la celda 0 el bus muestra ${b4(bus)}, sin conflictos`);
  }
  // Paso 7: los LEDs de fase cuentan 0 a 4 y vuelven a 0.
  {
    const d = S.autoArmar(7), m = new S.Motor(d, { semilla: 15 });
    accion(d, m, S.accionesProgramar(Array(16).fill(0)));
    accion(d, m, [{ tipo: 'slide', rol: '2:PROG', pos: 0 }, { tipo: 'esperar', s: 0.02 }]);
    const fases = [];
    for (let k = 0; k < 7; k++) { accion(d, m, pasoPulso); fases.push(valor(d, m, 'PH0') | (valor(d, m, 'PH1') << 1) | (valor(d, m, 'PH2') << 2)); }
    ok(fases.join() === '1,2,3,4,0,1,2', `Prueba del paso 7: los LEDs PH0 a PH2 marcan las fases ${fases.join(', ')}`);
  }
}

// 4. El verificador detecta errores de armado.
{
  const d = S.autoArmar(8);
  const m = new S.Motor(d);
  const v0 = S.verificar(d, m);
  const p161 = d.parts.find(p => p.rol === '3:74LS161 PC');
  const clave = S.huella(p161).find(h => h.pin === 2).clave;
  const tira = S.geo.tira(S.geo.leerClave(clave).fila, S.geo.leerClave(clave).col);
  const enTira = w => [w.a, w.b].some(k => { const x = S.geo.leerClave(k); return x && x.agujero && x.tablero === p161.at.board && S.geo.tira(x.fila, x.col) === tira; });
  d.wires = d.wires.filter(w => !enTira(w));
  m.construir();
  const v1 = S.verificar(d, m);
  ok(v0.faltan.length === 0 && v1.faltan.some(f => f.sig === 'SYSCLK'), `Detecta un cable que falta (CLK del PC): ${v1.faltan.length} conexión(es) por hacer`);
  const pA = d.parts.find(p => p.rol === '4:74LS173 A'), pB = d.parts.find(p => p.rol === '4:74LS173 B');
  const ka = S.huella(pA).find(h => h.pin === 3).clave, kb = S.huella(pB).find(h => h.pin === 3).clave;
  const libre = k => { const x = S.geo.leerClave(k); const occ = S.ocupacion(d); return ['a', 'b', 'c', 'd'].map(f => S.geo.clave(x.tablero, f, x.col)).concat(['j', 'i', 'h', 'g'].map(f => S.geo.clave(x.tablero, f, x.col))).find(z => S.geo.tira(S.geo.leerClave(z).fila, x.col) === S.geo.tira(x.fila, x.col) && !occ.has(z)); };
  d.wires.push({ id: 'wx', a: libre(ka), b: libre(kb), color: '#f00' });
  m.construir();
  const v2 = S.verificar(d, m);
  ok(v2.cortos.some(c => c.senales.includes('A0') && c.senales.includes('B0')), 'Detecta un corto entre A0 y B0');
  // Con PROG en 1 el reset borra los registros (CLR): se pasa a PROG 0 para poder darles valores distintos.
  d.parts.find(p => p.rol === '2:PROG').props.pos = 0; m.enlazar();
  const cA = m.comp(pA.id), cB = m.comp(pB.id);
  cA.st.q = 0x01; cB.st.q = 0x00; m.sucios.add(cA); m.sucios.add(cB); m.asentar();
  const conflicto = m.diagnostico().some(x => x.nivel === 'error' && x.texto.startsWith('Conflicto'));
  ok(conflicto, 'El motor marca conflicto eléctrico cuando A0 y B0 tienen valores distintos');
}
// 5. Chip con la alimentación invertida se quema.
{
  const d = S.docInicial();
  d.parts[0].props.on = true;
  const f = d.parts[0].id;
  d.parts.push({ id: 'pc', type: '7400', at: { board: 'b1', col: 10, flip: true }, props: {} });
  d.wires.push({ id: 'w1', a: `${f}:+`, b: 'b1/T+3' }, { id: 'w2', a: `${f}:-`, b: 'b1/T-3' });
  d.wires.push({ id: 'w3', a: 'b1/a10', b: 'b1/T+4' }, { id: 'w4', a: 'b1/j16', b: 'b1/B-5' }, { id: 'w5', a: 'b1/T+5', b: 'b1/B+3' }, { id: 'w6', a: 'b1/T-5', b: 'b1/B-3' });
  const m = new S.Motor(d);
  ok(!!m.estado('pc').quemado, `Chip girado al revés se quema: ${m.estado('pc').quemado}`);
}
// 6. El 74LS173: carga solo con /G1 y /G2 en 0, CLR borra y la salida se apaga con M o N en 1.
{
  const def = S.CHIPS['74173'];
  const c = { st: def.init(() => 0.5) };
  const pines = { 1: 0, 2: 0, 7: 0, 9: 0, 10: 0, 11: 1, 12: 0, 13: 1, 14: 0, 15: 0 };
  const sal = {};
  const ev = () => def.eval(c, p => pines[p], (p, v) => { sal[p] = v; });
  const flanco = () => { pines[7] = 0; ev(); pines[7] = 1; ev(); };
  const q = () => [3, 4, 5, 6].map((p, i) => sal[p] << i).reduce((a, b) => a | b, 0);
  flanco(); const cargo = q() === 0b1010;
  pines[14] = 1; pines[9] = 1; flanco(); const noG1 = q() === 0b1010;
  pines[9] = 0; pines[10] = 1; flanco(); const noG2 = q() === 0b1010;
  pines[10] = 0; flanco(); const cargo2 = q() === 0b1011;
  pines[1] = 1; ev(); const alta = [3, 4, 5, 6].every(p => sal[p] === S.V.Z);
  pines[1] = 0; pines[15] = 1; ev(); const clr = q() === 0;
  ok(cargo && noG1 && noG2 && cargo2 && alta && clr, `74LS173: carga con /G1=/G2=0 (${cargo && cargo2}), retiene con /G1 o /G2 en 1 (${noG1 && noG2}), alta impedancia con M=1 (${alta}), CLR borra (${clr})`);
}
// 7. El latch antirrebote: sin latch, un pulsador que rebota da varios pulsos.
{
  const d = S.docInicial();
  d.parts[0].props.on = true;
  const f = d.parts[0].id;
  d.wires.push({ id: 'w1', a: `${f}:+`, b: 'b1/T+3' }, { id: 'w2', a: `${f}:-`, b: 'b1/T-3' }, { id: 'w5', a: 'b1/T+4', b: 'b1/B+3' }, { id: 'w6', a: 'b1/T-4', b: 'b1/B-3' });
  d.parts.push({ id: 'cnt', type: '74161', at: { board: 'b1', col: 10, flip: false }, props: {} });
  d.wires.push({ id: 'v', a: 'b1/a10', b: 'b1/T+5' }, { id: 'g', a: 'b1/j17', b: 'b1/B-5' });
  d.wires.push({ id: 'clr', a: 'b1/j10', b: 'b1/B+4' }, { id: 'enp', a: 'b1/i16', b: 'b1/B+5' }, { id: 'ent', a: 'b1/b16', b: 'b1/T+6' }, { id: 'ld', a: 'b1/b17', b: 'b1/T+7' });
  d.parts.push({ id: 'btn', type: 'btn2', at: { board: 'b1', row: 'h', col: 30, flip: false }, props: {} });
  d.wires.push({ id: 'bg', a: 'b1/j31', b: 'b1/B-6' }, { id: 'clk', a: 'b1/g30', b: 'b1/i11' });
  d.parts.push({ id: 'pu', type: 'res', leads: { 1: 'b1/i30', 2: 'b1/B+7' }, props: { valor: 10000 } });
  const m = new S.Motor(d, { semilla: 3 });
  const c = m.comp('cnt');
  const antes = c.st.q;
  for (let i = 0; i < 5; i++) { m.pulsar('btn', true); m.avanzar(0.05); m.pulsar('btn', false); m.avanzar(0.05); }
  const pulsos = (c.st.q - antes + 16) % 16;
  ok(pulsos > 5, `Sin antirrebote, 5 pulsaciones cuentan ${pulsos} pulsos (rebote simulado)`);
}

// 8. Orden de cableado del modo «Cable por cable».
{
  const ref = S.autoArmar(8);
  const porId = new Map(ref.wires.map(w => [w.id, w]));
  const cables = ref.ordenCables.map(id => porId.get(id));
  ok(ref.ordenCables.length === ref.wires.length && new Set(ref.ordenCables).size === ref.wires.length && cables.every(Boolean),
    `Orden de cableado: ${ref.ordenCables.length} cables, cada uno una sola vez (con el paso de las piezas son ${ref.ordenCables.length + 1} pasos)`);
  ok(ref.wires.every(w => w.paso >= 1 && w.paso <= 7 && w.sig && ['fuente', 'riel', 'alim', 'senal'].includes(w.tipo)), 'Cada cable trae módulo, señal y tipo');
  ok(cables.every((w, i) => i === 0 || cables[i - 1].paso <= w.paso), 'El orden va por módulo del plan, de menor a mayor');
  const cuenta = {};
  for (const w of cables) cuenta[w.paso] = (cuenta[w.paso] || 0) + 1;
  let desde = 2;
  console.log('     Cables por módulo:', Object.entries(cuenta).map(([k, v]) => { const t = `paso ${k}: ${v} (pasos ${desde} a ${desde + v - 1})`; desde += v; return t; }).join(' · '));
  ok(cables.slice(0, 2).every(w => w.tipo === 'fuente'), 'Los dos primeros cables salen de la fuente');
  let completo = true, detalle = '';
  for (let N = 2; N <= 7; N++) {
    const d = JSON.parse(JSON.stringify(ref));
    d.wires = cables.filter(w => w.paso <= N);
    const m = new S.Motor(d, { semilla: 5 });
    const chips = d.parts.filter(q => q.rol && S.CHIPS[q.type] && S.diseno.roles.get(q.rol).paso <= N);
    const sinV = chips.filter(q => !m.comp(q.id).alimentado);
    const v = S.verificar(d, m);
    if (sinV.length || v.cortos.length) { completo = false; detalle += ` paso ${N}: ${sinV.length} sin alimentar, ${v.cortos.length} cortos;`; }
    if (N === 2) { const c555 = m.comps.find(c => c.def.reloj); if (!c555 || !c555.tiempos.ok) { completo = false; detalle += ' el 555 no oscila tras el paso 2;'; } }
  }
  ok(completo, `Al terminar cada módulo (2 a 7), sus chips y los anteriores están alimentados y no hay cortos${detalle}`);
  const piezas = ref.parts.filter(p => p.type !== 'fuente');
  const tipos = {};
  for (const p of piezas) { const n = S.CHIPS[p.type] ? S.CHIPS[p.type].nombre : p.type === 'res' ? `res ${S.ohm(p.props.valor)}` : p.type === 'cap' ? `cap ${S.faradio(p.props.valor)}` : p.type; tipos[n] = (tipos[n] || 0) + 1; }
  console.log(`     Piezas en las protoboards: ${piezas.length} · ${Object.entries(tipos).sort().map(([k, v]) => `${k}×${v}`).join(' ')}`);
}

console.log(fallos ? `\n${fallos} prueba(s) fallaron` : '\nTodas las pruebas pasan');
process.exitCode = fallos ? 1 : 0;
