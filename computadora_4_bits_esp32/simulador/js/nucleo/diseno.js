// El diseño esperado de la computadora de 4 bits con ESP32: qué piezas lleva cada paso y a qué señal va cada pin.
// Todo sale de la netlist generada (datos.js); aquí van los textos de la guía.
(function (G) {
  'use strict';
  const S = G.SIM4E;
  const roles = new Map();
  const pasos = [];

  const PASOS = [
    {
      n: 1, titulo: 'Alimentación',
      desc: 'Coloca la fuente de laboratorio y una protoboard. Une el borne + de la fuente al riel rojo (+) y el borne − al riel azul (−). Une también los rieles de arriba con los de abajo: rojo con rojo y azul con azul. Cada protoboard que agregues después se une a la anterior de la misma forma. En la fuente, ajusta 5.0 V y enciéndela.',
      prueba: 'Con la punta lógica (tecla P), toca un agujero de cada riel. El riel + debe marcar 5 V y el riel −, 0 V.',
      notas: ['En esta protoboard el riel + de arriba es el interior (junto a la fila a) y el riel − de abajo es el interior (junto a la fila j). Así VCC (arriba a la izquierda de cada chip) y GND (abajo a la derecha) quedan a un cable corto.']
    },
    {
      n: 2, titulo: 'Reloj, fase y reset',
      desc: 'El NE555 da el reloj automático; el potenciómetro cambia su velocidad. Dos compuertas del 74LS00 forman el antirrebote (latch SR) del pulsador PASO. El interruptor AUTO elige, sin compuertas, de dónde sale el reloj: en 1, del 555; en 0, de PASO. Una AND del 74LS08 deja pasar ese reloj (SYSCLK) mientras no se haya ejecutado HLT. El 74LS74 tiene dos flip-flops: uno lleva la fase (T0, búsqueda; T1, ejecución) y cambia en cada pulso; el otro es la bandera HLT, que detiene el reloj. RESET pone la fase en T0 y apaga HLT.',
      prueba: 'Pulsa RESET: el LED HLT se apaga (al encender, los flip-flops arrancan al azar). Pon AUTO en 1: el LED T1 parpadea y el potenciómetro cambia la velocidad. Pon AUTO en 0: cada pulsación de PASO cambia el LED T1 una sola vez, aunque el pulsador rebote.',
      notas: [
        'Las otras compuertas del 74LS00 y del 74LS08 son de pasos siguientes. Mientras tanto sus entradas quedan al aire y se leen como 1.',
        'Mueve AUTO con calma y pulsa RESET si el programa ya estaba corriendo: al deslizarlo, el contacto queda un instante al aire y puede colarse un pulso de reloj.'
      ]
    },
    {
      n: 3, titulo: 'Contador de programa (PC)',
      desc: 'Un 74LS161 cuenta las instrucciones de 0 a 7 con QA a QC. Avanza al final de cada fase T1 (ENP y ENT van a T1), vuelve a 0 con RESET y, en un salto, carga el destino con /LOAD en 0. Como cada instrucción ocupa dos posiciones de memoria, el destino entra sin su bit 0: los bits 1 a 3 del operando van a las entradas A, B y C.',
      prueba: 'Con AUTO en 0, pulsa PASO: los LEDs del PC avanzan una vez cada dos pulsaciones (cada instrucción tiene las fases T0 y T1). RESET los vuelve a 000.',
      notas: ['/LOAD (pin 9) lo maneja el 74LS08, que con sus entradas al aire da 1: el PC cuenta y no salta.']
    },
    {
      n: 4, titulo: 'ESP32 (memoria) y bus',
      desc: 'El ESP32 es la memoria: guarda el programa y los datos en 16 posiciones de 4 bits. Con el número de instrucción que le da el PC entrega a la vez el código (al IR), el operando (al PC y a la ALU) y el dato de la posición que dice el operando (al bus). Va fuera de las protoboards, alimentado por el USB de la computadora; solo su GND se une a la GND del circuito. Sus entradas aguantan 3.6 V como máximo y una salida 74LS en 1 puede dar un poco más, por eso el PC, el registro A y /STA le llegan cada uno por una resistencia de 10 kΩ en serie. Sus salidas, de 3.3 V, van directo a los 74LS, que las leen como 1. El 74LS157 elige qué va al bus: con /MEM_RD en 0 (LDA y LDB), el dato del ESP32; si no, el resultado de la ALU.',
      prueba: 'Carga el Programa 1 en el ESP32 (botón de abajo; en la protoboard real, «cargar 1» en el monitor serie). Los LEDs del bus muestran el dato al que apunta la instrucción del PC: 0101 con el PC en 000 (LDA 14) y 0011 con el PC en 001 (LDB 15).',
      programa: 'P1_SUMA',
      notas: [
        'Cable temporal: une a GND /LDA (pines 4 y 9 del 74LS08). Así /MEM_RD queda en 0 y el 74LS157 pone en el bus el dato del ESP32. Quítalo al armar el paso 5.',
        'Cada resistencia de 10 kΩ va en serie: de una tira con la señal (PC0, PC1, PC2, A0 a A3 o /STA) a una tira libre, y de esa tira sale el cable al pin del ESP32. No van a GND ni a +5 V.',
        'Enchufa el USB del ESP32 antes de encender la fuente y apaga la fuente antes de desenchufarlo. Sin USB, las salidas 74LS alimentarían un poco el ESP32 a través de las resistencias.',
        'Con el ESP32 conectado por USB no uses su pin VIN: tendría dos alimentaciones a la vez.'
      ]
    },
    {
      n: 5, titulo: 'Registros',
      desc: 'IR, A, B y OUT son 74LS377, los registros de 8 bits de la computadora de 8 bits; aquí se usan 4 de sus bits: entradas en los pines 3, 4, 7 y 8, y salidas en los pines 2, 5, 6 y 9. Cargan con el flanco de subida de SYSCLK (pin 11) cuando /E (pin 1) vale 0. Las entradas de los otros cuatro bits (pines 13, 14, 17 y 18) van a GND. El IR guarda el código de la instrucción al final de T0 (su /E va a T1). A y B cargan del bus; OUT copia A directo, sin pasar por el bus. El 74LS377 no se borra con RESET: al encender tiene valores al azar, como los chips reales.',
      prueba: 'Con el Programa 1 cargado, pulsa RESET y luego PASO. En cada fase T1 los LEDs del IR muestran el código de la instrucción: 0000 (LDA), 0001 (LDB), 1010 (ADD), 0101 (OUT) y 0110 (HLT). A, B y OUT todavía no cargan lo que deben: faltan la unidad de control (paso 6) y la ALU (paso 7).',
      notas: ['Quita el cable temporal del paso 4.']
    },
    {
      n: 6, titulo: 'Unidad de control',
      desc: 'El 74LS138 decodifica las instrucciones 0 a 7 (LDA, LDB, STA, JMP, JZ, OUT, HLT y NOP) solo durante la fase T1: G1 va a T1 y /G2A a IR3. Las instrucciones de la ALU (IR3 en 1) las reconoce una NAND del 74LS00 (/ALU). Con las compuertas que ya pusiste salen las demás señales: /A_LD = /LDA · /ALU, /MEM_RD = /LDA · /LDB y /PC_LOAD = /JMP · (/JZ + /Z).',
      prueba: 'Carga el Programa 1, pulsa RESET y ejecútalo con PASO. Después de LDA, A muestra 0101; después de LDB, B muestra 0011; en HLT el reloj se detiene y se enciende el LED HLT. ADD todavía da un resultado equivocado: la ALU se arma en el paso 7.',
      programa: 'P1_SUMA',
      notas: [
        'Señales en la fase T1. LDA: /MEM_RD y /A_LD. LDB: /MEM_RD y /LDB. STA: /STA (el ESP32 guarda A). JMP: /PC_LOAD. JZ: /PC_LOAD solo si Z = 1. OUT: /OUT. HLT: /HLT. ALU (código 1xxx): /ALU, que pone la ALU en el bus y carga A y las banderas.',
        'Las señales que empiezan con / o con n se activan con 0.'
      ]
    },
    {
      n: 7, titulo: 'ALU y banderas',
      desc: 'El 74LS283 suma A y B. Para restar, las cuatro XOR del 74LS86 invierten B y entra un 1 como acarreo: las dos cosas las da IR0. Cuatro 74LS151, uno por bit, eligen el resultado. Con IR1 en 1 (ADD y SUB) sale la suma. Con IR1 en 0 (las lógicas) sale el bit del operando que señalan A y B: el operando es la tabla de verdad de la operación (AND = 1000, OR = 1110, XOR = 0110, NOT = 0101…). Así, un chip por bit hace todas las operaciones lógicas. El 74LS32 detecta el cero y arma /JZ + /Z; una NAND del 74LS00 da Z. Otro 74LS377 guarda las banderas Z, C y N, y /Z para JZ, en cada instrucción de la ALU.',
      prueba: 'Programa 1: 5 + 3. OUT termina en 1000 y HLT detiene el reloj en el pulso 9. Se enciende N (el bit 3 está en 1); Z y C quedan apagados.',
      programa: 'P1_SUMA',
      notas: [
        'C solo tiene sentido después de ADD y SUB. En SUB, C = 1 significa que no hubo préstamo (A ≥ B).',
        'No hay bandera V (overflow con signo): necesitaría otro 74LS86.'
      ]
    },
    {
      n: 8, titulo: 'Programas',
      desc: 'Carga un programa en el ESP32 y ejecútalo. Cada instrucción ocupa dos posiciones de memoria: el código y el operando. En la protoboard real el programa se carga desde el monitor serie (115200 baudios) con «cargar N» o con «asm» y el programa escrito; aquí, con los botones.',
      prueba: 'Cada programa de la lista termina con el OUT esperado. Para ir instrucción por instrucción: AUTO en 0 y dos pulsaciones de PASO por instrucción (fases T0 y T1).',
      notas: []
    }
  ];

  function agregarRol(r) {
    r.paso = r.paso || 1;
    r.nombre = r.nombre || r.label;
    roles.set(r.id, r);
    pasos[r.paso - 1].roles.push(r.id);
  }
  PASOS.forEach(p => pasos.push(Object.assign({ roles: [], revisiones: [] }, p)));
  const rev = (paso, r) => pasos[paso - 1].revisiones.push(r);

  agregarRol({ id: '1:FUENTE', tipo: 'fuente', label: 'Fuente de laboratorio', paso: 1, nets: { '+': 'VCC', '-': 'GND' } });
  rev(1, { tipo: 'rieles' });
  rev(1, { tipo: 'fuente' });
  for (const m of S.NETLIST.modulos) {
    for (const ch of m.chips) agregarRol({ id: `${m.paso}:${ch.label}`, tipo: ch.type, label: ch.label, paso: m.paso, nets: Object.assign({}, ch.nets) });
    for (const pz of m.piezas) agregarRol({ id: `${m.paso}:${pz.label}`, tipo: pz.type, label: pz.label, paso: m.paso, nets: Object.assign({}, pz.nets), props: pz.props });
    for (const ps of m.pasivos) rev(m.paso, { tipo: ps.tipo, a: ps.a, b: ps.b, valor: ps.valor, desc: ps.desc, serie: !!ps.serie });
    for (const s of m.leds) rev(m.paso, { tipo: 'led', sig: s });
  }
  rev(8, { tipo: 'desacople' });

  // Cables temporales permitidos mientras el paso que maneja la señal no esté armado (ver las notas del paso 4).
  const temporales = [
    { sig: 'nLDA', con: 'GND', hasta: 4 }
  ];

  // Miembros de cada señal en el diseño completo.
  const miembros = new Map();
  for (const r of roles.values()) for (const [pin, sig] of Object.entries(r.nets)) {
    if (!miembros.has(sig)) miembros.set(sig, []);
    miembros.get(sig).push({ rol: r.id, pin });
  }

  const COLOR_LED = { BUS: 'amarillo', IR: 'verde', A: 'rojo', B: 'rojo', OUT: 'rojo', PC: 'azul', T: 'blanco', HALT: 'rojo', Zf: 'verde', Cf: 'verde', Nf: 'verde' };
  const colorLed = sig => COLOR_LED[sig] || COLOR_LED[sig.replace(/\d+$/, '')] || 'rojo';

  // Resistencia en serie con cada LED: 330 Ω, las mismas de la computadora de 8 bits (unos 4 mA por LED).
  const R_LED = 330;

  // Condensadores de desacople de 100 nF: uno por chip con reloj o salida al bus y uno cada dos chips de lógica.
  // El ESP32 no va en la cuenta: no toma su alimentación del riel de +5 V.
  const FUERTES = ['74161', '74377', '74157', '7474', 'ne555'];
  const SIN_DESACOPLE = ['esp32', '74lvc245'];
  let fuertes = 0, logica = 0;
  for (const r of roles.values()) {
    if (!S.CHIPS[r.tipo] || SIN_DESACOPLE.includes(r.tipo)) continue;
    if (FUERTES.includes(r.tipo)) fuertes++; else logica++;
  }
  const desacople = fuertes + Math.ceil(logica / 2);

  S.diseno = { roles, pasos, miembros, temporales, colorLed, R_LED, FUERTES, SIN_DESACOPLE, desacople, CPU: S.CPU_ROLES };
})(globalThis);
