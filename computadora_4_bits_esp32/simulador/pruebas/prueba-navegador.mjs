// Prueba de la interfaz en un navegador real sin ventana (Brave o Chrome) usando el protocolo de depuración.
// Abre index.html, arma el paso 1 y coloca el ESP32 con el ratón, carga la computadora completa, carga programas
// en el ESP32 (de la lista y escritos en el ensamblador), los ejecuta, recorre el modo «Cable por cable» y guarda capturas.
// Uso: node computadora_4_bits_esp32/simulador/pruebas/prueba-navegador.mjs [ruta-del-navegador]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const salida = path.join(raiz, 'pruebas', 'capturas');
fs.mkdirSync(salida, { recursive: true });
const nav = process.argv[2] || ['/usr/bin/brave-browser', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const puerto = 9333 + Math.floor(Math.random() * 500);
const perfil = fs.mkdtempSync('/tmp/sim4e-nav-');
const proc = spawn(nav, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--remote-debugging-port=${puerto}`, `--user-data-dir=${perfil}`, '--window-size=1680,1000', 'about:blank'], { stdio: 'ignore', detached: true });
// Al terminar se cierra todo el grupo de procesos (el navegador deja procesos hijos).
const cerrarNavegador = () => { try { process.kill(-proc.pid, 'SIGKILL'); } catch (e) { /* ya cerrado */ } };
process.on('exit', cerrarNavegador);
const dormir = ms => new Promise(r => setTimeout(r, ms));

let fallos = 0;
const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fallos++; };

async function conectar() {
  for (let i = 0; i < 60; i++) {
    try {
      const lista = await (await fetch(`http://127.0.0.1:${puerto}/json/list`)).json();
      const pag = lista.find(t => t.type === 'page');
      if (pag) return pag.webSocketDebuggerUrl;
    } catch (e) { /* aún no arranca */ }
    await dormir(250);
  }
  throw new Error('El navegador no respondió');
}
const ws = new WebSocket(await conectar());
await new Promise(r => ws.addEventListener('open', r));
let id = 0;
const pend = new Map();
const errores = [];
ws.addEventListener('message', ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errores.push(m.params.args.map(a => a.value ?? a.description).join(' '));
});
const cdp = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluar = async expr => {
  const r = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
  return r.result.result.value;
};
const captura = async nombre => {
  const r = await cdp('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(salida, nombre), Buffer.from(r.result.data, 'base64'));
  console.log(`     captura: pruebas/capturas/${nombre}`);
};
const mover = async (x, y) => { await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await dormir(60); };
const clic = async (x, y) => {
  await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await dormir(60);
};
// Coordenadas de pantalla de un punto del mundo.
const enPantalla = async (wx, wy) => evaluar(`(() => { const r = app.cv.getBoundingClientRect(); return { x: r.left + (${wx} - app.cam.x) * app.cam.z, y: r.top + (${wy} - app.cam.y) * app.cam.z }; })()`);
const clicMundo = async (wx, wy) => { const p = await enPantalla(wx, wy); await clic(p.x, p.y); };
const agujero = async (tablero, fila, col) => {
  const p = await evaluar(`(() => { const b = SIM4E.tablero(app.doc, '${tablero}'); return { x: b.x + SIM4E.geo.colX(${col}), y: b.y + SIM4E.geo.FILA_Y['${fila}'] }; })()`);
  return enPantalla(p.x, p.y);
};
const clicAgujero = async (t, f, c) => { const p = await agujero(t, f, c); await clic(p.x, p.y); };
const clicBoton = async sel => {
  const r = await evaluar(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  if (!r) throw new Error(`No hay botón ${sel}`);
  await clic(r.x, r.y); await dormir(200);
};
const esperarAcciones = async () => { for (let i = 0; i < 40 && await evaluar('!!app.acciones'); i++) await dormir(200); };
const esperarHLT = async () => { for (let i = 0; i < 60 && !(await evaluar('SIM4E.leerCPU(app.doc, app.motor).HALTED === 1')); i++) await dormir(200); };
const b4 = v => v === null || v === undefined ? '—' : v.toString(2).padStart(4, '0');

try {
  await cdp('Page.enable'); await cdp('Runtime.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1680, height: 1000, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url: 'file://' + path.join(raiz, 'index.html') });
  await dormir(1500);
  ok(await evaluar('typeof app === "object" && app.doc.boards.length === 1 && app.doc.parts.length === 1'), 'La página carga con una protoboard y la fuente');
  const marca = await evaluar(`document.querySelector('#barra .marca').textContent`);
  ok(/4 bits/.test(marca) && /ESP32/.test(marca), `La barra dice «${marca.trim()}»`);
  await evaluar('window.confirm = () => true');
  const paleta = await evaluar(`[...document.querySelectorAll('#paleta .item')].map(b => b.dataset.tipo)`);
  ok(paleta.includes('esp32') && paleta.includes('74377') && paleta.includes('74157') && !paleta.includes('74173') && !paleta.includes('74244') && !paleta.includes('74lvc245') && !paleta.includes('dip8'),
    `La paleta tiene el ESP32, el 74LS377 y el 74LS157, y ya no el 74LS173, el 74LS244 ni el 74LVC245 (${paleta.length} piezas)`);

  // Paso 1 con el ratón: encender la fuente y tirar los cables de alimentación.
  await evaluar(`app.encuadrar(-260, -470, 700, 230, 3)`);
  await dormir(150);
  const f = await evaluar(`app.doc.parts.find(x => x.type === 'fuente').pos`);
  await clicMundo(f.x + 16, f.y + 96);
  ok(await evaluar(`app.doc.parts.find(x => x.type === 'fuente').props.on === true`), 'Clic en el botón de la fuente la enciende');
  await evaluar(`app.cambiarHerramienta('cable'); app.colorCable = '#d9312b'`);
  await clicMundo(f.x + 130, f.y + 96); await clicAgujero('b1', 'T+', 3);
  await evaluar(`app.colorCable = '#1e1e1e'`);
  await clicMundo(f.x + 160, f.y + 96); await clicAgujero('b1', 'T-', 3);
  await clicAgujero('b1', 'T+', 4); await clicAgujero('b1', 'B+', 4);
  await clicAgujero('b1', 'T-', 5); await clicAgujero('b1', 'B-', 5);
  ok(await evaluar('app.doc.wires.length') === 4 && await evaluar('app.verif.pasos[0].completo'), 'Cuatro cables con la herramienta Cable completan el paso 1');
  await evaluar(`app.cambiarHerramienta('seleccionar')`);
  await captura('1-paso1.png');

  // Paso 4: «Colocar» el ESP32 desde la guía, arriba de la protoboard.
  await evaluar(`app.pasoGuia = 4; app.paneles.mostrar('guia')`);
  await dormir(150);
  await clicBoton('[data-colocar="4:ESP32 (memoria)"]');
  ok(await evaluar(`!!(app.colocar && app.colocar.tipo === 'esp32' && app.fantasma && app.fantasma.parte)`), 'El botón «Colocar» del ESP32 muestra su sombra');
  const destino = await enPantalla(300, -250);
  await mover(destino.x - 30, destino.y); await mover(destino.x, destino.y);
  await clic(destino.x, destino.y);
  const esp = await evaluar(`(() => { const p = app.doc.parts.find(x => x.type === 'esp32'); return p ? { id: p.id, rol: p.rol, pos: p.pos, sel: app.sel && app.sel.id } : null; })()`);
  ok(esp && esp.rol === '4:ESP32 (memoria)' && Math.abs(esp.pos.x - 234) <= 1 && Math.abs(esp.pos.y + 436) <= 1 && esp.sel === esp.id,
    `El ESP32 queda fuera de la protoboard, con su función y seleccionado (${esp && JSON.stringify(esp.pos)})`);
  await dormir(400);
  let panel = await evaluar(`document.getElementById('pest-props').innerText`);
  ok(/Sin GND común/.test(panel), 'Sin cablear su GND, el panel del ESP32 avisa «Sin GND común»');
  // Un segundo ESP32 no se puede colocar: lleva al que ya está.
  await clicBoton('#paleta .item[data-tipo="esp32"]');
  const aviso2 = await evaluar(`({ aviso: document.getElementById('aviso').textContent, colocar: app.colocar, n: app.doc.parts.filter(p => p.type === 'esp32').length })`);
  ok(aviso2.colocar === null && aviso2.n === 1 && /Ya hay un ESP32/.test(aviso2.aviso), `Con un ESP32 ya puesto, la paleta no deja poner otro («${aviso2.aviso}»)`);
  // GND del ESP32 (pin 14) al riel − de arriba con la herramienta Cable.
  await evaluar(`app.encuadrar(-260, -470, 700, 230, 3)`);
  await dormir(100);
  await evaluar(`app.cambiarHerramienta('cable'); app.colorCable = '#1e1e1e'`);
  await clicMundo(esp.pos.x + 10, esp.pos.y + 52 + 13 * 20);
  await clicAgujero('b1', 'T-', 22);
  const gnd = await evaluar(`(() => { const w = app.doc.wires[app.doc.wires.length - 1]; return { a: w.a, b: w.b, alim: app.motor.comp('${esp.id}').alimentado }; })()`);
  ok(gnd.a === `${esp.id}:14` && gnd.b === 'b1/T-22' && gnd.alim, `Un cable del pin 14 (GND) del ESP32 al riel − lo pone a funcionar (${gnd.a} → ${gnd.b})`);
  await evaluar(`app.cambiarHerramienta('seleccionar')`);
  // Puntero sobre el pin VP: el cartel dice qué pin es y a qué señal va.
  await mover(...Object.values(await enPantalla(esp.pos.x + 10, esp.pos.y + 72)));
  await dormir(150);
  const tip = await evaluar(`document.getElementById('tip').innerText`);
  ok(/ESP32/.test(tip) && /VP/.test(tip) && /GPIO36/.test(tip) && /PC0, por su resistencia de 10 kΩ/.test(tip), `El cartel del pin 2 dice «${tip.replace(/\s+/g, ' ').trim().slice(0, 110)}»`);
  // Un clic en la placa (donde la fuente tiene su botón de encendido) solo selecciona el ESP32.
  await evaluar('app.sel = null; app.paneles.actualizar()');
  await clicMundo(esp.pos.x + 22, esp.pos.y + 100);
  const sel = await evaluar(`({ sel: app.sel && app.sel.id, on: app.doc.parts.find(x => x.id === '${esp.id}').props.on, aviso: document.getElementById('aviso').textContent })`);
  ok(sel.sel === esp.id && sel.on === undefined && !/Fuente/.test(sel.aviso), 'Un clic en la placa del ESP32 la selecciona y no enciende ni apaga nada');
  await dormir(400);
  panel = await evaluar(`document.getElementById('pest-props').innerText`);
  const celdas = await evaluar(`document.querySelectorAll('#pest-props [data-memtabla] [data-mem]').length`);
  ok(/Funcionando por USB/.test(panel) && celdas === 16 && await evaluar(`!!document.querySelector('#pest-props textarea[data-esp-asm]') && !!document.querySelector('#pest-props select[data-esp-prog]')`),
    'Con GND, el panel del ESP32 dice «Funcionando por USB» y trae la lista de programas, el ensamblador y las 16 posiciones de memoria');
  await evaluar(`app.programar('P1_SUMA')`);
  const falta = await evaluar(`document.getElementById('aviso').textContent`);
  ok(/falta/.test(falta) && /RESET/.test(falta) && /AUTO/.test(falta), `Sin RESET ni AUTO no deja cargar programas («${falta}»)`);
  await captura('2-esp32-colocado.png');

  // Computadora completa.
  await evaluar(`app.cargarSolucion(8)`);
  await dormir(500);
  const n = await evaluar(`({ tableros: app.doc.boards.length, piezas: app.doc.parts.length, cables: app.doc.wires.length, completo: app.verif.pasos.every(p => p.completo), errores: app.motor.diagnostico().filter(d => d.nivel === 'error').length })`);
  ok(n.completo && n.tableros === 4 && n.errores === 0, `Solución completa: ${n.tableros} protoboards, ${n.piezas} piezas, ${n.cables} cables, todos los pasos completos y sin errores eléctricos`);
  const ESP = await evaluar(`app.doc.parts.find(p => p.type === 'esp32').id`);
  // Paso 4: el botón de la prueba carga el Programa 1 en el ESP32.
  await evaluar(`app.pasoGuia = 4; app.paneles.mostrar('guia')`);
  await dormir(150);
  const texto4 = await evaluar(`(document.querySelector('#pest-guia [data-prog="P1_SUMA"]') || {}).textContent || ''`);
  ok(/Cargar «Programa 1: 5 \+ 3» en el ESP32/.test(texto4), `La prueba del paso 4 tiene el botón «${texto4}»`);
  await clicBoton('#pest-guia [data-prog="P1_SUMA"]');
  await esperarAcciones();
  const P = await evaluar('SIM4E.PROGRAMAS');
  let mem = await evaluar(`SIM4E.leerCPU(app.doc, app.motor).memoria`);
  ok(mem.join() === P.P1_SUMA.words.join(), `El botón carga el Programa 1 en el ESP32: ${mem.map(b4).join(' ')}`);
  // Paso 8: lista de programas, cargar, ejecutar y estado de la CPU.
  await evaluar(`app.pasoGuia = 8; app.paneles.mostrar('guia'); const pot = SIM4E.parteDeRol(app.doc, SIM4E.diseno.CPU.POT); pot.props.pos = 0.1; app.motor.enlazar();`);
  await dormir(200);
  const lista = await evaluar(`[...document.querySelectorAll('#pest-guia .programas li')].map(li => li.querySelector('b').textContent)`);
  ok(lista.length === Object.keys(P).length && lista[0] === '1. Programa 1: 5 + 3', `El paso 8 lista los ${lista.length} programas de prueba, numerados como «cargar N» del ESP32`);
  await clicBoton('#pest-guia .programas [data-prog="P1_SUMA"]');
  await esperarAcciones();
  await clicBoton('#pest-guia [data-ejecutar]');
  await esperarHLT();
  await dormir(400);
  let cpu = await evaluar(`SIM4E.leerCPU(app.doc, app.motor)`);
  const vivo = await evaluar(`({ espera: document.querySelector('[data-espera="P1_SUMA"]').textContent, flags: document.querySelector('[data-cpu="FLAGS"]').textContent, ir: document.querySelector('[data-cpu="IR"]').textContent,
    fase: document.querySelector('[data-cpu="FASE"]').textContent, m0: document.querySelector('#pest-guia [data-mem="0"]').textContent,
    aqui: [...document.querySelectorAll('#pest-guia [data-memtabla] tr.aqui')].map(tr => +tr.dataset.fila) })`);
  ok(cpu.OUT === 8 && cpu.HALTED === 1, `Programa 1 con «Ejecutar»: OUT = ${b4(cpu.OUT)}, detenida en HLT`);
  ok(vivo.espera === '✓ OUT 1000' && vivo.flags === 'Z 0 · C 0 · N 1' && vivo.ir === '0110 · HLT' && /^T1/.test(vivo.fase) && vivo.m0 === '0000 LDA 14' && vivo.aqui.join() === '8,9',
    `El panel muestra «${vivo.espera}», banderas «${vivo.flags}», IR «${vivo.ir}», memoria 0 «${vivo.m0}» y resalta las posiciones ${vivo.aqui.join(' y ')} (PC = 4)`);
  await captura('3-programa1-terminado.png');
  // «Ejecutar» con la CPU detenida pulsa RESET y vuelve a correr el programa. La corrida dura unos 0.3 s, así que
  // se vigila dentro de la página si HLT llega a apagarse.
  await evaluar(`window.corrio = false; window.vigia = setInterval(() => { if (SIM4E.leerCPU(app.doc, app.motor).HALTED === 0) window.corrio = true; }, 2)`);
  await clicBoton('#pest-guia [data-ejecutar]');
  const avisoEj = await evaluar(`document.getElementById('aviso').textContent`);
  await dormir(300);
  await esperarHLT();
  const corrio = await evaluar('clearInterval(window.vigia), window.corrio');
  cpu = await evaluar(`SIM4E.leerCPU(app.doc, app.motor)`);
  ok(/Estaba detenida en HLT/.test(avisoEj) && corrio && cpu.OUT === 8 && cpu.HALTED === 1,
    `Con la CPU detenida, «Ejecutar» pulsa RESET y el programa corre otra vez hasta HLT (aviso «${avisoEj}», corrió: ${corrio}, OUT = ${b4(cpu.OUT)})`);

  // Panel del ESP32: un programa escrito a mano, un error y la lista de programas.
  await evaluar(`app.irAPieza('${ESP}')`);
  await dormir(300);
  const escribir = async texto => {
    await evaluar(`(() => { const t = document.querySelector('#pest-props textarea[data-esp-asm]'); t.focus(); t.select(); })()`);
    await cdp('Input.insertText', { text: texto });
    await dormir(80);
  };
  const resta = 'LDA 14; LDB 15; SUB; OUT; HLT; 14=9; 15=2';
  await escribir(resta);
  await clicBoton('#pest-props [data-esp-ensamblar]');
  await esperarAcciones();
  mem = await evaluar(`SIM4E.leerCPU(app.doc, app.motor).memoria`);
  const pEsp = await evaluar(`app.doc.parts.find(p => p.id === '${ESP}').props`);
  ok(mem.join() === [0, 14, 1, 15, 11, 0, 5, 0, 6, 0, 0, 0, 0, 0, 9, 2].join() && pEsp.programa === 'asm' && pEsp.fuente === resta,
    `«Ensamblar y cargar» pone «${resta}» en el ESP32: ${mem.map(b4).join(' ')}`);
  await evaluar('app.ejecutar()');
  await esperarHLT();
  cpu = await evaluar(`SIM4E.leerCPU(app.doc, app.motor)`);
  ok(cpu.OUT === 7 && cpu.HALTED === 1, `El programa escrito a mano corre: 9 − 2 da OUT = ${b4(cpu.OUT)}`);
  const textoQueda = await evaluar(`document.querySelector('#pest-props textarea[data-esp-asm]').value`);
  ok(textoQueda === resta, 'El texto del ensamblador sigue en el cuadro después de cargar y ejecutar');
  await escribir('LDA 14; JMP 5');
  await clicBoton('#pest-props [data-esp-ensamblar]');
  const error = await evaluar(`document.querySelector('#pest-props [data-esp-error]').textContent`);
  const mem2 = await evaluar(`SIM4E.leerCPU(app.doc, app.motor).memoria`);
  ok(/par/.test(error) && mem2.join() === mem.join() && !(await evaluar('!!app.acciones')), `Un programa mal escrito muestra el error y no toca la memoria («${error}»)`);
  await evaluar(`(() => { const s = document.querySelector('#pest-props select[data-esp-prog]'); s.value = 'P2_XOR'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await esperarAcciones();
  await dormir(200);
  mem = await evaluar(`SIM4E.leerCPU(app.doc, app.motor).memoria`);
  const ta = await evaluar(`document.querySelector('#pest-props textarea[data-esp-asm]').value`);
  ok(mem.join() === P.P2_XOR.words.join() && ta === P.P2_XOR.fuente, `Elegir «${P.P2_XOR.title}» en la lista del ESP32 lo carga y pone su texto en el cuadro`);
  await evaluar('app.ejecutar()');
  await esperarHLT();
  cpu = await evaluar(`SIM4E.leerCPU(app.doc, app.motor)`);
  ok(cpu.OUT === P.P2_XOR.expect.OUT, `${P.P2_XOR.title}: OUT = ${b4(cpu.OUT)}`);
  await evaluar(`(() => { const p = app.doc.parts.find(x => x.id === '${ESP}'); app.centrarEn(p.pos.x + 66, p.pos.y + 190, 2.2); })()`);
  await dormir(400);
  await captura('4-esp32-de-cerca.png');
  const est = await evaluar(`document.querySelector('#pest-props [data-vivo]').innerText`);
  ok(/Funcionando por USB/.test(est) && /HLT/.test(est), `El estado del ESP32 dice qué entrega: «${est.replace(/\s+/g, ' ').slice(0, 110)}…»`);

  // Filtros de cables con el ESP32.
  await evaluar(`app.filtrarCables('entre')`);
  const avEntre = await evaluar(`document.getElementById('aviso').textContent`);
  ok(/21 al ESP32/.test(avEntre) && /2 a la fuente/.test(avEntre), `«Entre protoboards» cuenta los cables del ESP32: «${avEntre}»`);
  const tabRes = await evaluar(`app.doc.secciones.find(s => s.texto === 'Resistencias al ESP32').board`);
  await evaluar(`app.filtrarCables('salen', '${tabRes}')`);
  const avSalen = await evaluar(`document.getElementById('aviso').textContent`);
  ok(/el ESP32 \(\d+\)/.test(avSalen), `«→ otras protoboards» de la protoboard de las resistencias del ESP32 nombra al ESP32: «${avSalen.slice(0, 120)}…»`);
  await evaluar(`app.filtrarCables('todos')`);

  // Modo «Cable por cable».
  const propio = await evaluar(`JSON.stringify(app.doc)`);
  await evaluar(`app.paneles.mostrar('guia')`);
  await clicBoton('[data-modo="cables"]');
  const m1 = await evaluar(`({ modo: !!app.modoCables, paso: app.modoCables.paso, total: app.modoCables.cables.length, texto: document.getElementById('pest-guia').innerText })`);
  ok(m1.modo && m1.paso === 1 && /La fuente y el ESP32 quedan aparte/.test(m1.texto) && /Fuera de las protoboards/.test(m1.texto) && /74LS377/.test(m1.texto),
    `«Cable por cable» abre en el paso 1 (${m1.total} cables) y dice que la fuente y el ESP32 quedan aparte`);
  const iEsp = await evaluar(`app.modoCables.cables.findIndex(w => w.a.startsWith('${ESP}:') || w.b.startsWith('${ESP}:'))`);
  await evaluar(`app.irAPaso(${iEsp + 2})`);
  await dormir(300);
  const m2 = await evaluar(`document.getElementById('pest-guia').innerText`);
  ok(/ESP32 · pin/.test(m2) && /desde la antena/.test(m2) && /Dupont macho-hembra/.test(m2), `Un cable del ESP32 dice en qué pin va y que es dupont macho-hembra (paso ${iEsp + 2})`);
  await captura('5-cable-del-esp32.png');
  // Recorridos por protoboard: cada cable que sale de su protoboard está en uno solo, y los del ESP32 se agrupan aparte.
  const rec = await evaluar(`(() => {
    const mc = app.modoCables, td = k => { const x = SIM4E.geo.leerClave(k); return x && x.agujero ? x.tablero : null; };
    const fuera = mc.todos.filter(w => !(td(w.a) && td(w.a) === td(w.b))).length;
    const vistos = new Set(); let total = 0, gruposEsp = 0, cablesEsp = 0, texto = '';
    for (const b of mc.ref.boards) {
      app.elegirRecorrido(b.id);
      total += mc.cables.length; mc.cables.forEach(w => vistos.add(w.id));
      for (const g of mc.grupos) if (g.destino === '@${ESP}') {
        gruposEsp++; cablesEsp += g.n;
        app.irAPaso(g.desde); texto += '\\n' + document.getElementById('pest-guia').innerText;
        app.irAPaso(1); texto += '\\n' + document.getElementById('pest-guia').innerText;
      }
    }
    app.elegirRecorrido(null);
    return { fuera, total, unicos: vistos.size, gruposEsp, cablesEsp, texto };
  })()`);
  ok(rec.total === rec.fuera && rec.unicos === rec.total, `Los recorridos por protoboard reparten los ${rec.fuera} cables que salen de su protoboard sin repetir ninguno`);
  const resumenEsp = (/los que unen la [^.]*ESP32[^.]*\./.exec(rec.texto) || [''])[0];
  ok(rec.cablesEsp === 21 && /→ el ESP32/.test(rec.texto) && /Hacia el ESP32/.test(rec.texto) && resumenEsp,
    `Los 21 cables del ESP32 van en ${rec.gruposEsp} grupos «Hacia el ESP32», uno por protoboard («${resumenEsp}»)`);
  await clicBoton('[data-modo="pasos"]');
  const salida = await evaluar(`JSON.stringify(app.doc)`);
  ok(!(await evaluar('!!app.modoCables')) && salida === propio, 'Al volver a «Por pasos» está tu armado, idéntico al de antes');

  // «Nuevo» con el reloj del 555 andando (antes daba un error en el motor) y recarga de la página.
  await evaluar(`SIM4E.parteDeRol(app.doc, SIM4E.diseno.CPU.AUTO).props.pos = 1; app.motor.enlazar();`);
  await dormir(400);
  const antesNuevo = errores.length;
  await evaluar(`app.reemplazarDoc(SIM4E.docInicial())`);
  await dormir(600);
  ok(errores.length === antesNuevo && await evaluar('app.doc.parts.length === 1'), 'Empezar un proyecto nuevo con el reloj del 555 andando no da errores');
  await evaluar('app.deshacer()');
  await dormir(800);
  const antes = await evaluar(`JSON.stringify({ p: app.doc.parts.length, w: app.doc.wires.length })`);
  await cdp('Page.reload');
  await dormir(1800);
  const despues = await evaluar(`JSON.stringify({ p: app.doc.parts.length, w: app.doc.wires.length, esp: app.doc.parts.find(p => p.type === 'esp32').props.programa })`);
  ok(despues.startsWith(antes.slice(0, -1)) && /P2_XOR/.test(despues), `Al recargar, el armado y el programa del ESP32 se conservan (${despues})`);

  // Página de la computadora armada.
  await cdp('Page.navigate', { url: 'file://' + path.join(raiz, 'computadora-armada.html') });
  await dormir(2500);
  const arm = await evaluar(`({ hash: location.hash, tableros: app.doc.boards.length, piezas: app.doc.parts.length, cables: app.doc.wires.length, completo: app.verif.pasos.every(p => p.completo), paso: app.pasoGuia, titulo: document.title })`);
  ok(arm.hash === '#completa' && arm.tableros === 4 && arm.completo && arm.paso === 8, `computadora-armada.html abre la computadora completa (${arm.tableros} protoboards, ${arm.piezas} piezas, ${arm.cables} cables; «${arm.titulo}»)`);
  await evaluar(`window.confirm = () => true; SIM4E.parteDeRol(app.doc, SIM4E.diseno.CPU.POT).props.pos = 0.1; app.motor.enlazar(); app.programar('CUENTA_ATRAS')`);
  await esperarAcciones();
  await evaluar('app.ejecutar()');
  await esperarHLT();
  cpu = await evaluar('SIM4E.leerCPU(app.doc, app.motor)');
  ok(cpu.OUT === P.CUENTA_ATRAS.expect.OUT && cpu.HALTED === 1, `En la computadora armada, «${P.CUENTA_ATRAS.title}» termina con OUT = ${b4(cpu.OUT)}`);
  await evaluar(`app.paneles.mostrar('guia')`);
  await dormir(300);
  await captura('6-computadora-armada.png');
  const guardado = await evaluar(`!!localStorage.getItem('sim4esp32.protoboard.v1:completa') && !!localStorage.getItem('sim4esp32.protoboard.v1')`);
  ok(guardado, 'La computadora armada y el armado propio se guardan aparte en el navegador');

  const rendimiento = await evaluar(`(() => { const t0 = performance.now(); for (let i = 0; i < 20; i++) app.dib.dibujar(); return (performance.now() - t0) / 20; })()`);
  console.log(`     Tiempo de dibujo de la computadora completa: ${rendimiento.toFixed(1)} ms por cuadro`);
  ok(errores.length === 0, `Sin errores de JavaScript${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`);
} catch (e) {
  console.log('FAIL', e.stack || e.message);
  fallos++;
  if (errores.length) console.log(errores.slice(0, 5).join('\n'));
} finally {
  ws.close();
  cerrarNavegador();
  await dormir(500);
  fs.rmSync(perfil, { recursive: true, force: true });
}
console.log(fallos ? `\n${fallos} prueba(s) fallaron` : '\nTodas las pruebas de la interfaz pasan');
process.exit(fallos ? 1 : 0);
