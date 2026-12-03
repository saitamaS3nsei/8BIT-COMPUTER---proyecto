// Arma automáticamente los pasos 1 a N: coloca cada pieza en la protoboard y tira los cables.
// Sirve como solución de referencia y como prueba de extremo a extremo del simulador.
(function (G) {
  'use strict';
  const S = G.SIM4E, geo = S.geo;

  const COLOR = {
    VCC: '#d9312b', GND: '#1e1e1e', BUS: '#e8c51e', RELOJ: '#f2f2f2', CONTROL: '#2f6fd6', DIR: '#16a085', DATO: '#3fae4a', V33: '#8e44ad', OTRO: '#e67e22'
  };
  S.COLORES_CABLE = [
    ['#d9312b', 'Rojo'], ['#1e1e1e', 'Negro'], ['#e8c51e', 'Amarillo'], ['#2f6fd6', 'Azul'],
    ['#3fae4a', 'Verde'], ['#e67e22', 'Naranja'], ['#f2f2f2', 'Blanco'], ['#8e44ad', 'Morado']
  ];
  function colorSenal(s) {
    if (s === 'VCC') return COLOR.VCC;
    if (s === 'GND') return COLOR.GND;
    if (/^BUS\d$/.test(s)) return COLOR.BUS;
    if (/^e[A-Z]/.test(s)) return COLOR.V33;   // de las resistencias en serie al ESP32 (lado de 3.3 V)
    if (/CLK|STEPQ/.test(s)) return COLOR.RELOJ;
    if (/^(PC|OPR)\d$/.test(s)) return COLOR.DIR;
    if (/^(A|B|IR|OUT|RES|S|Bx|OP|DAT)\d$/.test(s)) return COLOR.DATO;
    if (/^n|^T1$|_|^(Z|NZ|nz01|nz23|CARRY|HALT|Zf|Cf|Nf)$/.test(s)) return COLOR.CONTROL;
    return COLOR.OTRO;
  }
  S.colorSenal = colorSenal;

  // Grupo de un LED por su señal: 'BUS3' → grupo BUS, bit 3.
  function grupoLed(sig) {
    const f = { Nf: 2, Cf: 1, Zf: 0 };
    if (sig in f) return { nombre: 'banderas N C Z', orden: f[sig], etiqueta: sig[0] };
    if (sig === 'T1') return { nombre: 'fase', orden: 0, etiqueta: 'T1' };
    if (sig === 'HALT') return { nombre: 'HLT', orden: 0, etiqueta: 'HLT' };
    const m = /^([A-Z]+)(\d)$/.exec(sig);
    if (m) return { nombre: m[1], orden: +m[2], etiqueta: sig };
    return { nombre: sig, orden: 0, etiqueta: sig };
  }
  // Sube cuando cambia el diseño: la computadora armada guardada en el navegador se vuelve a armar.
  // 2: registros 74LS377, bus con 74LS157 y resistencias en serie en vez del 74LVC245.
  S.VERSION_ARMADO = 2;

  S.autoArmar = function (hasta = 8) {
    const dis = S.diseno;
    const doc = S.docVacio();
    doc.secciones = [];
    doc.armado = S.VERSION_ARMADO;
    const nid = pre => S.nuevoId(doc, pre);
    const ocup = new Set();
    const tableros = [];
    let b = null, arriba = 1, abajo = 1;

    function nuevoTablero() {
      const i = tableros.length;
      b = { id: `b${i + 1}`, x: (i % 2) * 720, y: Math.floor(i / 2) * 270, nombre: `Protoboard ${i + 1}` };
      tableros.push(b); doc.boards.push(b);
      arriba = 2; abajo = 2;
      return b;
    }
    const ocupar = p => { for (const h of S.huella(p)) if (!h.borne) ocup.add(h.clave); };
    function colocarDip(tipo, rol, props) {
      const cols = S.TIPOS[tipo].cols;
      let ini = Math.max(arriba, abajo);
      if (!b || ini + cols - 1 > 62) { nuevoTablero(); ini = 2; }
      const p = { id: nid('p'), type: tipo, rol, at: { board: b.id, col: ini, flip: false }, props: S.propsIniciales(tipo, props) };
      doc.parts.push(p); ocupar(p);
      arriba = abajo = ini + cols + 1;
      return p;
    }
    function reservarMitad(cols) {
      if (cols > 61) throw new Error('Grupo demasiado ancho');
      let mitad = arriba <= abajo ? 'U' : 'L';
      let ini = mitad === 'U' ? arriba : abajo;
      if (ini + cols - 1 > 62) {
        mitad = mitad === 'U' ? 'L' : 'U'; ini = mitad === 'U' ? arriba : abajo;
        if (ini + cols - 1 > 62) { nuevoTablero(); mitad = 'U'; ini = 2; }
      }
      if (mitad === 'U') arriba = ini + cols + 1; else abajo = ini + cols + 1;
      return { mitad, ini, board: b.id };
    }
    function colocarLinea(tipo, rol, props) {
      const n = S.TIPOS[tipo].patas;
      const r = reservarMitad(n);
      const p = { id: nid('p'), type: tipo, rol, at: { board: r.board, row: r.mitad === 'U' ? 'c' : 'h', col: r.ini, flip: false }, props: S.propsIniciales(tipo, props) };
      doc.parts.push(p); ocupar(p);
      return p;
    }

    // Agujero libre de una tira, empezando por la fila más lejana del chip.
    function libreEnTira(board, tira) {
      const filas = tira[0] === 'U' ? ['a', 'b', 'c', 'd', 'e'] : ['j', 'i', 'h', 'g', 'f'];
      const col = +tira.slice(1);
      for (const f of filas) { const k = geo.clave(board, f, col); if (!ocup.has(k)) { ocup.add(k); return k; } }
      throw new Error(`Sin agujeros libres en ${board}/${tira}`);
    }
    function libreEnRiel(board, riel, cerca) {
      const cols = [...geo.COLS_RIEL].sort((x, y) => Math.abs(x - cerca) - Math.abs(y - cerca));
      for (const c of cols) { const k = geo.clave(board, riel, c); if (!ocup.has(k)) { ocup.add(k); return k; } }
      throw new Error(`Riel ${riel} lleno en ${board}`);
    }
    const tiraDe = clave => { const k = geo.leerClave(clave); return { board: k.tablero, tira: geo.tira(k.fila, k.col), col: k.col, mitad: geo.mitad(k.fila) }; };
    const clavePin = (p, pin) => S.huella(p).find(h => String(h.pin) === String(pin)).clave;
    const cable = (a, bb, color, extra = {}) => doc.wires.push(Object.assign({ id: nid('w'), a, b: bb, color }, extra));
    const rielDe = (mitad, pol) => (mitad === 'U' ? 'T' : 'B') + pol;
    function aRiel(t, pol, color, extra) {
      const a = libreEnTira(t.board, t.tira);
      cable(a, libreEnRiel(t.board, rielDe(t.mitad, pol), t.col), color, extra);
    }
    function pieza2(tipo, k1, k2, props) {
      const t = S.TIPOS[tipo];
      const p = { id: nid('p'), type: tipo, leads: { [t.pines[0]]: k1, [t.pines[1]]: k2 }, props: S.propsIniciales(tipo, props) };
      doc.parts.push(p);
      return p;
    }
    const resA = (t, pol, ohm) => pieza2('res', libreEnTira(t.board, t.tira), libreEnRiel(t.board, rielDe(t.mitad, pol), t.col), { valor: ohm });
    // Posición en el mundo de una tira (para elegir la más cercana a un pin del ESP32).
    const posTira = t => { const bb = S.tablero(doc, t.board); return { x: bb.x + geo.colX(t.col), y: bb.y + geo.FILA_Y[t.mitad === 'U' ? 'a' : 'j'] }; };

    // ---------------------------------------------------------------- Colocación
    const fuente = { id: nid('p'), type: 'fuente', rol: '1:FUENTE', pos: { x: -250, y: 40 }, props: S.propsIniciales('fuente') };
    doc.parts.push(fuente);
    nuevoTablero();
    const extras = [];   // LEDs con la señal que muestran
    const enSerie = [];  // resistencias en serie hacia el ESP32, con la tira de cada lado
    const pasoDe = new Map();
    for (let paso = 2; paso <= Math.min(hasta, 7); paso++) {
      const def = dis.pasos[paso - 1];
      if (paso > 2) { arriba += 1; abajo += 1; }
      const cat = r => S.TIPOS[dis.roles.get(r).tipo].cat;
      for (const rol of def.roles.filter(r => cat(r) === 'dip')) {
        const R = dis.roles.get(rol);
        pasoDe.set(colocarDip(R.tipo, rol, R.props).id, paso);
      }
      for (const rol of def.roles.filter(r => cat(r) === 'inline')) {
        const R = dis.roles.get(rol);
        pasoDe.set(colocarLinea(R.tipo, rol, R.props).id, paso);
      }
      // Resistencias en serie hacia el ESP32, juntas en una mitad. Cada una ocupa dos columnas seguidas: la de la izquierda
      // es de la señal 74LS y la de la derecha, de la entrada del ESP32 (de ahí sale el cable al pin).
      const serie = def.revisiones.filter(r => r.tipo === 'res' && r.serie);
      let grupoSerie = null;
      if (serie.length) {
        grupoSerie = reservarMitad(2 * serie.length);
        const fila = grupoSerie.mitad === 'U' ? 'c' : 'h';
        serie.forEach((r, i) => {
          const col = grupoSerie.ini + 2 * i, k1 = geo.clave(grupoSerie.board, fila, col), k2 = geo.clave(grupoSerie.board, fila, col + 1);
          ocup.add(k1); ocup.add(k2);
          const p = pieza2('res', k1, k2, { valor: r.valor });
          pasoDe.set(p.id, paso);
          enSerie.push({ r, k1, k2, paso });
        });
        doc.secciones.push({ board: grupoSerie.board, col0: grupoSerie.ini, col1: grupoSerie.ini + 2 * serie.length - 1, lado: grupoSerie.mitad === 'U' ? 'arriba' : 'abajo', texto: 'Resistencias al ESP32', paso, detalle: true });
      }
      // El ESP32 va fuera de las protoboards: encima de la protoboard de sus resistencias (o a su izquierda si no es de la fila de arriba).
      for (const rol of def.roles.filter(r => cat(r) === 'libre' && dis.roles.get(r).tipo !== 'fuente')) {
        const R = dis.roles.get(rol), t = S.TIPOS[R.tipo];
        const tb = grupoSerie ? S.tablero(doc, grupoSerie.board) : b;
        const pos = tb.y === 0 ? { x: tb.x + (grupoSerie ? geo.colX(grupoSerie.ini) : 40) - 20, y: -t.h - 60 } : { x: -t.w - 60, y: tb.y };
        const p = { id: nid('p'), type: R.tipo, rol, pos, props: S.propsIniciales(R.tipo, R.props) };
        doc.parts.push(p);
        pasoDe.set(p.id, paso);
      }
      // LEDs: cada registro en una sola fila, del bit más alto (izquierda) al más bajo (derecha),
      // para leer el número tal como se escribe.
      const grupos = new Map();
      for (const r of def.revisiones) {
        if (r.tipo !== 'led') continue;
        const g = grupoLed(r.sig);
        if (!grupos.has(g.nombre)) grupos.set(g.nombre, []);
        grupos.get(g.nombre).push(Object.assign({ sig: r.sig }, g));
      }
      for (const [nombre, lista] of grupos) {
        lista.sort((x, y) => y.orden - x.orden);
        const res = reservarMitad(lista.length * 2);
        const fila = res.mitad === 'U' ? 'b' : 'i';
        lista.forEach((x, i) => {
          const ka = geo.clave(res.board, fila, res.ini + 2 * i), kk = geo.clave(res.board, fila, res.ini + 2 * i + 1);
          ocup.add(ka); ocup.add(kk);
          const led = pieza2('led', ka, kk, { color: dis.colorLed(x.sig), etiqueta: x.etiqueta });
          pasoDe.set(led.id, paso);
          extras.push({ led, sig: x.sig });
        });
        doc.secciones.push({ board: res.board, col0: res.ini, col1: res.ini + lista.length * 2 - 1, lado: res.mitad === 'U' ? 'arriba' : 'abajo', texto: `LEDs ${nombre}`, paso, detalle: true });
      }
    }

    // ---------------------------------------------------------------- Cableado
    const colocadas = doc.parts.filter(p => p.rol && dis.roles.has(p.rol) && p.type !== 'fuente');
    const ordenTablero = new Map(tableros.map((t, i) => [t.id, i]));
    const puntos = new Map(), bornes = new Map();
    const agregarPunto = (sig, clave, orden, paso) => {
      if (!puntos.has(sig)) puntos.set(sig, []);
      puntos.get(sig).push(Object.assign(tiraDe(clave), { orden, paso }));
    };
    for (const p of colocadas) {
      const R = dis.roles.get(p.rol);
      for (const [pin, sig] of Object.entries(R.nets)) {
        const clave = clavePin(p, pin), k = geo.leerClave(clave);
        if (k && k.agujero) agregarPunto(sig, clave, 0, pasoDe.get(p.id));
        else { if (!bornes.has(sig)) bornes.set(sig, []); bornes.get(sig).push({ clave, paso: pasoDe.get(p.id) }); }
      }
    }
    for (const { led, sig } of extras) agregarPunto(sig, led.leads.a, 1, pasoDe.get(led.id));
    for (const { r, k1, k2, paso } of enSerie) { agregarPunto(r.a, k1, 1, paso); agregarPunto(r.b, k2, 1, paso); }
    // Cables temporales de los pasos que aún no están armados.
    const temporales = dis.temporales.filter(t => hasta >= 4 && hasta <= t.hasta).map(t => t.sig);

    for (const [sig, lista] of puntos) {
      // Puntos repetidos en la misma tira ya están unidos por la protoboard.
      const unicos = [...new Map(lista.map(x => [`${x.board}/${x.tira}`, x])).values()];
      if (sig === 'VCC' || sig === 'GND') {
        for (const x of unicos) aRiel(x, sig === 'VCC' ? '+' : '-', colorSenal(sig), { sig, paso: x.paso, tipo: 'alim' });
        continue;
      }
      unicos.sort((x, y) => ordenTablero.get(x.board) - ordenTablero.get(y.board) || x.orden - y.orden || x.col - y.col);
      for (let i = 1; i < unicos.length; i++) cable(libreEnTira(unicos[i - 1].board, unicos[i - 1].tira), libreEnTira(unicos[i].board, unicos[i].tira), colorSenal(sig), { sig, paso: Math.max(unicos[i - 1].paso, unicos[i].paso), tipo: 'senal' });
      if (temporales.includes(sig)) aRiel(unicos[0], '-', COLOR.OTRO, { sig, paso: unicos[0].paso, tipo: 'senal', temporal: true });
    }
    // Pines del ESP32: un cable de cada uno a la tira más cercana de su señal (GND, al riel − más cercano).
    for (const [sig, lista] of bornes) {
      for (const bo of lista) {
        const q = S.posClave(doc, bo.clave);
        if (sig === 'GND') {
          const tb = [...tableros].sort((x, y) => Math.hypot(x.x + geo.W / 2 - q.x, x.y + geo.H / 2 - q.y) - Math.hypot(y.x + geo.W / 2 - q.x, y.y + geo.H / 2 - q.y))[0];
          const col = Math.max(1, Math.min(63, Math.round((q.x - tb.x - 25) / 10) + 1));
          cable(bo.clave, libreEnRiel(tb.id, q.y < tb.y + geo.H / 2 ? 'T-' : 'B-', col), COLOR.GND, { sig, paso: bo.paso, tipo: 'alim' });
          continue;
        }
        const destinos = puntos.get(sig) || [];
        if (!destinos.length) continue;
        const t = [...destinos].sort((x, y) => { const a = posTira(x), c = posTira(y); return Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(c.x - q.x, c.y - q.y); })[0];
        cable(bo.clave, libreEnTira(t.board, t.tira), colorSenal(sig), { sig, paso: Math.max(bo.paso, t.paso), tipo: 'senal' });
      }
    }
    // Entradas sin usar a GND.
    for (const p of colocadas) {
      const def = S.CHIPS[p.type];
      if (!def) continue;
      const nets = dis.roles.get(p.rol).nets;
      for (const pin of def.ent) if (nets[pin] === undefined) aRiel(tiraDe(clavePin(p, pin)), '-', COLOR.GND, { sig: 'GND', paso: pasoDe.get(p.id), tipo: 'alim', sinUso: true });
    }
    // Pasivos.
    const porTipo = tipo => colocadas.find(p => p.type === tipo);
    const tiraPin = (p, pin) => tiraDe(clavePin(p, pin));
    const p555 = porTipo('ne555'), pot = porTipo('pot');
    if (p555 && pot) {
      const t7 = tiraPin(p555, 7);
      pieza2('res', libreEnTira(t7.board, t7.tira), libreEnRiel(t7.board, 'T+', t7.col), { valor: 1000 });
      pieza2('res', libreEnTira(t7.board, t7.tira), libreEnTira(tiraPin(pot, 1).board, tiraPin(pot, 1).tira), { valor: 1000 });
      const t2 = tiraPin(p555, 2), t5 = tiraPin(p555, 5);
      pieza2('cap', libreEnTira(t2.board, t2.tira), libreEnRiel(t2.board, rielDe(t2.mitad, '-'), t2.col), { valor: 1e-6 });
      pieza2('cap', libreEnTira(t5.board, t5.tira), libreEnRiel(t5.board, rielDe(t5.mitad, '-'), t5.col), { valor: 1e-8 });
    }
    for (const paso of dis.pasos) {
      if (paso.n > hasta) break;
      for (const r of paso.revisiones) {
        if (r.tipo !== 'res' || r.valor !== 10000 || r.serie) continue;
        const sigMiembro = r.a === 'VCC' || r.a === 'GND' ? r.b : r.a, pol = (r.a === 'VCC' || r.b === 'VCC') ? '+' : '-';
        const pt = (puntos.get(sigMiembro) || [])[0];
        if (pt) resA(pt, pol, 10000);
      }
    }
    for (const { led } of extras) {
      const t = tiraDe(led.leads.k);
      resA(t, '-', dis.R_LED);
    }
    // Desacople: uno por chip con reloj o salida al bus, y uno cada dos chips de lógica (dis.desacople en total).
    let logica = 0;
    for (const p of colocadas) {
      if (!S.CHIPS[p.type] || dis.SIN_DESACOPLE.includes(p.type)) continue;
      const fuerte = dis.FUERTES.includes(p.type);
      if (!fuerte && (logica++ % 2)) continue;
      const col = p.at.col + 1;
      pieza2('cap', libreEnRiel(p.at.board, 'T+', col), libreEnRiel(p.at.board, 'T-', col), { valor: 1e-7 });
    }

    // Rieles: arriba con abajo en cada protoboard, cada protoboard con la siguiente y la primera con la fuente.
    // Todos llevan paso 1 (alimentación) y un número de orden para el cableado: primero la fuente, y luego,
    // protoboard por protoboard, el cable que viene de la anterior y el que une el riel de arriba con el de abajo.
    tableros.forEach((t, i) => {
      cable(libreEnRiel(t.id, 'T+', 1), libreEnRiel(t.id, 'B+', 1), COLOR.VCC, { sig: 'VCC', paso: 1, tipo: 'riel', ord: 10 + i * 10 + 2 });
      cable(libreEnRiel(t.id, 'T-', 1), libreEnRiel(t.id, 'B-', 1), COLOR.GND, { sig: 'GND', paso: 1, tipo: 'riel', ord: 10 + i * 10 + 3 });
    });
    for (let i = 1; i < tableros.length; i++) {
      const a = tableros[i - 1].id, c = tableros[i].id;
      cable(libreEnRiel(a, 'T+', 63), libreEnRiel(c, 'T+', 1), COLOR.VCC, { sig: 'VCC', paso: 1, tipo: 'riel', cadena: true, ord: 10 + i * 10 });
      cable(libreEnRiel(a, 'T-', 63), libreEnRiel(c, 'T-', 1), COLOR.GND, { sig: 'GND', paso: 1, tipo: 'riel', cadena: true, ord: 10 + i * 10 + 1 });
    }
    cable(`${fuente.id}:+`, libreEnRiel(tableros[0].id, 'T+', 1), COLOR.VCC, { sig: 'VCC', paso: 1, tipo: 'fuente', ord: 0 });
    cable(`${fuente.id}:-`, libreEnRiel(tableros[0].id, 'T-', 1), COLOR.GND, { sig: 'GND', paso: 1, tipo: 'fuente', ord: 1 });

    // Orden de cableado. Por módulo del plan; en cada módulo, primero la alimentación (de izquierda a derecha, protoboard
    // por protoboard) y luego las señales, con todos los cables de una misma señal seguidos.
    const idxTablero = k => { const x = geo.leerClave(k); return x && x.agujero ? ordenTablero.get(x.tablero) : -1; };
    const colDe = k => { const x = geo.leerClave(k); return x && x.agujero ? x.col : 0; };
    const grupo = { fuente: 0, riel: 0, alim: 1, senal: 2 };
    doc.ordenCables = [...doc.wires].sort((x, y) => (x.paso - y.paso) || (grupo[x.tipo] - grupo[y.tipo]) || (
      x.tipo === 'alim' ? (idxTablero(x.a) - idxTablero(y.a) || colDe(x.a) - colDe(y.a) || (x.sig < y.sig ? -1 : x.sig > y.sig ? 1 : 0)) :
      x.tipo === 'senal' ? x.sig.localeCompare(y.sig, 'en', { numeric: true }) : (x.ord - y.ord))).map(w => w.id);

    // Secciones: qué columnas de cada protoboard son de cada módulo.
    const rango = new Map();
    for (const p of doc.parts) {
      const paso = pasoDe.get(p.id);
      if (!paso) continue;
      for (const h of S.huella(p)) {
        const k = geo.leerClave(h.clave);
        if (!k || !k.agujero) continue;
        const id = `${k.tablero}|${paso}`;
        const r = rango.get(id) || { board: k.tablero, paso, col0: 99, col1: 0 };
        r.col0 = Math.min(r.col0, k.col); r.col1 = Math.max(r.col1, k.col);
        rango.set(id, r);
      }
    }
    const vistos = new Set();
    for (const t of tableros) {
      const aqui = [...rango.values()].filter(r => r.board === t.id).sort((a, b) => a.col0 - b.col0);
      for (const r of aqui) {
        const titulo = dis.pasos[r.paso - 1].titulo;
        doc.secciones.push({ board: t.id, col0: r.col0, col1: r.col1, lado: 'modulo', paso: r.paso, texto: `Paso ${r.paso} · ${titulo}${vistos.has(r.paso) ? ' (continúa)' : ''}` });
        vistos.add(r.paso);
      }
      const titulos = [...new Set(aqui.map(r => dis.pasos[r.paso - 1].titulo))];
      const n = tableros.indexOf(t) + 1;
      t.nombre = `Protoboard ${n}` + (titulos.length ? ` · ${titulos.join(' + ')}` : n === 1 ? ' · Alimentación' : '');
    }
    return doc;
  };
})(globalThis);
