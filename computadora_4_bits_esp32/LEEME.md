# Computadora de 4 bits con ESP32

Una computadora de 4 bits de 20 chips en **4 protoboards**. El ESP32 es solo la memoria: guarda el programa y los datos (16 posiciones de 4 bits) y los entrega. Todas las operaciones las hacen las compuertas 74LS: la suma, la resta y las operaciones lógicas, la decodificación de instrucciones, el contador de programa y los registros.

| Carpeta o archivo | Qué tiene |
|---|---|
| `simulador/` | El plan de armado en el simulador de protoboard: guía de 8 pasos, modo «Cable por cable» y la computadora ya armada. Ver [simulador/LEEME.md](simulador/LEEME.md) |
| `esp32/memoria_esp32/` | El programa del ESP32 (Arduino): `memoria_esp32.ino`, `nucleo.h`, `pines.h`, `programas.h` |
| `esp32/prueba/` | Prueba del núcleo del programa del ESP32 en la computadora, sin ESP32 |
| `diseno/netlist.json` | La netlist: cada pin de cada chip y a qué señal va, por módulo |
| `diseno/programas.json` | Los 13 programas de prueba con su resultado esperado |
| `diseno/chips.json` | Cuántos chips de cada tipo lleva cada módulo |
| `herramientas/generar-diseno.mjs` | Genera todo lo anterior y los datos del simulador desde una sola descripción |

## Cómo funciona

**Memoria.** La instrucción k ocupa dos posiciones: la 2k (el código) y la 2k + 1 (el operando). Caben 8 instrucciones. Los datos van en las posiciones que sobran o en el operando de una instrucción que no lo usa (OUT, HLT, NOP, ADD y SUB).

**El ESP32** lee el número de instrucción (PC, 3 bits), el registro A y la señal /STA. Con eso entrega a la vez, en 12 salidas:

- **OP**: el código de la instrucción (posición 2·PC), que va al IR.
- **OPR**: el operando (posición 2·PC + 1), que va al PC (destino de los saltos) y a la ALU (tabla de verdad de las lógicas).
- **DAT**: el dato de la posición que dice el operando, que va al bus por el 74LS244.

Cuando /STA baja con una instrucción STA, el ESP32 guarda A en la posición del operando, una sola vez por instrucción.

**Dos fases por instrucción.** El 74LS74 lleva la fase:

| Fase | Qué pasa |
|---|---|
| T0 · búsqueda | El ESP32 ya entrega la instrucción del PC. Al final de T0, el IR guarda el código |
| T1 · ejecución | El 74LS138 activa la señal de la instrucción. Al final de T1 cargan los registros y el PC avanza (o salta). STA escribe apenas empieza T1. HLT detiene el reloj apenas empieza su T1 |

Por eso un programa de 5 instrucciones que termina en HLT se detiene en el pulso 9. Con AUTO en 0, cada pulsación de PASO es un pulso.

**Camino de datos.**

- **Bus de 4 bits:** un 74LS244. La mitad 1 pone el resultado de la ALU (con /ALU) y la mitad 2, el dato del ESP32 (con /MEM_RD). Nunca los dos a la vez.
- **Registros:** cinco 74LS173 (IR, A, B, OUT y banderas). OUT copia A directo, sin pasar por el bus.
- **ALU:** el 74LS283 suma A y B. Las cuatro XOR del 74LS86 invierten B para restar, y IR0 entra como acarreo. Cuatro 74LS151, uno por bit, eligen el resultado: con IR1 en 1, la suma; con IR1 en 0, el bit del operando que señalan A y B. Así el operando es la tabla de verdad de la operación lógica y un chip por bit hace todas.
- **PC:** un 74LS161 cuenta de 0 a 7. En un salto carga los bits 1 a 3 del operando (la posición dividida por 2).

**Control.** El 74LS138 decodifica las instrucciones 0 a 7 solo en T1 (G1 = T1, /G2A = IR3). El resto sale de compuertas que ya hacían falta:

| Señal | Ecuación | Chip |
|---|---|---|
| /LDA … /HLT | salidas Y0 a Y6 del 74LS138 | 74LS138 |
| /ALU | NAND(IR3, T1) | 74LS00 |
| /A_LD | /LDA · /ALU | 74LS08 |
| /MEM_RD | /LDA · /LDB | 74LS08 |
| /PC_LOAD | /JMP · (/JZ + /Z guardada en el registro de banderas) | 74LS08 y 74LS32 |
| SYSCLK | reloj elegido · /HALT | 74LS08 |
| Z | NOT(R0 + R1 + R2 + R3) | 74LS32 y 74LS00 |

**Reloj.** El NE555 va de 7 Hz a 480 Hz con el potenciómetro (14 Hz a la mitad). El pulsador PASO tiene antirrebote con dos NAND del 74LS00. El interruptor AUTO elige el reloj sin compuertas: en 1, el 555; en 0, PASO.

## Instrucciones

| Código | Instrucción | Qué hace | Banderas |
|---|---|---|---|
| 0000 | LDA n | A ← memoria[n] | — |
| 0001 | LDB n | B ← memoria[n] | — |
| 0010 | STA n | memoria[n] ← A (lo guarda el ESP32) | — |
| 0011 | JMP n | salta a la posición n (par) | — |
| 0100 | JZ n | salta a la posición n (par) si Z = 1 | — |
| 0101 | OUT | OUT ← A | — |
| 0110 | HLT | detiene el reloj | — |
| 0111 | NOP | nada | — |
| 1000 | LOG f | A ← f(A, B), bit a bit; el operando f es la tabla de verdad | Z, C, N |
| 1010 | ADD | A ← A + B | Z, C, N |
| 1011 | SUB | A ← A − B | Z, C, N |

Operaciones lógicas con nombre (el ensamblador pone su tabla en el operando): AND = 1000, OR = 1110, XOR = 0110, NOT = 0101 (NOT A), NAND = 0111, NOR = 0001 y XNOR = 1001. En la tabla, el bit 0 es f(A = 0, B = 0); el bit 1, f(1, 0); el bit 2, f(0, 1), y el bit 3, f(1, 1).

C solo tiene sentido después de ADD y SUB. En SUB, C = 1 quiere decir que no hubo préstamo (A ≥ B). Los códigos sin nombre hacen lo que dicta el hardware: 1001, 1100 y 1101 dan el mismo resultado que LOG; 1110, que ADD, y 1111, que SUB.

Los programas se escriben así (el mismo texto sirve en el simulador y en el ESP32):

```
LDA 14; LDB 15; ADD; OUT; HLT; 14=5; 15=3
```

Las instrucciones van en orden desde la posición 0, separadas por «;» o por saltos de línea. Los datos se escriben «posición=valor». Los números van en decimal (0 a 15) o en binario con 0b (0b0101), y lo que sigue a «#» es un comentario.

## Programas de prueba

| N | Programa | OUT esperado | HLT en el pulso |
|---|---|---|---|
| 1 | 5 + 3 | 1000 | 9 |
| 2 | 1111 AND 0101 | 0101 | 9 |
| 3 | 1111 OR 0101 | 1111 | 9 |
| 4 | 1111 XOR 0101 | 1010 | 9 |
| 5 | JZ salta (7 − 7 = 0) | 0111 | 11 |
| 6 | JZ no salta (7 − 5 = 2) | 0010 | 13 |
| 7 | Cuenta atrás de 3 a 0 con JZ y JMP | 0000 | 27 |
| 8 | STA y LDA: guardar en memoria y volver a leer | 0110 | 11 |
| 9 | STA en el operando libre de ADD (posición 7) | 0010 | 11 |
| 10 | JMP: salto incondicional | 1010 | 7 |
| 11 | NAND, NOT y XNOR | 1101 | 13 |
| 12 | Resta negativa: 3 − 5 | 1110 | 9 |
| 13 | Acarreo y cero: 1111 + 0001 | 0000 | 9 |

