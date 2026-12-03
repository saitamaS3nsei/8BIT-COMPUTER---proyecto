// Pruebas del núcleo del simulador con Node: arma la computadora automáticamente, revisa el armado,
// carga los programas en el ESP32 y compara cada pulso con el modelo de referencia (emulador.js).
// Uso: node computadora_4_bits_esp32/simulador/pruebas/prueba-nucleo.js
'use strict';
const path = require('path');
const dir = path.join(__dirname, '..', 'js', 'nucleo');
for (const f of ['base', 'datos', 'ensamblador', 'emulador', 'geometria', 'chips', 'piezas', 'diseno', 'motor', 'verificador', 'autoarmado', 'programas']) require(path.join(dir, `${f}.js`));
const S = globalThis.SIM4E;
const R = S.diseno.CPU;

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
    (v.entradasLibres.length ? ` | entradas libres: ${v.entradasLibres.length}` : '') + (v.temporales.length ? ` | cables temporales: ${[...new Set(v.temporales.map(t => t.join('-')))].join(', ')}` : ''));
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
const chips = doc.parts.filter(p => S.CHIPS[p.type] && p.type !== 'esp32');
console.log(`     ${doc.boards.length} protoboards · ${chips.length} chips y el ESP32 · consumo estimado de la fuente: ${motor.corriente().toFixed(2)} A`);

function correr(acciones) {
  for (const a of acciones) { const s = S.ejecutarAccion(doc, motor, a); motor.avanzar(s || 0.001); }
}
const pot = S.parteDeRol(doc, R.POT);
const pulsoPaso = [{ tipo: 'pulsar', rol: R.PASO, abajo: true }, { tipo: 'esperar', s: 0.02 }, { tipo: 'pulsar', rol: R.PASO, abajo: false }, { tipo: 'esperar', s: 0.02 }];
const CAMPOS = ['PC', 'FASE', 'IR', 'A', 'B', 'OUT', 'FLAGS', 'HALTED'];
const delEmu = e => ({ PC: e.PC, FASE: e.PH, IR: e.IR, A: e.A, B: e.B, OUT: e.OUT, FLAGS: e.FLAGS, HALTED: e.HALTED });
const diferencias = (cpu, esp) => CAMPOS.filter(k => cpu[k] !== esp[k]).map(k => `${k}: ${cpu[k]} en vez de ${esp[k]}`).concat(cpu.memoria.join() === esp.MEM.join() ? [] : [`memoria ${cpu.memoria.map(b4).join(' ')}`]);

function revisarFinal(nombre, prog, modo, extra = '') {
  const cpu = S.leerCPU(doc, motor), e = prog.expect;
  const malos = ['OUT', 'A', 'B', 'PC', 'FLAGS', 'HALTED'].filter(k => k in e && cpu[k] !== e[k]).map(k => `${k} esperado ${e[k]} obtenido ${cpu[k]}`);
  if (e.MEM && cpu.memoria.some((w, i) => w !== e.MEM[i])) malos.push(`memoria final ${cpu.memoria.map(b4).join(' ')}`);
  const f = S.banderas(cpu.FLAGS);
  ok(!malos.length, `${nombre} (${modo}): OUT=${b4(cpu.OUT)} A=${b4(cpu.A)} PC=${cpu.PC} Z=${f.Z} C=${f.C} N=${f.N}${extra}${malos.length ? ' | ' + malos.join('; ') : ''}`);
}

