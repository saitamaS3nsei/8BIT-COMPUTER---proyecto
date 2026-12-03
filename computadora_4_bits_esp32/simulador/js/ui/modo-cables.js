// Modo «Cable por cable»: recorre la computadora de referencia en orden.
//   Paso 1: todas las piezas puestas en las protoboards, sin ningún cable.
//   Pasos 2 en adelante: un cable por paso, en el orden en que conviene cablear (por módulo del plan; en cada módulo,
//   primero la alimentación y luego las señales).
// Es de solo lectura y no toca tu armado: lo guarda aparte y lo devuelve al salir. Los interruptores sí se pueden usar.
(function (G) {
  'use strict';
  const S = G.SIM4E, geo = S.geo, UI = S.UI, esc = UI.esc;
  const A = UI.App.prototype, P = UI.Paneles.prototype;
  const $ = id => document.getElementById(id);
  const NOMBRES_COLOR = { '#d9312b': 'Rojo', '#1e1e1e': 'Negro', '#e8c51e': 'Amarillo', '#2f6fd6': 'Azul', '#3fae4a': 'Verde', '#e67e22': 'Naranja', '#f2f2f2': 'Blanco', '#8e44ad': 'Morado', '#16a085': 'Turquesa' };

  // ---------------------------------------------------------------- Datos auxiliares
  // Qué pines de piezas hay en cada tira de 5 agujeros (para decir «este cable va al pin 16 del 74LS161»).
  function construirIndice(ref) {
    const tiras = new Map();
    for (const p of ref.parts) {
      if (S.TIPOS[p.type].cat === 'libre') continue;
      for (const h of S.huella(p)) {
        const k = geo.leerClave(h.clave);
        if (!k || !k.agujero || geo.esRiel(k.fila)) continue;
        const clave = `${k.tablero}/${geo.tira(k.fila, k.col)}`;
        if (!tiras.has(clave)) tiras.set(clave, []);
        tiras.get(clave).push({ parte: p, pin: h.pin });
      }
    }
    return tiras;
  }
  // Rangos de pasos de cada módulo del plan: { paso, desde, hasta, n } (desde y hasta son números de paso del modo).
  function resumenModulos(cables) {
    const mods = [];
    cables.forEach((w, i) => {
      let m = mods[mods.length - 1];
      if (!m || m.paso !== w.paso) { m = { paso: w.paso, desde: i + 2, n: 0 }; mods.push(m); }
      m.n++; m.hasta = i + 2;
    });
    return mods;
  }
  const nombreTablero = (doc, id) => { const b = S.tablero(doc, id); return b ? (b.nombre || b.id).split(' · ')[0] : id; };
  const nombreCorto = p => p.type === 'led' ? `LED ${p.props.etiqueta || p.props.color}` : S.nombrePieza(p);
  const textoPin = (p, pin) => `${nombreCorto(p)} · ${S.nombrePin(p, pin)}`;
  const agujeroCorto = clave => { const k = geo.leerClave(clave); return k && k.agujero ? `${k.fila}${k.col}` : clave; };

  // Dónde cae un extremo del cable y qué pines hay en esa tira.
  function extremo(mc, doc, clave) {
    const k = geo.leerClave(clave);
    const p = k && !k.agujero ? doc.parts.find(x => x.id === k.parte) : null;
    if (p && p.type === 'esp32') {
      // Pines del ESP32: lado izquierdo 1 a 15 y derecho 16 a 30, contando desde la antena.
      const e = S.ESP32_PINES.find(x => String(x.pin) === String(k.pin)), n = +k.pin, lado = n <= 15 ? 'izquierdo' : 'derecho';
      return { donde: `ESP32 · pin ${e ? e.etiqueta : k.pin}${e && e.gpio !== null ? ` (GPIO${e.gpio})` : ''}: lado ${lado}, ${n <= 15 ? n : n - 15}.º desde la antena`, pines: [textoPin(p, k.pin)], esp32: true };
    }
    if (!k || !k.agujero) return { donde: `Borne ${k && k.pin === '+' ? '+ (rojo)' : '− (negro)'} de la fuente`, pines: [] };
    const nb = nombreTablero(doc, k.tablero);
    if (geo.esRiel(k.fila)) return { donde: `${nb} · riel ${k.fila[1] === '+' ? '+ (rojo)' : '− (azul)'} de ${k.fila[0] === 'T' ? 'arriba' : 'abajo'}, columna ${k.col}`, pines: [], riel: true, tablero: k.tablero };
    const lista = mc.tiras.get(`${k.tablero}/${geo.tira(k.fila, k.col)}`) || [];
    return { donde: `${nb} · fila ${k.fila}, columna ${k.col}`, pines: lista.map(x => textoPin(x.parte, x.pin)), tablero: k.tablero };
  }
  // Distancia entre los dos agujeros y largo de cable sugerido (1 agujero = 2.54 mm).
  function largo(doc, w, ea, eb) {
    const a = S.posClave(doc, w.a), b = S.posClave(doc, w.b);
    const huecos = Math.hypot(a.x - b.x, a.y - b.y) / 10;
    const cm = huecos * 0.254;
    const holgura = huecos <= 8 ? 0 : huecos <= 30 ? 1 : 2.5;
    const corte = Math.ceil((cm + 1.4 + holgura) * 2) / 2;
    return { huecos: Math.round(huecos), cm, corte, entreTableros: !!(ea.tablero && eb.tablero && ea.tablero !== eb.tablero) || !ea.tablero || !eb.tablero };
  }
  function paraQue(w, a, b) {
    const que = w.sig === 'VCC' ? '+5 V' : 'GND (tierra)';
    const esp = a.esp32 || b.esp32;
    if (esp && w.sig === 'GND') return 'Une la GND del ESP32 con la GND del circuito. El ESP32 se alimenta por el USB de la computadora: solo comparte la GND.';
    if (esp && /^e/.test(w.sig)) return `Lleva ${w.sig.slice(1).replace(/^STA$/, '/STA')} al ESP32 desde su resistencia de 10 kΩ en serie.`;
    if (w.tipo === 'fuente') return `Lleva ${que} de la fuente al riel de la primera protoboard.`;
    if (w.tipo === 'riel') return w.cadena ? `Pasa ${que} a la siguiente protoboard.` : `Une el riel de arriba con el de abajo de la misma protoboard (${que}).`;
    if (w.tipo === 'alim') return w.sinUso ? `Lleva a GND una entrada que no se usa: ${a.pines.join('; ')}.` : `Lleva ${que} a: ${a.pines.join('; ')}.`;
    return `Une la señal ${w.sig}: ${a.pines.join('; ') || '—'}  con  ${b.pines.join('; ') || '—'}.`;
  }
  const descPieza = (doc, p) => {
    const t = S.TIPOS[p.type], n = nombreCorto(p);
    if (t.cat === 'dip') { const c = p.at.col; return `${n} · columnas ${c} a ${c + t.cols - 1} · pin 1 en f${c}`; }
    if (t.cat === 'inline') return `${n} · fila ${p.at.row}, columnas ${p.at.col} a ${p.at.col + t.patas - 1}`;
    if (p.type === 'led') return `${n} · ánodo (+) en ${agujeroCorto(p.leads.a)}, cátodo (−) en ${agujeroCorto(p.leads.k)}`;
    if (t.cat === 'leads') return `${n} · ${agujeroCorto(p.leads['1'])} y ${agujeroCorto(p.leads['2'])}`;
    return n;
  };
  // Destino de un grupo de cables: una protoboard o «@id», la pieza de fuera de las protoboards (la fuente o el ESP32).
  const nombreDestino = (doc, d) => {
    if (d && d[0] === '@') { const p = doc.parts.find(x => x.id === d.slice(1)); return p && p.type === 'esp32' ? 'el ESP32' : 'la fuente'; }
    return d ? nombreTablero(doc, d) : 'la fuente';
  };
  const NOTA_FINAL = '<p class="g">Solo el cable del paso actual se ve opaco; los que ya pusiste, translúcidos. Se cambia en el menú «Cables translúcidos» de la barra: con «Cables ocultos» solo se ve el cable del paso actual.</p>' +
    '<p class="g">Es una referencia de solo lectura: tu armado no cambia. Sí puedes usar interruptores, pulsadores y la fuente.</p>';
  const enTablero = (p, id) => p.at ? p.at.board === id : p.leads ? Object.values(p.leads).some(k => k.startsWith(id + '/')) : false;
  const colInicial = p => p.at ? p.at.col : Math.min(...Object.values(p.leads).map(k => geo.leerClave(k).col));
  const grupoPieza = p => S.CHIPS[p.type] ? S.CHIPS[p.type].nombre : p.type === 'res' ? `Resistencia ${S.ohm(p.props.valor)}` : p.type === 'cap' ? `Condensador ${S.faradio(p.props.valor)}` : p.type === 'led' ? 'LED' : S.TIPOS[p.type].nombre;

  // ---------------------------------------------------------------- Recorridos
  // «Toda la computadora» (recorrido null): todos los cables en el orden del plan.
  // «Protoboard N → otras»: los recorridos se hacen en orden, de la protoboard 1 a la última. Cada cable entre
  // dos protoboards va en el recorrido de la de número más bajo (su «dueña»), y los de la fuente y el ESP32 en el de
  // su protoboard; así ningún cable se repite. El recorrido de N tiene los cables de los que N es dueña, agrupados por
  // destino (la fuente y el ESP32 primero y luego las protoboards en orden; dentro de cada grupo, el orden del plan).
  // De fondo (mc.base) quedan puestos los cables internos de todas las protoboards y los de los recorridos anteriores.
  // Cada cable se orienta para que su extremo 1 quede en N.
  const tableroDe = k => { const x = geo.leerClave(k); return x && x.agujero ? x.tablero : null; };
  // Como tableroDe, pero un borne de la fuente o un pin del ESP32 da «@id» de esa pieza.
  const destinoDe = k => { const x = geo.leerClave(k); return x && x.agujero ? x.tablero : x ? '@' + x.parte : null; };
  // Protoboard dueña de un cable entre protoboards (o a la fuente): la de número más bajo de sus dos puntas.
  function duena(orden, ta, tb) {
    if (!ta || !tb) return ta || tb;
    return orden.indexOf(ta) <= orden.indexOf(tb) ? ta : tb;
  }
  // Cuántos cables tiene el recorrido de cada protoboard.
  function cuentaRecorridos(ref, todos) {
    const orden = ref.boards.map(b => b.id), n = new Map(orden.map(id => [id, 0]));
    for (const w of todos) {
      const ta = tableroDe(w.a), tb = tableroDe(w.b);
      if (ta && ta === tb) continue;
      const d = duena(orden, ta, tb);
      n.set(d, (n.get(d) || 0) + 1);
    }
    return n;
  }
  function aplicarRecorrido(mc, id) {
    mc.recorrido = id || null;
    if (!mc.recorrido) { mc.cables = mc.todos; mc.base = []; mc.grupos = null; mc.puestos = null; return; }
    const orden = mc.ref.boards.map(b => b.id), i = orden.indexOf(id);
    const base = [], nuevos = [], puestos = new Map();
    for (const w of mc.todos) {
      const ta = tableroDe(w.a), tb = tableroDe(w.b);
      if (ta && ta === tb) { base.push(w); continue; }
      const d = duena(orden, ta, tb);
      if (orden.indexOf(d) < i) {
        // Ya se puso en el recorrido de una protoboard anterior. Si llega a N, se cuenta para el resumen.
        base.push(w);
        if (ta === id || tb === id) puestos.set(d, (puestos.get(d) || 0) + 1);
      } else if (d === id) nuevos.push(ta === id ? w : Object.assign({}, w, { a: w.b, b: w.a }));
    }
    const externos = mc.ref.parts.filter(p => S.TIPOS[p.type].cat === 'libre').map(p => '@' + p.id);
    const destinos = [...externos, ...orden];
    nuevos.sort((x, y) => destinos.indexOf(destinoDe(x.b)) - destinos.indexOf(destinoDe(y.b)));
    const grupos = [];
    nuevos.forEach((w, k) => {
      const dest = destinoDe(w.b);
      let g = grupos[grupos.length - 1];
      if (!g || g.destino !== dest) { g = { destino: dest, desde: k + 2, n: 0 }; grupos.push(g); }
      g.n++; g.hasta = k + 2;
    });
    mc.cables = nuevos; mc.base = base; mc.grupos = grupos;
    mc.puestos = orden.filter(t => puestos.has(t)).map(t => ({ tablero: t, n: puestos.get(t) }));
  }
  // Siguiente protoboard, en orden, que todavía tiene cables nuevos.
  function siguienteRecorrido(mc) {
    const orden = mc.ref.boards.map(b => b.id);
    return orden.slice(orden.indexOf(mc.recorrido) + 1).find(t => mc.cuenta.get(t) > 0) || null;
  }
  // Menú «Cables opacos / translúcidos / ocultos» de la barra.
  function ponerVista(app, v) { app.vistaCables = v; $('vistaCables').value = v; app.sucio = true; }
  function restaurarFiltro(app, mc) {
    if (!mc.filtroAntes) return;
    app.filtroCables = mc.filtroAntes.f; app.filtroTablero = mc.filtroAntes.t;
    mc.filtroAntes = null;
  }
  // Cambia de recorrido. En uno por protoboard, el menú de cables de la barra pasa a «Protoboard N → otras
  // protoboards» para que solo se vean los cables del recorrido; al volver a «Toda la computadora» se restaura.
  A.elegirRecorrido = function (id, paso = 1) {
    const mc = this.modoCables;
    if (!mc) return;
    const b = id ? mc.ref.boards.find(x => x.id === id) : null;
    const antes = mc.recorrido;
    aplicarRecorrido(mc, b ? b.id : null);
    if (b) {
      if (!antes) mc.filtroAntes = { f: this.filtroCables, t: this.filtroTablero };
      this.filtroCables = 'salen'; this.filtroTablero = b.id;
    } else if (antes) restaurarFiltro(this, mc);
    this.irAPaso(paso);
    if (b) this.aviso(`${nombreTablero(this.doc, b.id)} → otras protoboards: ${mc.cables.length} ${mc.cables.length === 1 ? 'cable nuevo' : 'cables nuevos'}, uno por paso`);
  };

  // ---------------------------------------------------------------- Entrar, salir y moverse
  A.entrarModoCables = function (paso, recorrido) {
    if (this.modoCables) return;
    this.cancelar();
    this.sel = null; this.redFijada = -1; this.pinFoco = null; this.arrastre = null;
    const ref = S.autoArmar(8);
    const porId = new Map(ref.wires.map(w => [w.id, w]));
    const todos = ref.ordenCables.map(id => porId.get(id));
    ref.wires = [];
    this.modoCables = {
      docUsuario: this.doc, motorUsuario: this.motor, historia: this.historia, rehacer: this.rehacerPila, cam: Object.assign({}, this.cam),
      ref, todos, cables: todos, base: [], recorrido: null, grupos: null, puestos: null, cuenta: cuentaRecorridos(ref, todos), filtroAntes: null,
      paso: 1, seguir: true, tiras: construirIndice(ref), modulos: resumenModulos(todos), vistaAntes: this.vistaCables
    };
    // Para no confundirse, solo el cable del paso actual se ve opaco: los demás pasan a translúcidos.
    // Si ya estaban translúcidos u ocultos, se dejan así. Al salir del modo se recupera lo que había.
    if (this.vistaCables === 'opacos') ponerVista(this, 'translucidos');
    this.historia = []; this.rehacerPila = [];
    this.doc = ref;
    this.normalizar(ref);
    // Con el circuito a medias los lazos de compuertas oscilan; un tope bajo evita perder tiempo en cada paso.
    this.motor = new S.Motor(ref, { semilla: Date.now() & 0xffff, maxIter: 400 });
    if (recorrido) this.elegirRecorrido(recorrido, paso || 1); else this.irAPaso(paso || 1);
    document.body.classList.add('modo-cables');
    this.ayuda('Cable por cable · ← → cambian de paso (Shift: de 10 en 10) · Inicio y Fin van a los extremos');
  };
  A.salirModoCables = function () {
    const mc = this.modoCables;
    if (!mc) return;
    this.cancelar();
    restaurarFiltro(this, mc);
    ponerVista(this, mc.vistaAntes);
    this.modoCables = null;
    this.cableGuiaId = null;
    this.doc = mc.docUsuario; this.motor = mc.motorUsuario;
    this.historia = mc.historia; this.rehacerPila = mc.rehacer;
    this.cam = mc.cam; this.sel = null; this.redFijada = -1; this.pinFoco = null;
    document.body.classList.remove('modo-cables');
    this.aplicar();
    this.ayuda('');
    this.aviso('De vuelta en tu armado');
  };
  A.restaurarModoCables = function () {
    const c = this.cablesGuardado;
    this.cablesGuardado = null;
    if (c) this.entrarModoCables(c.paso, c.recorrido);
  };
  A.irAPaso = function (s, camara = true) {
    const mc = this.modoCables;
    if (!mc) return;
    const total = 1 + mc.cables.length;
    s = Math.max(1, Math.min(total, Math.round(+s) || 1));
    mc.paso = s;
    this.doc.wires = mc.base.concat(mc.cables.slice(0, s - 1));
    this.cableGuiaId = s >= 2 ? mc.cables[s - 2].id : null;
    this.sel = null;
    this.aplicar();
    if (camara && mc.seguir) this.enfocarPaso();
    this.sucio = true;
  };
  // Lleva la cámara al cable de este paso. Si ya se ven los dos extremos con zoom cómodo, no se mueve (evita marear).
  A.enfocarPaso = function () {
    const mc = this.modoCables;
    if (mc.paso === 1) return mc.recorrido ? this.encuadrarRecorrido() : this.ajustarVista();
    const w = mc.cables[mc.paso - 2];
    const a = S.posClave(this.doc, w.a), b = S.posClave(this.doc, w.b);
    if (!a || !b) return;
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
    const m = 50 / this.cam.z, vx1 = this.cam.x + this.ancho / this.cam.z, vy1 = this.cam.y + this.alto / this.cam.z;
    const dentro = x0 - m >= this.cam.x && x1 + m <= vx1 && y0 - m >= this.cam.y && y1 + m <= vy1;
    if (dentro && this.cam.z >= 1.4) return;
    const z = Math.max(0.3, Math.min(3, this.ancho / (x1 - x0 + 140), this.alto / (y1 - y0 + 140)));
    this.centrarEn((x0 + x1) / 2, (y0 + y1) / 2, z);
  };
  // Paso 1 de un recorrido por protoboard: la protoboard y las otras puntas de todos sus cables.
  A.encuadrarRecorrido = function () {
    const mc = this.modoCables, b = S.tablero(this.doc, mc.recorrido);
    let x0 = b.x - 10, y0 = b.y - 40, x1 = b.x + geo.W + 10, y1 = b.y + geo.H + 20;
    for (const w of mc.cables) for (const k of [w.a, w.b]) {
      const q = S.posClave(this.doc, k);
      if (q) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
    }
    this.encuadrar(x0, y0, x1, y1, 3);
  };
  A.teclaCables = function (e, k) {
    const mc = this.modoCables;
    const mov = { arrowright: e.shiftKey ? 10 : 1, arrowleft: e.shiftKey ? -10 : -1, pagedown: 10, pageup: -10 };
    if (k in mov) { e.preventDefault(); this.irAPaso(mc.paso + mov[k]); return true; }
    if (k === 'home') { e.preventDefault(); this.irAPaso(1); return true; }
    if (k === 'end') { e.preventDefault(); this.irAPaso(1 + mc.cables.length); return true; }
    return false;
  };

  // ---------------------------------------------------------------- Paneles
  P.selectorModo = function () {
    const c = !!this.app.modoCables;
    return `<div class="modos"><button data-modo="pasos" class="${c ? '' : 'activa'}">Por pasos (8)</button><button data-modo="cables" class="${c ? 'activa' : ''}">Cable por cable</button></div>`;
  };

  P.guiaCables = function () {
    const app = this.app, mc = app.modoCables, dis = S.diseno, doc = app.doc;
    const n = mc.cables.length, total = n + 1, s = mc.paso, rec = mc.recorrido;
    const pct = Math.round(100 * (s - 1) / (n || 1));
    let h = this.selectorModo();
    const opciones = doc.boards.map(b => { const c = mc.cuenta.get(b.id) || 0; return `<option value="${esc(b.id)}"${rec === b.id ? ' selected' : ''}>${esc(nombreTablero(doc, b.id))} → otras (${c} ${c === 1 ? 'cable' : 'cables'})</option>`; }).join('');
    const totalEntre = [...mc.cuenta.values()].reduce((a, c) => a + c, 0);
    h += `<div class="cnav"><div class="cfila"><label class="recorrido">Recorrido <select data-crecorrido>
      <option value=""${rec ? '' : ' selected'}>Toda la computadora (${mc.todos.length + 1} pasos)</option>
      <optgroup label="De una protoboard hacia las otras, en orden (${totalEntre} cables)">${opciones}</optgroup></select></label></div>
      <div class="cfila">
      <button data-cnav="ini" title="Al principio (Inicio)">⏮</button>
      <button data-cnav="-10" title="10 pasos atrás (Re Pág o Shift+←)">−10</button>
      <button data-cnav="-1" class="grande" title="Paso anterior (←)">◀ Anterior</button>
      <button data-cnav="1" class="prim grande" title="Paso siguiente (→)">Siguiente ▶</button>
      <button data-cnav="10" title="10 pasos adelante (Av Pág o Shift+→)">+10</button>
      <button data-cnav="fin" title="Al final (Fin)">⏭</button></div>
      <div class="cfila"><span>Paso <b>${s}</b> de ${total}</span><div class="barra-prog" style="flex:1"><span style="width:${pct}%"></span></div></div>
      <div class="cfila"><label>Ir al paso <input type="number" min="1" max="${total}" value="${s}" data-cir style="width:70px"></label>
      <label class="chk"><input type="checkbox" data-cseguir ${mc.seguir ? 'checked' : ''}> Seguir con la cámara</label></div></div>`;

    if (s === 1 && rec) {
      const nb = nombreTablero(doc, rec);
      h += `<h2>${esc(nb)} → otras protoboards</h2>`;
      const yaPuestos = mc.puestos.reduce((a, p) => a + p.n, 0);
      const fuera = [...new Set(mc.grupos.filter(g => g.destino && g.destino[0] === '@').map(g => nombreDestino(doc, g.destino)))];
      const conTableros = mc.grupos.some(g => g.destino && g.destino[0] !== '@');
      const conQue = [conTableros ? 'las protoboards siguientes' : '', ...fuera].filter(Boolean);
      h += n ? `<p>Son <b>${n} ${n === 1 ? 'cable nuevo' : 'cables nuevos'}</b>, uno por paso: los que unen la ${esc(nb)} con ${esc(conQue.length > 1 ? conQue.slice(0, -1).join(', ') + ' y ' + conQue[conQue.length - 1] : conQue[0])}. Van agrupados por destino. En cada cable, el extremo <b>1</b> está en la ${esc(nb)} y el <b>2</b>, en el destino.</p>`
        : `<p>La ${esc(nb)} no tiene cables nuevos: todos sus cables hacia afuera van a protoboards anteriores y ya los pusiste en sus recorridos.</p>`;
      if (yaPuestos) h += `<p><b>Ya puestos:</b> ${yaPuestos} ${yaPuestos === 1 ? 'cable une' : 'cables unen'} la ${esc(nb)} con ${mc.puestos.map(p => `la ${esc(nombreTablero(doc, p.tablero))} (${p.n})`).join(', ')}. Los pusiste en ${mc.puestos.length === 1 ? 'ese recorrido' : 'esos recorridos'} y aquí se ven translúcidos desde el principio.</p>`;
      h += `<div class="nota-paso"><b>Haz los recorridos en orden</b>, de la ${esc(nombreTablero(doc, doc.boards[0].id))} a la ${esc(nombreTablero(doc, doc.boards[doc.boards.length - 1].id))}. Cada cable entre dos protoboards está solo en el recorrido de la de número más bajo, así que ninguno se repite: en total son ${totalEntre}.<br>` +
        `<b>Antes de empezar:</b> cablea cada protoboard por dentro (menú de la barra, «Solo los de una protoboard») y pon las protoboards en su lugar. Aquí esos cables internos y los de los recorridos anteriores ya cuentan como puestos.<br><span class="g">El menú de la barra queda en «${esc(nb)} → otras protoboards»: se ven solo los cables de esta protoboard hacia las otras. Para ver también los internos, elige «Todos los cables».</span></div>`;
      if (n) {
        h += '<table class="cpu"><tr><td><b>Destino</b></td><td><b>Cables</b></td><td><b>Pasos</b></td></tr>' +
          mc.grupos.map(g => `<tr><td>${esc(nombreDestino(doc, g.destino))}</td><td class="mono">${g.n}</td><td class="mono">${g.desde} a ${g.hasta}</td></tr>`).join('') + '</table>';
      } else {
        const sig = siguienteRecorrido(mc);
        h += sig ? `<div class="acciones"><button class="prim" data-csig="${esc(sig)}">Seguir con la ${esc(nombreTablero(doc, sig))} ▶</button></div>`
          : `<div class="nota-paso fin"><b>Con esto están todos los cables entre protoboards (${totalEntre}).</b></div>`;
      }
    } else if (s === 1) {
      const piezas = doc.parts.filter(p => S.TIPOS[p.type].cat !== 'libre');
      const esp = doc.parts.find(p => p.type === 'esp32');
      h += '<h2>Paso 1 · Poner las piezas</h2>';
      h += `<p>Coloca las <b>${piezas.length} piezas</b> en las <b>${doc.boards.length} protoboards</b> como se ven, <b>sin ningún cable</b>. La fuente${esp ? ' y el ESP32 quedan' : ' queda'} aparte${esp ? ': el ESP32 va fuera de las protoboards, conectado por USB a la computadora, y sus pines se unen con cables dupont macho-hembra' : ''}. Cuando termines, pulsa <b>Siguiente</b> y sigues cable por cable (<b>${n} cables</b>).</p>`;
      h += '<div class="nota-paso">Los circuitos integrados van <b>cruzando el canal central</b>, con la <b>muesca a la izquierda</b>: el pin 1 queda abajo a la izquierda (fila f) y los pines de arriba, en la fila e. Los LEDs: pata larga (ánodo, +) en el primer agujero que se indica.</div>';
      const grupos = new Map();
      for (const p of piezas) { const g = grupoPieza(p); grupos.set(g, (grupos.get(g) || 0) + 1); }
      const porNombre = (x, y) => x[0].localeCompare(y[0], 'es', { numeric: true });
      const chips = [...grupos].filter(([g]) => /^(74|NE555)/.test(g)).sort(porNombre);
      const otros = [...grupos].filter(([g]) => !/^(74|NE555)/.test(g)).sort(porNombre);
      const totalChips = chips.reduce((a, [, c]) => a + c, 0);
      h += `<h3>Resumen de piezas</h3><table class="cpu"><tr><td colspan="2"><b>Circuitos integrados: ${totalChips}</b></td></tr>` +
        chips.map(([g, c]) => `<tr><td>${esc(g)}</td><td class="mono">× ${c}</td></tr>`).join('') +
        `<tr><td colspan="2"><b>Otras piezas</b></td></tr>` + otros.map(([g, c]) => `<tr><td>${esc(g)}</td><td class="mono">× ${c}</td></tr>`).join('') +
        (esp ? `<tr><td colspan="2"><b>Fuera de las protoboards</b></td></tr><tr><td>ESP32 DevKit de 30 pines (programa memoria_esp32)</td><td class="mono">× 1</td></tr>` : '') + '</table>';
      h += '<h3>Dónde va cada pieza</h3>';
      for (const b of doc.boards) {
        const lista = piezas.filter(p => enTablero(p, b.id)).sort((x, y) => colInicial(x) - colInicial(y));
        h += `<details class="mapa"><summary>${esc(b.nombre || b.id)} · ${lista.length} piezas</summary><ul class="lista compacta">` +
          lista.map(p => `<li><span class="txt">${esc(descPieza(doc, p))}</span></li>`).join('') + '</ul></details>';
      }
    } else {
      const w = mc.cables[s - 2];
      const mod = dis.pasos[w.paso - 1];
      const ea = extremo(mc, doc, w.a), eb = extremo(mc, doc, w.b);
      const lg = largo(doc, w, ea, eb);
      const color = NOMBRES_COLOR[w.color] || w.color;
      const m = rec ? null : mc.modulos.find(x => x.paso === w.paso);
      const gr = rec ? mc.grupos.find(x => s >= x.desde && s <= x.hasta) : null;
      const lis = e => e.pines.length ? `<ul>${e.pines.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
      h += rec ? `<h2>Cable ${s - 1} de ${n} · ${esc(nombreTablero(doc, rec))} → ${esc(nombreDestino(doc, gr.destino))}</h2>` : `<h2>Cable ${s - 1} de ${n}</h2>`;
      h += `<div class="cabecera-cable"><span class="muestra" style="background:${esc(w.color)}"></span><b>${esc(color)}</b> · señal <b>${esc(w.sig)}</b>${w.sig === 'VCC' ? ' (+5 V)' : w.sig === 'GND' ? ' (tierra)' : ''}</div>`;
      h += `<div class="extremo"><span class="num">1</span><div><b>${esc(ea.donde)}</b>${lis(ea)}</div></div>`;
      h += '<div class="flecha">↓</div>';
      h += `<div class="extremo"><span class="num">2</span><div><b>${esc(eb.donde)}</b>${lis(eb)}</div></div>`;
      h += `<p class="para">${esc(paraQue(w, ea, eb))}</p>`;
      h += '<table class="cpu">' + (rec
        ? `<tr><td>Destino</td><td>${esc(nombreDestino(doc, gr.destino))} <span class="g">(cable ${s - gr.desde + 1} de ${gr.n})</span></td></tr><tr><td>Módulo</td><td>Paso ${w.paso} · ${esc(mod.titulo)}</td></tr>`
        : `<tr><td>Módulo</td><td>Paso ${w.paso} · ${esc(mod.titulo)} <span class="g">(cable ${s - m.desde + 1} de ${m.n})</span></td></tr>`) +
        `<tr><td>Distancia</td><td>${lg.huecos} agujeros (${lg.cm.toFixed(1)} cm)</td></tr>` +
        (ea.esp32 || eb.esp32
          // Los pines del ESP32 son machos: van con cables dupont macho-hembra, que vienen de largos fijos.
          ? `<tr><td>Cable</td><td>Dupont macho-hembra de ${lg.cm + 3 <= 10 ? 10 : lg.cm + 3 <= 20 ? 20 : 30} cm: la hembra en el pin del ESP32 y el macho en la protoboard. <span class="g">Depende de dónde pongas el ESP32</span></td></tr></table>`
          : `<tr><td>Corta</td><td>≈ ${lg.corte} cm, con unos 7 mm pelados en cada punta${lg.entreTableros ? '. <span class="g">Aproximado: depende de cómo acomodes las protoboards</span>' : ''}</td></tr></table>`);
      if (w.cadena) h += '<p class="g">Las protoboards se alimentan en cadena. Si al final de la cadena el voltaje baja de 4.75 V, une ese riel directo a la fuente.</p>';
      if (rec) {
        const dest = nombreDestino(doc, gr.destino);
        if (s === gr.desde) h += `<div class="nota-paso"><b>Empiezan los ${gr.n} ${gr.n === 1 ? 'cable' : 'cables'} hacia ${esc(dest)}.</b></div>`;
        if (s === gr.hasta) h += `<div class="nota-paso fin"><b>Listos los cables hacia ${esc(dest)}.</b>${s === total ? ` Terminaste el recorrido «${esc(nombreTablero(doc, rec))} → otras protoboards».` : ''}</div>`;
        if (s === total) {
          const sig = siguienteRecorrido(mc);
          h += sig ? `<div class="acciones"><button class="prim" data-csig="${esc(sig)}">Seguir con la ${esc(nombreTablero(doc, sig))} ▶</button></div>`
            : `<div class="nota-paso fin"><b>Con esto están todos los cables entre protoboards (${totalEntre}).</b></div>`;
        }
      } else {
        if (s === m.desde) h += `<div class="nota-paso"><b>Empieza el paso ${w.paso}: ${esc(mod.titulo)}.</b> ${esc(mod.desc)}</div>`;
        if (s === m.hasta) {
          h += `<div class="nota-paso fin"><b>Fin del paso ${w.paso}.</b> Prueba: ${esc(mod.prueba)}${mod.notas.map(t => `<br><span class="g">${esc(t)}</span>`).join('')}</div>`;
        }
      }
    }

    const marca = (aqui, hecho) => `<i class="st ${aqui || hecho ? 'ok' : 'no'}">${aqui ? '▶' : hecho ? '✓' : '·'}</i>`;
    if (rec) {
      h += '<h3>Ir a un destino</h3><ul class="lista compacta">';
      h += `<li data-cmod="1">${marca(s === 1, false)}<span class="txt"><b>Resumen del recorrido</b><small>paso 1 · sin cables nuevos</small></span></li>`;
      for (const g of mc.grupos) {
        h += `<li data-cmod="${g.desde}">${marca(s >= g.desde && s <= g.hasta, s > g.hasta)}<span class="txt"><b>Hacia ${esc(nombreDestino(doc, g.destino))}</b><small>pasos ${g.desde} a ${g.hasta} · ${g.n} ${g.n === 1 ? 'cable' : 'cables'}</small></span></li>`;
      }
      h += '</ul>';
      h += NOTA_FINAL;
      return h;
    }
    h += '<h3>Ir a un módulo</h3><ul class="lista compacta">';
    h += `<li data-cmod="1"><i class="st ${s === 1 ? 'ok' : 'no'}">${s === 1 ? '▶' : '·'}</i><span class="txt"><b>Poner las piezas</b><small>paso 1 · sin cables</small></span></li>`;
    for (const m of mc.modulos) {
      const aqui = s >= m.desde && s <= m.hasta;
      h += `<li data-cmod="${m.desde}"><i class="st ${aqui ? 'ok' : s > m.hasta ? 'ok' : 'no'}">${aqui ? '▶' : s > m.hasta ? '✓' : '·'}</i><span class="txt"><b>Paso ${m.paso} · ${esc(dis.pasos[m.paso - 1].titulo)}</b><small>pasos ${m.desde} a ${m.hasta} · ${m.n} cables</small></span></li>`;
    }
    h += '</ul>';
    h += NOTA_FINAL;
    return h;
  };

  // Envuelve la guía de 8 pasos: le agrega el selector de modo, o la reemplaza por la del modo cable por cable.
  const guiaOriginal = P.guia;
  P.guia = function () {
    if (this.app.modoCables) { $('pest-guia').innerHTML = this.guiaCables(); return; }
    guiaOriginal.call(this);
    $('pest-guia').insertAdjacentHTML('afterbegin', this.selectorModo());
  };
  const clicOriginal = P.clic;
  P.clic = function (e) {
    const el = e.target.closest('[data-modo],[data-cnav],[data-cmod],[data-csig]');
    if (!el) return clicOriginal.call(this, e);
    const app = this.app, d = el.dataset;
    // Si el menú de la barra está en «Protoboard N → otras protoboards», se entra directo al recorrido de esa protoboard.
    if (d.modo) return d.modo === 'cables' ? app.entrarModoCables(1, app.filtroCables === 'salen' ? app.filtroTablero : null) : app.salirModoCables();
    const mc = app.modoCables;
    if (!mc) return;
    if (d.cmod) return app.irAPaso(+d.cmod);
    if (d.csig) return app.elegirRecorrido(d.csig);
    const v = d.cnav;
    if (v === 'ini') return app.irAPaso(1);
    if (v === 'fin') return app.irAPaso(1 + mc.cables.length);
    return app.irAPaso(mc.paso + (+v));
  };
  const cambioOriginal = P.cambio;
  P.cambio = function (e) {
    const el = e.target, mc = this.app.modoCables;
    if (mc && el.dataset.cir !== undefined) return this.app.irAPaso(+el.value);
    if (mc && el.dataset.crecorrido !== undefined) return this.app.elegirRecorrido(el.value || null);
    if (mc && el.dataset.cseguir !== undefined) { mc.seguir = el.checked; if (mc.seguir) this.app.enfocarPaso(); return; }
    return cambioOriginal.call(this, e);
  };
})(globalThis);