El texto de cada uno está en `diseno/programas.json` y en el comando `programas` del ESP32. El número N es el de `cargar N`.

## Conexiones del ESP32

ESP32 DevKit de 30 pines, visto desde arriba, con la antena arriba. Los pines del lado izquierdo son del 1 al 15 y los del derecho, del 16 al 30, siempre de arriba abajo. Se une con cables dupont macho-hembra: la hembra en el pin del ESP32.

| Pin | Nombre | GPIO | Señal | Va a |
|---|---|---|---|---|
| 2 | VP | 36 | PC0 (entrada) | 74LVC245 pin 2 (A1) |
| 3 | VN | 39 | PC1 (entrada) | 74LVC245 pin 3 (A2) |
| 4 | D34 | 34 | PC2 (entrada) | 74LVC245 pin 4 (A3) |
| 5 | D35 | 35 | A0 (entrada) | 74LVC245 pin 5 (A4) |
| 6 | D32 | 32 | A1 (entrada) | 74LVC245 pin 6 (A5) |
| 7 | D33 | 33 | A2 (entrada) | 74LVC245 pin 7 (A6) |
| 8 | D25 | 25 | A3 (entrada) | 74LVC245 pin 8 (A7) |
| 9 | D26 | 26 | /STA (entrada) | 74LVC245 pin 9 (A8) |
| 16 | D23 | 23 | OP0 | 74LS173 IR pin 14 (1D) |
| 17 | D22 | 22 | OP1 | 74LS173 IR pin 13 (2D) |
| 20 | D21 | 21 | OP2 | 74LS173 IR pin 12 (3D) |
| 21 | D19 | 19 | OP3 | 74LS173 IR pin 11 (4D) |
| 22 | D18 | 18 | OPR0 | pin 4 (D0) de los cuatro 74LS151 |
| 23 | D5 | 5 | OPR1 | pin 3 (D1) de los 74LS151 y pin 3 (A) del 74LS161 |
| 24 | TX2 | 17 | OPR2 | pin 2 (D2) de los 74LS151 y pin 4 (B) del 74LS161 |
| 25 | RX2 | 16 | OPR3 | pin 1 (D3) de los 74LS151 y pin 5 (C) del 74LS161 |
| 26 | D4 | 4 | DAT0 | 74LS244 pin 11 (2A1) |
| 10 | D27 | 27 | DAT1 | 74LS244 pin 13 (2A2) |
| 11 | D14 | 14 | DAT2 | 74LS244 pin 15 (2A3) |
| 13 | D13 | 13 | DAT3 | 74LS244 pin 17 (2A4) |
| 14 | GND | — | GND | riel − de la protoboard |
| 30 | 3V3 | — | 3.3 V | 74LVC245 pin 20 (VCC) |

No se usan EN, D12, VIN, TX0, RX0, D2, D15 ni el GND del pin 29. Quedan libres a propósito GPIO 0, 2, 12 y 15, que el ESP32 lee al arrancar (con GPIO 12 en 1, por ejemplo, no arranca).

**74LVC245** (hacia el ESP32): pin 1 (DIR) y pin 19 (/OE) a GND, así pasa de B a A. Pin 10 a GND y pin 20 (VCC) al 3V3 del ESP32. Por el lado B le llegan, del pin 18 al 11: PC0, PC1 y PC2 (del 74LS161), A0 a A3 (del registro A) y /STA (pin 13 del 74LS138).

## Alimentación