// Modo automático (reloj del 555), con todos los programas.
const t0 = Date.now();
for (const [nombre, prog] of Object.entries(S.PROGRAMAS)) {
  correr(S.accionesCargar(prog.words, nombre));
  pot.props.pos = 0.1; motor.enlazar();
  correr([{ tipo: 'slide', rol: R.AUTO, pos: 1 }]);
  motor.avanzar(2);
  revisarFinal(nombre, prog, 'reloj 555');
}
// Paso a paso, con rebotes: después de cada pulsación de PASO, los registros y la memoria deben coincidir con el modelo.
// El modelo arranca con los mismos registros que tiene el simulador después del RESET (RESET no los borra).
for (const [nombre, prog] of Object.entries(S.PROGRAMAS)) {
  correr(S.accionesCargar(prog.words, nombre));
  const ini = S.leerCPU(doc, motor);
  const traza = S.EMU.emular(prog.words, ini).traza;
  let primero = diferencias(ini, delEmu(traza[0]) && Object.assign(delEmu(traza[0]), { MEM: traza[0].MEM })).length ? 'inicio' : null;
  for (let k = 1; k <= prog.pulsos + 3 && !primero; k++) {
    correr(pulsoPaso);
    const e = traza[Math.min(k, traza.length - 1)];
    const d = diferencias(S.leerCPU(doc, motor), Object.assign(delEmu(e), { MEM: e.MEM }));
    if (d.length) primero = `pulso ${k}: ${d.join(', ')}`;
  }
  revisarFinal(nombre, prog, 'paso a paso', primero ? ` | difiere del modelo en el ${primero}` : ` · ${prog.pulsos} pulsos iguales al modelo, y 3 más sin cambios tras HLT`);
}
// RESET a mitad de un programa: vuelve a empezar desde la instrucción 0 y llega al mismo resultado.
{
  const prog = S.PROGRAMAS.CUENTA_ATRAS;
  correr(S.accionesCargar(prog.words, 'CUENTA_ATRAS'));
  for (let k = 0; k < 11; k++) correr(pulsoPaso);
  const medio = S.leerCPU(doc, motor);
  correr([{ tipo: 'pulsar', rol: R.RESET, abajo: true }, { tipo: 'esperar', s: 0.02 }]);
  const r = S.leerCPU(doc, motor);
  correr([{ tipo: 'pulsar', rol: R.RESET, abajo: false }, { tipo: 'esperar', s: 0.02 }]);
  for (let k = 0; k < prog.pulsos + 2; k++) correr(pulsoPaso);
  const f = S.leerCPU(doc, motor);
  ok(medio.PC !== 0 && r.PC === 0 && r.FASE === 0 && r.HALTED === 0 && f.OUT === prog.expect.OUT && f.HALTED === 1,
    `RESET a mitad del programa (PC en ${medio.PC}) pone PC=${r.PC} y la fase en T${r.FASE}; al repetirlo OUT=${b4(f.OUT)}`);
}
console.log(`     Tiempo de las ejecuciones: ${((Date.now() - t0) / 1000).toFixed(1)} s`);

