// El diseño esperado de la computadora de 4 bits: qué piezas lleva cada paso y a qué señal va cada pin.
// Los chips salen de la netlist generada (datos.js). Los interruptores, LEDs y pasivos se añaden aquí.
(function (G) {
  'use strict';
  const S = G.SIM4;
  const roles = new Map();
  const pasos = [];

  const PASOS = [
    {
      n: 1, titulo: 'Alimentación',
      desc: 'Coloca la fuente de laboratorio y una protoboard. Une el borne + de la fuente al riel rojo (+) y el borne − al riel azul (−). Une también los rieles de arriba con los de abajo: rojo con rojo y azul con azul. En la fuente, ajusta 5.0 V y enciéndela.',
      prueba: 'Con la punta lógica (tecla P), toca un agujero de cada riel. El riel + debe marcar 5 V y el riel −, 0 V.',
      notas: ['En esta protoboard el riel + de arriba es el interior (junto a la fila a) y el riel − de abajo es el interior (junto a la fila j). Así VCC (arriba a la izquierda de cada chip) y GND (abajo a la derecha) quedan a un cable corto.']
    },
    {
      n: 2, titulo: 'Reloj y reset',
      desc: 'El NE555 genera el reloj automático; el potenciómetro cambia su velocidad. Un solo 74LS00 hace los dos antirrebotes (latch SR): uno para el pulsador PASO y otro para ESCRIBIR. El interruptor AUTO elige entre el 555 y PASO. PROG elige quién da el reloj del sistema (SYSCLK): con PROG en 1 lo da ESCRIBIR, para grabar la memoria; con PROG en 0, el reloj elegido con AUTO. RESET y PROG forman el reset general, que borra todos los registros. El 74LS74 detiene el reloj con la instrucción HLT.',
      prueba: 'Pon PROG en 0 y AUTO en 1: el LED de prueba en CLK555 o SYSCLK parpadea, y el potenciómetro cambia la velocidad. Pon AUTO en 0: cada pulsación de PASO da un solo pulso en SYSCLK, aunque el pulsador rebote.',
      notas: [
        'El interruptor PROG se coloca en este paso porque el reset general (compuerta nRST_TOTAL) y el reloj del sistema lo usan.',
        'HALT_D (pin 2 del 74LS74) lo maneja el paso 7. Mientras tanto queda flotante, se lee como 1 y detiene el reloj tras el primer pulso con PROG en 0. Para probar los pasos 2 a 6 con PROG en 0, une ese pin a GND con un cable temporal y quítalo en el paso 7.',
        'Mueve PROG solo con AUTO en 0 y sin pulsar nada. Así el cambio de PROG no produce un pulso de reloj suelto.'
      ]
    },
    {
      n: 3, titulo: 'Contador de programa (PC)',
      desc: 'Un 74LS161 cuenta de 0 a 15 con QA a QD: es la dirección de la siguiente posición de memoria que se lee. Avanza con ENP y ENT en 1 (fases T1 y T3), carga el valor del MAR con /LOAD en 0 (JMP y JZ) y vuelve a 0 con /CLR.',
      prueba: 'Con PROG en 0 y el reloj en marcha, los LEDs PC0 a PC3 cuentan de 0 a 15. ENP, ENT y /LOAD aún están flotantes y se leen como 1: el contador avanza en cada pulso y no carga.',
      notas: []
    },
    {
      n: 4, titulo: 'Registros y bus',
      desc: 'Los registros MAR, IR, A, B, OUT y MDR son 74LS173 de 4 bits: cargan con el flanco de subida de SYSCLK cuando /G1 vale 0, y se borran con el reset (CLR en 1). Sus salidas quedan siempre activas (M y N a GND). Un 74LS157 elige qué entra al MAR: el PC (fases T0 y T2) o el bus (fase T3, el operando). Los tres 74LS245 ponen en el bus los interruptores de datos, el registro A o la ALU; de cada uno se usan 4 de sus 8 canales. Nunca deben estar dos activos a la vez.',
      prueba: 'Con PROG en 1, el valor de los interruptores de datos aparece en los LEDs del bus y todos los registros quedan en 0000 (el reset los borra). Para probar que un registro carga: pon PROG en 0, une con cables temporales BUS0 y BUS2 a +5 V y BUS1 y BUS3 a GND (con PROG en 0 nadie más maneja el bus), une el pin 9 (/G1) del registro a GND y pulsa PASO. Sus LEDs deben mostrar 0101; RESET los vuelve a 0000. Quita los cables temporales al terminar.',
      notas: ['En cada 74LS245 los pines 6 a 9 (A5 a A8) van a GND y los pines 11 a 14 (B5 a B8) quedan sin conectar.']
    },
    {
      n: 5, titulo: 'Memoria',
      desc: 'Dieciséis 74LS173 son las 16 posiciones de memoria de 4 bits. Un 74LS157 elige la dirección: el MAR o los interruptores de dirección. Dos 74LS138 decodifican los bits ADDR0 a ADDR2: uno elige qué celda se lee (pines M) y el otro cuál se escribe (pines /G1). El bit ADDR3 elige la mitad: va a los pines N y /G2 de las celdas 0 a 7, e invertido (nADDR3) a las celdas 8 a 15. Todas las celdas usan el mismo reloj SYSCLK.',
      prueba: 'Con PROG en 1, pon una dirección y un dato y pulsa ESCRIBIR: la celda se escribe al presionar el pulsador. En el simulador, selecciona la celda para ver su contenido en el panel Pieza. En la protoboard puedes leer la celda 0: pon PROG en 0 (el MAR queda en 0000) y pasa el cable temporal de MEM_RD de GND a +5 V; los LEDs del bus muestran la celda 0. Después vuelve a llevar ese cable a GND. Las demás celdas se comprueban en el paso 8.',
      notas: ['MEM_RD (pin 6 del 74LS138 de lectura) lo maneja el paso 7. Mientras está flotante se lee como 1 y la memoria pone su dato en el bus junto con los interruptores (conflicto). Para programar antes del paso 7, une ese pin a GND con un cable temporal.']
    },
    {
      n: 6, titulo: 'ALU y banderas',
      desc: 'El 74LS283 suma; para restar, cuatro XOR invierten B y entra un 1 como acarreo. Las compuertas hacen AND, OR, XOR y NOT. Cuatro 74LS151, uno por bit, eligen el resultado con IR0 a IR2. SHL y SHR son solo cableado. Un 74LS173 guarda las banderas Z (cero), C (acarreo), N (negativo) y V (overflow). C y V solo valen en ADD y SUB; en las demás operaciones quedan en 0.',
      prueba: 'Selecciona los chips para ver sus entradas y salidas en vivo. La comprobación completa de la ALU se hace con los programas del paso 8.',
      notas: []
    },
    {
      n: 7, titulo: 'Unidad de control',
      desc: 'Un 74LS161 cuenta las fases T0 a T4: al llegar a T4, su /LOAD (pin 9) carga 0 y vuelve a T0. Un 74LS138 decodifica las fases y otro, las instrucciones 8 a 14 (LDA a HLT). Las compuertas generan las señales de control. Quita los cables temporales de HALT_D y MEM_RD.',
      prueba: 'Graba la memoria con ceros (así ninguna instrucción es HLT), pon PROG en 0 y pulsa PASO: los LEDs PH0 a PH2 cuentan 1, 2, 3, 4, 0, 1… Comprueba con la punta lógica que las señales de control se activan en la fase que dicen las notas.',
      notas: [
        'T0: /MAR_LD en 0 (el MAR copia el PC).',
        'T1: MEM_RD en 1, nT1 en 0 (el IR carga el código) y PC_INC en 1.',
        'T2: /MAR_LD en 0 (el MAR copia el PC, que ya apunta al operando).',
        'T3: MEM_RD en 1, MAR_SEL en 1 y /MAR_LD en 0 (el MAR carga el operando del bus) y PC_INC en 1.',
        'T4 según la instrucción. LDA: MEM_RD y /A_LD. LDB: MEM_RD y /B_LD. STA: /A_OUT y /MEM_WE. JMP: /PC_LOAD. JZ: /PC_LOAD solo si Z = 1. OUT: /A_OUT y /OUT_LD. HLT: HLT_SET. ADD a SHR: /ALU_OUT y /A_LD (y se cargan las banderas).',
        'Las señales que empiezan con / o con n se activan con 0.'
      ]
    },
    {
      n: 8, titulo: 'Programas',
      desc: 'Carga un programa en la memoria con los interruptores y ejecútalo. Cada instrucción ocupa dos posiciones: el código y el operando. El panel de programas lo hace por ti moviendo los interruptores y el pulsador ESCRIBIR, igual que lo harías a mano.',
      prueba: 'Programa 1: 5 + 3. Con PROG en 0 y el reloj en marcha, OUT termina en 1000 y el reloj se detiene (HLT) en el pulso 24.',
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

  // Chips de la netlist (incluidas las 16 celdas de memoria).
  for (const m of S.NETLIST.modulos) {
    const paso = +/PASO (\d)/.exec(m.modulo)[1];
    for (const ch of m.chips) {
      const def = S.CHIPS[ch.type];
      const nets = Object.assign({}, ch.nets);
      nets[def.vcc] = 'VCC';
      nets[def.gnd] = 'GND';
      const nombre = ch.label.includes('compuertas') ? `${ch.label} (paso ${paso})` : ch.label;
      agregarRol({ id: `${paso}:${ch.label}`, tipo: ch.type, label: ch.label, nombre, paso, nets });
    }
  }
  // Fuente, reloj e interruptores.
  agregarRol({ id: '1:FUENTE', tipo: 'fuente', label: 'Fuente de laboratorio', paso: 1, nets: { '+': 'VCC', '-': 'GND' } });
  agregarRol({ id: '2:NE555', tipo: 'ne555', label: 'NE555 reloj', paso: 2, nets: { 1: 'GND', 8: 'VCC', 4: 'VCC', 3: 'CLK555', 2: 'RC555', 6: 'RC555', 7: 'DIS555', 5: 'CV555' } });
  agregarRol({ id: '2:POT', tipo: 'pot', label: 'Potenciómetro velocidad', paso: 2, nets: { 1: 'POT_A', 2: 'RC555', 3: 'RC555' } });
  agregarRol({ id: '2:PASO', tipo: 'btnspdt', label: 'Pulsador PASO', paso: 2, nets: { 1: 'STEP_A', 2: 'GND', 3: 'STEP_B' } });
  agregarRol({ id: '2:RESET', tipo: 'btn2', label: 'Pulsador RESET', paso: 2, nets: { 1: 'nRESET', 2: 'GND' } });
  agregarRol({ id: '2:AUTO', tipo: 'slide', label: 'Interruptor AUTO', paso: 2, nets: { 1: 'VCC', 2: 'AUTO', 3: 'GND' } });
  agregarRol({ id: '2:PROG', tipo: 'slide', label: 'Interruptor PROG', paso: 2, nets: { 1: 'VCC', 2: 'PROG', 3: 'GND' } });
  // DIP de 4: el interruptor i une el pin i (señal) con el pin 9 − i (+5 V). Encendido = 1.
  const dip4 = pre => { const nets = {}; for (let i = 1; i <= 4; i++) { nets[i] = `${pre}${i - 1}`; nets[9 - i] = 'VCC'; } return nets; };
  agregarRol({ id: '4:DIP DATOS', tipo: 'dip4', label: 'DIP de datos (DIPD0-3)', paso: 4, nets: dip4('DIPD') });
  agregarRol({ id: '5:DIP DIRECCION', tipo: 'dip4', label: 'DIP de dirección (DIPA0-3)', paso: 5, nets: dip4('DIPA') });
  agregarRol({ id: '5:ESCRIBIR', tipo: 'btnspdt', label: 'Pulsador ESCRIBIR', paso: 5, nets: { 1: 'WR_A', 2: 'GND', 3: 'WR_B' } });

  // Revisiones de piezas sin función asignada (resistencias, condensadores, LEDs).
  const rev = (paso, r) => pasos[paso - 1].revisiones.push(r);
  rev(1, { tipo: 'rieles' });
  rev(1, { tipo: 'fuente' });
  rev(2, { tipo: 'res', a: 'VCC', b: 'DIS555', valor: 1000, desc: 'R1 del 555: 1 kΩ entre +5 V y el pin 7' });
  rev(2, { tipo: 'res', a: 'DIS555', b: 'POT_A', valor: 1000, desc: 'R2 del 555: 1 kΩ entre el pin 7 y el potenciómetro' });
  rev(2, { tipo: 'cap', a: 'RC555', b: 'GND', valor: 1e-6, desc: 'Condensador de 1 µF entre los pines 2-6 del 555 y GND' });
  rev(2, { tipo: 'cap', a: 'CV555', b: 'GND', valor: 1e-8, desc: 'Condensador de 10 nF entre el pin 5 del 555 y GND' });
  rev(2, { tipo: 'res', a: 'STEP_A', b: 'VCC', valor: 10000, desc: 'Pull-up de 10 kΩ en STEP_A (NC del pulsador PASO)' });
  rev(2, { tipo: 'res', a: 'STEP_B', b: 'VCC', valor: 10000, desc: 'Pull-up de 10 kΩ en STEP_B (NA del pulsador PASO)' });
  rev(2, { tipo: 'res', a: 'nRESET', b: 'VCC', valor: 10000, desc: 'Pull-up de 10 kΩ en nRESET' });
  for (let i = 0; i < 4; i++) rev(3, { tipo: 'led', sig: `PC${i}` });
  for (let i = 0; i < 4; i++) rev(4, { tipo: 'res', a: `DIPD${i}`, b: 'GND', valor: 10000, desc: `Pull-down de 10 kΩ en DIPD${i}` });
  for (const g of ['BUS', 'MAR', 'MDR', 'IR', 'A', 'B', 'OUT']) for (let i = 0; i < 4; i++) rev(4, { tipo: 'led', sig: `${g}${i}` });
  for (let i = 0; i < 4; i++) rev(5, { tipo: 'res', a: `DIPA${i}`, b: 'GND', valor: 10000, desc: `Pull-down de 10 kΩ en DIPA${i}` });
  rev(5, { tipo: 'res', a: 'WR_A', b: 'VCC', valor: 10000, desc: 'Pull-up de 10 kΩ en WR_A (NC del pulsador ESCRIBIR)' });
  rev(5, { tipo: 'res', a: 'WR_B', b: 'VCC', valor: 10000, desc: 'Pull-up de 10 kΩ en WR_B (NA del pulsador ESCRIBIR)' });
  for (const s of ['Zf', 'Cf', 'Nf', 'Vf']) rev(6, { tipo: 'led', sig: s });
  for (const s of ['PH0', 'PH1', 'PH2']) rev(7, { tipo: 'led', sig: s });
  rev(8, { tipo: 'desacople' });

  // Cables temporales permitidos mientras el paso que maneja la señal no esté armado.
  const temporales = [
    { sig: 'HALT_D', con: 'GND', hasta: 6 },
    { sig: 'MEM_RD', con: 'GND', hasta: 6 }
  ];

  // Miembros de cada señal en el diseño completo.
  const miembros = new Map();
  for (const r of roles.values()) for (const [pin, sig] of Object.entries(r.nets)) {
    if (!miembros.has(sig)) miembros.set(sig, []);
    miembros.get(sig).push({ rol: r.id, pin });
  }

  const COLOR_LED = { BUS: 'amarillo', MAR: 'azul', MDR: 'amarillo', IR: 'verde', A: 'rojo', B: 'rojo', OUT: 'rojo', PC: 'azul', PH: 'blanco', Zf: 'verde', Cf: 'verde', Nf: 'verde', Vf: 'verde' };
  const colorLed = sig => COLOR_LED[sig] || COLOR_LED[sig.replace(/\d+$/, '')] || 'rojo';

  // Resistencia en serie con cada LED. Con 1 kΩ pasan unos 1.5 mA: se ven bien y no cargan las salidas 74LS.
  const R_LED = 1000;

  // Condensadores de desacople de 100 nF: uno por chip con reloj o salida al bus y uno cada dos chips de lógica.
  const FUERTES = ['74161', '74173', '74245', '7474', 'ne555'];
  let fuertes = 0, logica = 0;
  for (const r of roles.values()) if (S.CHIPS[r.tipo]) { if (FUERTES.includes(r.tipo)) fuertes++; else logica++; }
  const desacople = fuertes + Math.ceil(logica / 2);

  // Rol de cada registro de la CPU, para leer su contenido.
  const CPU = {
    A: '4:74LS173 A', B: '4:74LS173 B', IR: '4:74LS173 IR', OUT: '4:74LS173 OUT', MAR: '4:74LS173 MAR', MDR: '4:74LS173 MDR',
    PC: '3:74LS161 PC', FASE: '7:74LS161 fases T0-T4', BANDERAS: '6:74LS173 BANDERAS (Z C N V)', HLT: '2:74LS74 bandera HLT'
  };
  const CELDAS = Array.from({ length: 16 }, (_, i) => `5:74LS173 celda ${i}`);

  S.diseno = { roles, pasos, miembros, temporales, colorLed, R_LED, FUERTES, desacople, CPU, CELDAS };
})(globalThis);