- **Protoboards:** fuente de laboratorio en 5.0 V. El consumo estimado es de unos 0.25 A con valores típicos de datasheet; un límite de 0.5 A deja margen. Cada protoboard se une a la anterior por los rieles. Llevan 14 condensadores de desacople de 100 nF: uno por cada chip con reloj o con salida al bus y uno cada dos chips de lógica.
- **ESP32:** por el USB de la computadora. Solo su GND (pin 14) se une a la GND del circuito. No uses VIN con el USB conectado: tendría dos alimentaciones a la vez.
- **74LVC245:** con el 3V3 del ESP32, nunca con el +5 V. Sus entradas aguantan 5 V y sus salidas dan 3.3 V. Las entradas del ESP32 aguantan 3.6 V como máximo y una salida 74LS en 1 puede dar más, así que ninguna salida 74LS va directo al ESP32.
- **Salidas del ESP32:** van directo a las entradas 74LS. Una entrada 74LS lee 1 desde 2 V, así que los 3.3 V del ESP32 alcanzan.

## Materiales

| Pieza | Cantidad |
|---|---|
| 74LS00, 74LS08, 74LS32, 74LS86, 74LS74, 74LS138, 74LS161, 74LS244, 74LS283 | 1 de cada uno |
| 74LS151 | 4 |
| 74LS173 | 5 |
| NE555 | 1 |
| 74LVC245 en DIP-20 (por ejemplo SN74LVC245AN) | 1 |
| ESP32 DevKit de 30 pines con módulo ESP32-WROOM-32 | 1 |
| LEDs: 13 rojos, 7 verdes, 4 amarillos, 3 azules y 1 blanco | 28 |
| Resistencias de 1 kΩ (28 de LEDs y 2 del 555) | 30 |
| Resistencias de 10 kΩ (pull-ups de PASO y RESET) | 3 |
| Condensadores de 100 nF (desacople) | 14 |
| Condensador de 1 µF (reloj del 555) | 1 |
| Condensador de 10 nF (pin 5 del 555) | 1 |
| Potenciómetro de 100 kΩ | 1 |
| Interruptor deslizante de 3 patas (AUTO) | 1 |
| Pulsador conmutado SPDT de 3 patas (PASO) | 1 |
| Pulsador de 2 patas (RESET) | 1 |
| Protoboards de 830 puntos | 4 |
| Cables dupont macho-hembra de 10 o 20 cm (ESP32) | 22 |
| Cables para protoboard | 265 |
| Fuente de laboratorio de 5 V y cable USB para el ESP32 | 1 de cada uno |

En total son 287 cables: 201 dentro de cada protoboard, 62 entre protoboards, 2 de la fuente y 22 del ESP32.

## Armado

Abre `simulador/index.html` (doble clic; no necesita internet). La guía sigue 8 pasos, y cada uno trae su prueba:

1. Alimentación: la fuente y los rieles.
2. Reloj, fase y reset: NE555, antirrebote, AUTO, el 74LS74 y el 74LS08.
3. Contador de programa: 74LS161.
4. ESP32 (memoria) y bus: el ESP32, el 74LVC245 y el 74LS244. Para probarlo, carga el Programa 1: el bus muestra 0101 con el PC en 000 y 0011 con el PC en 001. En este paso van dos cables temporales a GND (IR3 y /LDA), que se quitan al armar el paso 5. La guía los explica.
5. Registros: IR, A, B y OUT.
6. Unidad de control: 74LS138.
7. ALU y banderas: 74LS86, 74LS283, los cuatro 74LS151, el 74LS32 y el registro de banderas.
8. Programas.

El modo «Cable por cable» de la guía da los 287 cables de uno en uno, con el agujero de cada extremo. Sus recorridos por protoboard dan los cables entre protoboards y hacia el ESP32 sin repetir ninguno.

## Cargar programas en el ESP32

1. En el Arduino IDE, instala el paquete «esp32» de Espressif (Gestor de placas) y elige la placa «ESP32 Dev Module».
2. Abre `esp32/memoria_esp32/memoria_esp32.ino` y súbelo. Los otros tres archivos de la carpeta se incluyen solos.
3. Abre el monitor serie a 115200 baudios, con el fin de línea en «Nueva línea».
4. Pon AUTO en 0, escribe `cargar 1` y pulsa RESET en la protoboard. Avanza con PASO (dos pulsaciones por instrucción) o pon AUTO en 1.