// 3. Las pruebas que la guía pide al terminar los pasos intermedios funcionan con el armado de ese paso.
{
  const accion = (d, m, lista) => { for (const a of lista) { const s = S.ejecutarAccion(d, m, a); m.avanzar(s || 0.001); } };
  const pinesDe = (d, sig) => d.parts.filter(p => p.rol && S.diseno.roles.has(p.rol)).flatMap(p => Object.entries(S.diseno.roles.get(p.rol).nets).filter(([, s]) => s === sig).map(([pin]) => ({ p, pin })));
  const valor = (d, m, sig) => { const x = pinesDe(d, sig)[0]; return S.leer(m.valorRed(m.redDePin(x.p.id, x.pin))); };
  const nibble = (d, m, pre, n = 4) => Array.from({ length: n }, (_, k) => k).reduce((a, k) => a | (valor(d, m, `${pre}${k}`) << k), 0);
  const paso = [{ tipo: 'pulsar', rol: R.PASO, abajo: true }, { tipo: 'esperar', s: 0.02 }, { tipo: 'pulsar', rol: R.PASO, abajo: false }, { tipo: 'esperar', s: 0.02 }];
  const P1 = S.PROGRAMAS.P1_SUMA;

  // Paso 2: con AUTO en 1 la fase cambia sola; con AUTO en 0, una vez por pulsación de PASO.
  {
    const d = S.autoArmar(2), m = new S.Motor(d, { semilla: 11 });
    // Al encender, el flip-flop de HLT arranca al azar: RESET lo apaga (la guía lo pide).
    accion(d, m, [{ tipo: 'pulsar', rol: R.RESET, abajo: true }, { tipo: 'esperar', s: 0.02 }, { tipo: 'pulsar', rol: R.RESET, abajo: false }, { tipo: 'esperar', s: 0.02 }]);
    S.parteDeRol(d, R.AUTO).props.pos = 1; m.enlazar();
    let cambios = 0, ant = valor(d, m, 'T1');
    for (let i = 0; i < 100; i++) { m.avanzar(0.01); const v = valor(d, m, 'T1'); if (v !== ant) cambios++; ant = v; }
    S.parteDeRol(d, R.AUTO).props.pos = 0; m.enlazar(); m.avanzar(0.05);
    const fases = [];
    for (let k = 0; k < 4; k++) { accion(d, m, paso); fases.push(valor(d, m, 'T1')); }
    ok(cambios > 4 && fases.join() === [1, 0, 1, 0].map(x => x ^ (fases[0] ^ 1)).join() && fases[0] !== fases[1] && valor(d, m, 'HALT') === 0,
      `Prueba del paso 2: con AUTO en 1 la fase cambia ${cambios} veces en 1 s; con PASO alterna ${fases.join(', ')}; HLT apagado`);
  }
  // Paso 3: el PC avanza una vez cada dos pulsaciones de PASO; RESET lo vuelve a 0.
  {
    const d = S.autoArmar(3), m = new S.Motor(d, { semilla: 12 });
    accion(d, m, [{ tipo: 'pulsar', rol: R.RESET, abajo: true }, { tipo: 'esperar', s: 0.02 }, { tipo: 'pulsar', rol: R.RESET, abajo: false }, { tipo: 'esperar', s: 0.02 }]);
    const pcs = [];
    for (let k = 0; k < 8; k++) { accion(d, m, paso); pcs.push(nibble(d, m, 'PC', 3)); }
    ok(pcs.join() === '0,1,1,2,2,3,3,4', `Prueba del paso 3: con 8 pulsaciones de PASO el PC marca ${pcs.join(', ')}`);
  }
  // Paso 4: con el cable temporal, los LEDs del bus muestran el dato al que apunta cada instrucción.
  {
    const d = S.autoArmar(4), m = new S.Motor(d, { semilla: 13 });
    accion(d, m, S.accionesCargar(P1.words));
    const bus = [nibble(d, m, 'BUS')];
    accion(d, m, paso); accion(d, m, paso);
    bus.push(nibble(d, m, 'BUS'));
    const temp = d.wires.filter(w => w.temporal).map(w => w.sig).sort();
    ok(bus.join() === '5,3' && temp.join() === 'nLDA' && !m.diagnostico().some(x => x.nivel === 'error'),
      `Prueba del paso 4: con el PC en 0 el bus muestra ${b4(bus[0])} (LDA 14) y con el PC en 1, ${b4(bus[1])} (LDB 15); cables temporales: ${temp.join(', ')}`);
  }
  // Paso 5: el IR muestra el código de cada instrucción en su fase T1.
  {
    const d = S.autoArmar(5), m = new S.Motor(d, { semilla: 14 });
    accion(d, m, S.accionesCargar(P1.words));
    const irs = [];
    for (let k = 0; k < 5; k++) { accion(d, m, paso); irs.push(b4(nibble(d, m, 'IR'))); accion(d, m, paso); }
    ok(irs.join() === '0000,0001,1010,0101,0110', `Prueba del paso 5: en cada T1 el IR muestra ${irs.join(', ')}`);
  }
  // Paso 6: LDA y LDB cargan A y B, y HLT detiene el reloj.
  {
    const d = S.autoArmar(6), m = new S.Motor(d, { semilla: 15 });
    accion(d, m, S.accionesCargar(P1.words));
    for (let k = 0; k < 4; k++) accion(d, m, paso);
    const ab = [nibble(d, m, 'A'), nibble(d, m, 'B')];
    for (let k = 0; k < 8; k++) accion(d, m, paso);
    const cpu = S.leerCPU(d, m);
    ok(ab[0] === 5 && ab[1] === 3 && cpu.HALTED === 1 && valor(d, m, 'HALT') === 1, `Prueba del paso 6: A = ${b4(ab[0])} y B = ${b4(ab[1])} tras LDA y LDB; HLT detiene el reloj (PC en ${cpu.PC})`);
  }
  // Paso 7: el Programa 1 da 1000 y HLT llega en el pulso 9.
  {
    const d = S.autoArmar(7), m = new S.Motor(d, { semilla: 16 });
    accion(d, m, S.accionesCargar(P1.words));
    let k = 0;
    while (k < 30 && !S.leerCPU(d, m).HALTED) { accion(d, m, paso); k++; }
    const cpu = S.leerCPU(d, m), f = S.banderas(cpu.FLAGS);
    ok(cpu.OUT === 8 && k === 9 && f.N === 1 && f.Z === 0 && f.C === 0, `Prueba del paso 7: OUT = ${b4(cpu.OUT)}, HLT en el pulso ${k}, N=${f.N} Z=${f.Z} C=${f.C}`);
  }
}

