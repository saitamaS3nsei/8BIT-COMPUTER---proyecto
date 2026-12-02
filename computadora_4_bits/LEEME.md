# Computadora de 4 bits

Versión de 4 bits de la computadora del proyecto, con los mismos requisitos del PDF adaptados a 4 bits. Está hecha con chips 74LS y protoboards, igual que la de 8 bits. La carpeta trae un simulador de protoboard con guía de armado paso a paso y modo «cable por cable».

Nada de esto toca la computadora de 8 bits: todo vive en `computadora_4_bits/`.

## Abrir el simulador

- `simulador/index.html`: tu propio armado, con la guía de 8 pasos. Ábrelo con doble clic en Brave, Chrome o Firefox.
- `simulador/computadora-armada.html`: la computadora ya armada (11 protoboards), lista para cargar programas.

El uso del simulador está explicado en `simulador/LEEME.md`.

## Requisitos del PDF, en 4 bits

| Requisito | Cómo se cumple |
|---|---|
| Bus de datos | 4 bits (BUS0 a BUS3) |
| Memoria | 16 posiciones de 4 bits: dieciséis 74LS173 con dos 74LS138 como decodificador (lectura) y DEMUX (escritura) |
| Direcciones | 4 bits (0 a 15) |
| PC | 74LS161 de 0 a 15, con reset (/CLR), carga (/LOAD, para JMP y JZ) y habilitación (ENP y ENT) |
| Registros | A, B, IR, OUT, MAR y MDR, todos 74LS173 de 4 bits |
| ALU | ADD, SUB, AND, OR, XOR, NOT, SHL y SHR, con banderas Z, C, N y V |
| Unidad de control | Contador de fases 74LS161, dos 74LS138 y compuertas |
| Reloj, reset y paso a paso | NE555 con potenciómetro, pulsador PASO con antirrebote, pulsador RESET |
| Programa 1 | 5 + 3 = 1000 |
| Programa 2 | A = 1111, B = 0101: AND = 0101, OR = 1111, XOR = 1010 |
| Programa 3 | JZ salta si el resultado es cero y no salta si no lo es |

En 4 bits, 1000 vale 8 sin signo y −8 con signo. Por eso, después de 5 + 3 se encienden N (el bit 3 está en 1) y V (dos positivos dieron un negativo). Es el comportamiento correcto de una ALU de 4 bits.

## Instrucciones

Cada instrucción ocupa **dos posiciones** de memoria: primero el código y después el operando, que es una dirección de 0 a 15. Las instrucciones que no usan operando también ocupan dos posiciones; su segunda posición no se usa, y puede guardar un dato.

| Código | Binario | Instrucción | Qué hace |
|---|---|---|---|
| 0 | 0000 | ADD | A ← A + B |
| 1 | 0001 | SUB | A ← A − B |
| 2 | 0010 | AND | A ← A AND B |
| 3 | 0011 | OR | A ← A OR B |
| 4 | 0100 | XOR | A ← A XOR B |
| 5 | 0101 | NOT | A ← NOT A |
| 6 | 0110 | SHL | A ← A desplazado a la izquierda (entra 0) |
| 7 | 0111 | SHR | A ← A desplazado a la derecha (entra 0) |
| 8 | 1000 | LDA n | A ← memoria[n] |
| 9 | 1001 | LDB n | B ← memoria[n] |
| 10 | 1010 | STA n | memoria[n] ← A |
| 11 | 1011 | JMP n | PC ← n |
| 12 | 1100 | JZ n | PC ← n si Z = 1 |
| 13 | 1101 | OUT | OUT ← A |
| 14 | 1110 | HLT | detiene el reloj |
| 15 | 1111 | — | no hace nada |

Las operaciones 0 a 7 actualizan las banderas. Z vale 1 si el resultado es 0, y N copia el bit 3 del resultado. C es el acarreo de la suma; en la resta vale 1 si no hubo préstamo, o sea si A ≥ B sin signo. V vale 1 si hubo overflow con signo. C y V solo valen en ADD y SUB; en las demás operaciones quedan en 0.

## Fases

Cada pulso de reloj es una fase, y cada instrucción dura 5 pulsos.

| Fase | Qué pasa | Señales activas |
|---|---|---|
| T0 | MAR ← PC | /MAR_LD |
| T1 | IR ← memoria[MAR], PC ← PC + 1 | MEM_RD, nT1 (carga del IR), PC_INC |
| T2 | MAR ← PC | /MAR_LD |
| T3 | MAR ← memoria[MAR] (el operando), PC ← PC + 1 | MEM_RD, MAR_SEL, /MAR_LD, PC_INC |
| T4 | Ejecuta la instrucción y vuelve a T0 | Según la instrucción (abajo) |