| Comando | Qué hace |
|---|---|
| `ayuda` | Lista los comandos |
| `programas` | Lista los 13 programas de prueba con su texto y su resultado esperado |
| `cargar N` | Carga el programa de prueba N (1 a 13). También sirve el nombre: `cargar P1_SUMA` |
| `asm TEXTO` | Ensambla y carga un programa: `asm LDA 14; LDB 15; ADD; OUT; HLT; 14=5; 15=3` |
| `mem` | Muestra las 16 posiciones, marca la instrucción del PC y dice lo que lee de la protoboard (PC, A y /STA) |
| `poner P V` | Pone el valor V en la posición P: `poner 15 3` o `poner 15 0b0011` |
| `borrar` | Pone toda la memoria en 0 |
| `traza` | Muestra cada instrucción que pide el PC y cada STA. Otra vez `traza` la apaga. Úsala con el reloj lento o con PASO |

Lo que cargas queda guardado en la flash del ESP32 y sigue ahí al desenchufarlo. Lo que guarda STA no se escribe en la flash: al reiniciar el ESP32, vuelve el último programa cargado.

`mem` sirve también para revisar el cableado. Con AUTO en 0, pulsa PASO: el PC que lee el ESP32 debe seguir a los LEDs del PC, y A, a los LEDs de A.

## Verificación

```bash
node computadora_4_bits_esp32/herramientas/generar-diseno.mjs        # netlist, datos del simulador y archivos del ESP32
node computadora_4_bits_esp32/simulador/pruebas/prueba-nucleo.js     # armado, guía y los 13 programas en los chips simulados
node computadora_4_bits_esp32/simulador/pruebas/prueba-navegador.mjs # la interfaz en Brave o Chrome sin ventana
cd computadora_4_bits_esp32/esp32/prueba && g++ -std=c++11 -Wall -Wextra -o prueba_nucleo prueba_nucleo.cpp && ./prueba_nucleo
```

- **El generador** revisa la netlist: cada entrada tiene quién la maneje y ninguna señal tiene dos salidas. Además calcula el resultado de cada programa con un modelo de referencia (`simulador/js/nucleo/emulador.js`).
- **`prueba-nucleo.js`** arma la computadora paso a paso en el simulador y revisa que la guía la marque completa. Corre los 13 programas con el reloj del 555 y pulso a pulso con PASO (con rebotes), y compara cada pulso con el modelo.
- **`prueba_nucleo.cpp`** compila el núcleo del programa del ESP32 en la computadora. Exige que su ensamblador dé lo mismo que el del simulador (palabras y mensajes de error) y corre los 13 programas en un modelo de la CPU que solo ve lo que entrega el ESP32. También prueba STA y los comandos del monitor serie.

El programa del ESP32 no se probó en una placa real. Antes de armar todo, conviene subirlo y probar `programas`, `cargar 1` y `mem` con el ESP32 solo.

## Limitaciones

- No hay bandera V (desborde con signo): haría falta otro 74LS86.
- RESET solo pone en 0 el PC, la fase y HLT. A, B, OUT, el IR y las banderas arrancan con valores al azar, como los chips reales.
- El ESP32 tarda cerca de un segundo en arrancar. Mientras tanto sus salidas quedan al aire y la CPU puede avanzar al azar: pulsa RESET después de enchufarlo o de subir el programa.
- Mueve AUTO con calma y pulsa RESET si el programa ya corría: al deslizarlo, el contacto queda un instante al aire y puede colarse un pulso de reloj.
- Caben 8 instrucciones, y los destinos de JMP y JZ deben ser posiciones pares.
- Con un módulo ESP32-WROVER no sirve: ahí GPIO16 y GPIO17 son de la PSRAM. Hace falta un ESP32-WROOM-32.
- Si no consigues el 74LVC245, sirven dos CD4050 alimentados con el 3V3 del ESP32 (sus entradas también aguantan 5 V). Esa variante no está en la netlist ni en el simulador.