// 4. El verificador detecta errores de armado y el motor los peligros del lado de 3.3 V.
{
  const d = S.autoArmar(8);
  const m = new S.Motor(d);
  const v0 = S.verificar(d, m);
  const p161 = S.parteDeRol(d, R.PC);
  const clave = S.huella(p161).find(h => h.pin === 2).clave;
  const tira = S.geo.tira(S.geo.leerClave(clave).fila, S.geo.leerClave(clave).col);
  const enTira = w => [w.a, w.b].some(k => { const x = S.geo.leerClave(k); return x && x.agujero && x.tablero === p161.at.board && S.geo.tira(x.fila, x.col) === tira; });
  d.wires = d.wires.filter(w => !enTira(w));
  m.construir();
  const v1 = S.verificar(d, m);
  ok(v0.faltan.length === 0 && v1.faltan.some(f => f.sig === 'SYSCLK'), `Detecta un cable que falta (CLK del PC): ${v1.faltan.length} conexión(es) por hacer`);

  // Sin la resistencia en serie de PC0, la guía la pide y la entrada del ESP32 queda al aire.
  const d2 = S.autoArmar(8);
  const m2a = new S.Motor(d2);
  const revPC0 = S.verificar(d2, m2a).pasos[3].revisiones.find(x => x.def.serie && x.def.a === 'PC0');
  d2.parts = d2.parts.filter(p => p.id !== revPC0.ids[0]);
  const m2 = new S.Motor(d2);
  const rev2 = S.verificar(d2, m2).pasos[3].revisiones.find(x => x.def.serie && x.def.a === 'PC0');
  const espD2 = S.parteDeRol(d2, R.ESP32);
  const flota = m2.valorRed(m2.redDePin(espD2.id, S.ESP32_PIN.ePC0)) === S.V.Z;
  ok(revPC0.st === 'ok' && rev2.st === 'falta' && flota, `Sin la resistencia de PC0, la guía dice «${rev2.msg}» y el pin VP del ESP32 queda al aire`);

  // Una entrada del ESP32 unida directo a una salida 74LS (sin su resistencia en serie).
  const d3 = S.autoArmar(8);
  const esp = S.parteDeRol(d3, R.ESP32);
  const wPC0 = d3.wires.find(w => w.sig === 'ePC0' && (w.a.startsWith(esp.id + ':') || w.b.startsWith(esp.id + ':')));
  const pcLed = d3.wires.find(w => w.sig === 'PC0');
  const lado = [pcLed.a, pcLed.b].find(k => S.geo.leerClave(k)?.agujero);
  const k3 = S.geo.leerClave(lado), o3 = S.ocupacion(d3);
  const libre = (k3.fila < 'f' ? ['a', 'b', 'c', 'd', 'e'] : ['j', 'i', 'h', 'g', 'f']).map(f => S.geo.clave(k3.tablero, f, k3.col)).find(c => !o3.has(c));
  const pinEsp = wPC0.a.startsWith(esp.id + ':') ? wPC0.a : wPC0.b;
  d3.wires = d3.wires.filter(w => w !== wPC0);
  d3.wires.push({ id: 'directo', a: pinEsp, b: libre, color: '#16a085' });
  const m3 = new S.Motor(d3);
  ok(m3.diagnostico().some(x => x.nivel === 'error' && /ESP32.*5 V directo/.test(x.texto)), 'Avisa si una entrada del ESP32 recibe 5 V directo de un 74LS');
}
// 5. Los chips: 74LS157 (el bus), 74LS377 (los registros) y el ESP32 (entrega código, operando y dato; STA guarda A).
{
  const d157 = S.CHIPS['74157'];
  const pines = { 1: 0, 15: 0, 2: 1, 3: 0, 5: 0, 6: 1, 11: 1, 10: 1, 14: 1, 13: 0 }, sal = {};
  const y157 = () => { d157.eval({}, p => pines[p], (p, v) => { sal[p] = v; }); return [12, 9, 7, 4].map(p => sal[p]).join(''); };
  const conA = y157();
  pines[1] = 1;
  const conB = y157();
  ok(conA === '1101' && conB === '0110', `74LS157: con /MEM_RD (S) en 0 pasa el dato del ESP32 (${conA}); en 1, el resultado de la ALU (${conB})`);

  const d377 = S.CHIPS['74377'];
  const c377 = { st: d377.init(() => 0) };
  const e377 = { 1: 1, 11: 0, 3: 1, 4: 0, 7: 1, 8: 1, 13: 0, 14: 0, 17: 0, 18: 0 }, q = {};
  const reloj = () => { e377[11] = 0; d377.eval(c377, p => e377[p], () => {}); e377[11] = 1; d377.eval(c377, p => e377[p], (p, v) => { q[p] = v; }); };
  const nib = () => [9, 6, 5, 2].map(p => q[p]).join('');
  reloj();
  const sinE = nib();
  e377[1] = 0; reloj();
  const conE = nib();
  e377[1] = 1; e377[3] = 0; reloj();
  ok(sinE === '0000' && conE === '1101' && nib() === '1101', `74LS377: con /E en 1 no carga (${sinE}); con /E en 0 guarda 1101 en el flanco del reloj y lo mantiene`);

  const e = S.CHIPS.esp32, P = S.ESP32_PIN;
  const mem = S.PROGRAMAS.STA_LDA.words.slice();
  const c = { part: { props: { memoria: mem } }, st: e.init() };
  const ent = {}, out = {};
  const ev = () => e.eval(c, p => ent[p] ?? 1, (p, v) => { out[p] = v; });
  const lee = pre => [0, 1, 2, 3].reduce((a, k) => a | (out[P[`${pre}${k}`]] << k), 0);
  const pon = (pc, a, sta) => { [0, 1, 2].forEach(k => { ent[P[`ePC${k}`]] = (pc >> k) & 1; }); [0, 1, 2, 3].forEach(k => { ent[P[`eA${k}`]] = (a >> k) & 1; }); ent[P.eSTA] = sta; ev(); };
  pon(0, 0, 1); const i0 = [lee('OP'), lee('OPR'), lee('DAT')];
  pon(1, 9, 1); const sinSta = c.st.mem[15];
  pon(1, 9, 0); const conSta = c.st.mem[15], dat = lee('DAT');
  pon(2, 9, 0); const noEsSta = c.st.mem.join() === mem.map((w, i) => i === 15 ? 9 : w).join();
  ok(i0.join() === '0,14,3' && sinSta === 0 && conSta === 9 && dat === 9 && noEsSta,
    `ESP32: con PC 0 entrega código ${i0[0]}, operando ${i0[1]} y dato ${i0[2]}; STA guarda A solo con /STA en 0 (${sinSta} → ${conSta}) y si la instrucción es STA`);
}
// 6. El ensamblador: los programas de la lista salen del texto, y los errores se explican.
{
  const todos = Object.values(S.PROGRAMAS).every(p => { const a = S.ASM.ensamblar(p.fuente); return a.ok && a.palabras.join() === p.words.join(); });
  const errores = ['JMP 5', 'LDA 16', 'ADD 3', 'FOO', 'LDA 14; 1=3', 'NOP;NOP;NOP;NOP;NOP;NOP;NOP;NOP;NOP'].map(t => S.ASM.ensamblar(t));
  ok(todos && errores.every(r => !r.ok), `Ensamblador: los ${Object.keys(S.PROGRAMAS).length} programas coinciden con su texto; rechaza ${errores.length} programas mal escritos (p. ej. «${errores[0].error}»)`);
  const ok2 = S.ASM.ensamblar('LDA 15; STA 7; LDB 7; ADD; OUT; HLT; 15=9; 7=1');
  ok(!ok2.ok || ok2.palabras[7] === 1, 'Un dato puede ir en el operando libre de ADD');
  const txt = S.textoMemoria(S.PROGRAMAS.P3_JZ_SALTA.words);
  ok(txt[0] === 'LDA 14' && txt[8] === 'JZ 12' && txt[12] === 'HLT' && txt[14] === 'dato', `Texto de la memoria: ${txt.filter((_, i) => i % 2 === 0).join(' · ')}`);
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
  const esp = S.parteDeRol(ref, R.ESP32);
  const delEsp = ref.wires.filter(w => w.a.startsWith(esp.id + ':') || w.b.startsWith(esp.id + ':'));
  const usados = S.ESP32_PINES.filter(p => p.senal).length;
  ok(delEsp.length === usados && new Set(delEsp.map(w => (w.a.startsWith(esp.id + ':') ? w.a : w.b))).size === usados, `Del ESP32 salen ${delEsp.length} cables, uno por pin usado`);
  let completo = true, detalle = '';
  for (let N = 2; N <= 7; N++) {
    const d = JSON.parse(JSON.stringify(ref));
    d.wires = cables.filter(w => w.paso <= N);
    const m = new S.Motor(d, { semilla: 5 });
    const chs = d.parts.filter(q => q.rol && S.CHIPS[q.type] && S.diseno.roles.get(q.rol).paso <= N);
    const sinV = chs.filter(q => !m.comp(q.id).alimentado);
    const v = S.verificar(d, m);
    if (sinV.length || v.cortos.length) { completo = false; detalle += ` paso ${N}: ${sinV.length} sin alimentar, ${v.cortos.length} cortos;`; }
  }
  ok(completo, `Al terminar cada módulo (2 a 7), sus chips y los anteriores están alimentados y no hay cortos${detalle}`);
  const piezas = ref.parts.filter(p => p.type !== 'fuente' && p.type !== 'esp32');
  const tipos = {};
  for (const p of piezas) { const n = S.CHIPS[p.type] ? S.CHIPS[p.type].nombre : p.type === 'res' ? `res ${S.ohm(p.props.valor)}` : p.type === 'cap' ? `cap ${S.faradio(p.props.valor)}` : p.type; tipos[n] = (tipos[n] || 0) + 1; }
  console.log(`     Piezas en las protoboards: ${piezas.length} · ${Object.entries(tipos).sort().map(([k, v]) => `${k}×${v}`).join(' ')}`);
}

console.log(fallos ? `\n${fallos} prueba(s) fallaron` : '\nTodas las pruebas pasan');
process.exitCode = fallos ? 1 : 0;