| Instrucción | Señales en T4 |
|---|---|
| ADD a SHR | /ALU_OUT, /A_LD y carga de banderas |
| LDA | MEM_RD, /A_LD |
| LDB | MEM_RD, /B_LD |
| STA | /A_OUT, /MEM_WE |
| JMP | /PC_LOAD |
| JZ | /PC_LOAD solo si Z = 1 |
| OUT | /A_OUT, /OUT_LD |
| HLT | HLT_SET: el 74LS74 detiene el reloj a mitad de T4 |

Las señales que empiezan con / o con n se activan con 0.

## Decisiones de diseño

- **74LS173 en todos los registros y en la memoria.** Es un registro de 4 bits con habilitación de carga (/G1, /G2), salida triestado (M, N) y borrado (CLR). En las celdas de memoria, las salidas van directo al bus. El patillaje y la tabla de funcionamiento están tomados del datasheet de TI (SN74LS173A).
- **El reset borra los registros.** RESET y PROG ponen en 0 los registros A, B, IR, OUT, MAR, MDR y las banderas, además del PC y la fase. Después de un reset, la computadora siempre arranca igual.
- **La memoria se escribe con el mismo reloj que los registros.** Las 16 celdas usan SYSCLK, y el DEMUX solo habilita la celda elegida. Con PROG en 1, SYSCLK lo da el pulsador ESCRIBIR, y la celda se graba al presionarlo. Con PROG en 0, STA graba al final de T4. Así no hay pulsos de escritura generados con compuertas, que eran el punto delicado de tiempos en la versión de 8 bits.
- **La mitad de la memoria la elige el bit ADDR3.** Un 74LS138 decodifica ADDR0 a ADDR2 para las 8 celdas de cada mitad. ADDR3 va a la segunda habilitación de cada 74LS173 (N y /G2), directo en las celdas 0 a 7 e invertido en las 8 a 15. Así bastan dos 74LS138 en vez de cuatro.
- **74LS245 a medias.** Cada buffer al bus usa 4 de sus 8 canales. Los pines 6 a 9 (A5 a A8) van a GND y los 11 a 14 (B5 a B8) quedan sin conectar.
- **LEDs con 1 kΩ.** Con unos 1.5 mA se ven bien y no cargan las salidas 74LS. Hay LEDs en el bus, el MAR, el MDR, el IR, A, B, OUT, el PC, las fases y las banderas (39 en total).

## Materiales

Cantidades del armado de referencia del simulador.

| Pieza | Cantidad |
|---|---|
| 74LS173 (registro de 4 bits triestado) | 23 (7 registros y 16 celdas) |
| 74LS08 (AND) | 6 |
| 74LS00 (NAND) | 5 |
| 74LS32 (OR) | 4 |
| 74LS138 (decodificador 3 a 8) | 4 |
| 74LS151 (multiplexor 8 a 1) | 4 |
| 74LS04 (NOT) | 3 |
| 74LS86 (XOR) | 3 |
| 74LS245 (buffer triestado) | 3 |
| 74LS157 (multiplexor 2 a 1, cuádruple) | 2 |
| 74LS161 (contador de 4 bits) | 2 |
| 74LS283 (sumador de 4 bits) | 1 |
| 74LS74 (flip-flop D) | 1 |
| NE555 | 1 |
| LEDs | 39 |
| Resistencias de 1 kΩ | 41 (39 de LEDs y 2 del 555) |
| Resistencias de 10 kΩ | 13 (pull-ups y pull-downs) |
| Condensadores de 100 nF | 46 (desacople) |
| Condensador de 1 µF y de 10 nF | 1 de cada uno (555) |
| Potenciómetro de 100 kΩ | 1 |
| DIP switch de 4 | 2 (datos y dirección) |
| Interruptor deslizante de 3 patas | 2 (AUTO y PROG) |
| Pulsador conmutado (SPDT) | 2 (PASO y ESCRIBIR); sirven también interruptores deslizantes de 3 patas |
| Pulsador de 2 patas | 1 (RESET) |
| Protoboards de 830 puntos | 11 |
| Cables | unos 850 |

El simulador estima un consumo típico de 0.79 A. Usa la fuente de laboratorio a 5.0 V con el límite en 1.5 a 2 A.

## Programas de prueba

Todos ponen los datos en las posiciones 14 y 15. «Pulsos» es la cantidad de pulsaciones de PASO hasta que HLT detiene el reloj.

| Programa | Instrucciones | Datos | OUT | V N C Z | Pulsos |
|---|---|---|---|---|---|
| Programa 1: 5 + 3 | LDA 14 · LDB 15 · ADD · OUT · HLT | 0101, 0011 | 1000 | 1100 | 24 |
| Programa 2: AND | LDA 14 · LDB 15 · AND · OUT · HLT | 1111, 0101 | 0101 | 0000 | 24 |
| Programa 2: OR | igual, con OR | 1111, 0101 | 1111 | 0100 | 24 |
| Programa 2: XOR | igual, con XOR | 1111, 0101 | 1010 | 0100 | 24 |
| Programa 3: JZ salta | LDA 14 · OUT · LDB 15 · SUB · JZ 12 · OUT · HLT | 0111, 0111 | 0111 | 0011 | 29 |
| Programa 3: JZ no salta | igual | 0111, 0101 | 0010 | 0010 | 34 |
| STA y LDA | LDA 14 · STA 15 · LDB 15 · ADD · OUT · HLT | 0011, 0000 | 0110 | 0000 | 29 |
| STA en la mitad baja | LDA 15 · STA 7 · LDB 7 · ADD · OUT · HLT | 15: 1001 | 0010 | 1010 | 29 |
| JMP | JMP 6 · HLT · HLT · LDA 15 · OUT · HLT | 15: 1010 | 1010 | 0000 | 19 |
| NOT, SHL y SHR | LDA 15 · NOT · SHL · SHR · OUT · HLT | 15: 0011 | 0100 | 0000 | 29 |
| Overflow: −8 + (−1) | LDA 14 · LDB 15 · ADD · OUT · HLT | 1000, 1111 | 0111 | 1010 | 24 |
| Resta negativa: 3 − 5 | igual, con SUB | 0011, 0101 | 1110 | 0100 | 24 |
| Acarreo y cero: 1111 + 0001 | igual, con ADD | 1111, 0001 | 0000 | 0011 | 24 |

En el Programa 3 se hace OUT antes de restar. Si JZ salta, se salta el segundo OUT y queda el primer valor (0111). Si no salta, OUT muestra la resta (0010).

## Cómo se comprobó

- `herramientas/generar-diseno.mjs` arma la netlist chip por chip y revisa que cada señal tenga una sola salida que la maneje y alguien que la lea. Después calcula el resultado de cada programa con un modelo de referencia (`simulador/js/nucleo/emulador.js`), que no usa chips.
- `simulador/pruebas/prueba-nucleo.js` arma la computadora en las protoboards del simulador y carga los 13 programas con los interruptores. Los ejecuta con el 555 y paso a paso, con rebotes, y compara los registros con el modelo de referencia después de **cada** pulso. También prueba RESET a mitad de un programa y las pruebas que la guía pide al final de los pasos 2, 3, 4, 5 y 7.
- `simulador/pruebas/prueba-navegador.mjs` usa la interfaz en un navegador sin ventana.

```bash
node computadora_4_bits/herramientas/generar-diseno.mjs          # netlist, programas y datos del simulador
node computadora_4_bits/simulador/pruebas/prueba-nucleo.js       # unos 30 s
node computadora_4_bits/simulador/pruebas/prueba-navegador.mjs   # necesita Brave o Chrome
```

## Lo que falta comprobar

- **Es una simulación ideal.** Todos los chips tienen el mismo retardo. No está probada en Logisim ni en una protoboard real.
- **Patillaje.** Revisa el patillaje de cada chip con su datasheet antes de cablear, sobre todo si es de otro fabricante.
- **Mueve PROG solo con AUTO en 0** y sin pulsar nada. Si cambias PROG con el 555 en marcha, puede salir un pulso de reloj suelto justo cuando la memoria deja de estar en modo escritura.
- **No mezcles familias.** Usa solo 74LS, o 74HCT si te faltan; nunca 74HC.

## Archivos

| Archivo | Contenido |
|---|---|
| `diseno/netlist.json` | Cada chip, por módulo, con la señal de cada pin |
| `diseno/programas.json` | Los 13 programas con su resultado esperado |
| `diseno/chips.json` | Cuántos chips de cada tipo lleva cada módulo |
| `herramientas/generar-diseno.mjs` | Genera los tres archivos anteriores y `simulador/js/nucleo/datos.js` |
| `simulador/` | Simulador de protoboard, guía de armado y pruebas |
