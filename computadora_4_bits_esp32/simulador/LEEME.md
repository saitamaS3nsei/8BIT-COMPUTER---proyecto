# Simulador de protoboard: computadora de 4 bits con ESP32

Banco de trabajo virtual para armar la computadora de 4 bits pieza por pieza, como en la protoboard real. Es el mismo simulador de la computadora de 8 bits (mismo motor e interfaz), con este diseño y con el ESP32 como pieza. La guía de armado revisa cada conexión contra la netlist (`../diseno/netlist.json`).

## Abrir

Abre `index.html` con doble clic en Firefox, Brave o Chrome. No necesita internet ni instalar nada. Tu armado se guarda solo en el navegador; **Guardar** lo descarga como archivo y **Abrir** lo recupera.

`computadora-armada.html` abre la computadora ya armada: 4 protoboards, 110 piezas y 279 cables, lista para cargar programas. Tiene su propio guardado, así que lo que cambies ahí no toca tu armado de `index.html`.

## Qué puedes hacer

- **Colocar piezas** desde la paleta. Los chips van cruzando el canal central y R los gira 180°. Los LEDs, las resistencias y los condensadores se colocan con dos clics, uno en cada pata (en el LED, primero el ánodo).
- **Tirar cables** con la herramienta Cable (W): un clic en cada extremo. Las teclas 1 a 8 cambian el color.
- **Usar las piezas** con la herramienta Mover (V): clic en el botón de la fuente para encenderla, clic en el interruptor AUTO, botón del ratón apretado sobre un pulsador y rueda sobre la perilla del potenciómetro.
- **Medir** con la Punta lógica (P): pasa el puntero por un agujero o por un pin del ESP32. Con un clic fijas la red y se resaltan sus cables.
- **Ver los cables por partes** con el menú «Todos los cables» de la barra: los de dentro de cada protoboard (195), los que salen de su protoboard (84: 61 entre protoboards, 2 de la fuente y 21 del ESP32), los internos de una protoboard o los que van de una protoboard hacia afuera.
- **Ver los pines** de una pieza con doble clic: nombre, a qué señal debe ir y valor en vivo.
- **Deshacer y rehacer** con Ctrl+Z y Ctrl+Y.

### El ESP32

- Va **fuera de las protoboards**, como la fuente, y hay uno solo. Se coloca desde la paleta («Memoria») o con «Colocar» en el paso 4 de la guía.
- Sus 30 pines se unen con cables: un clic en el pin empieza un cable. Al pasar el puntero, el cartel dice el nombre del pin, su GPIO y a qué señal debe ir. En la placa, junto a cada pin, va su nombre y la señal: en morado las que entran al ESP32 y en verde las que salen. Un pin con cable muestra un conector del color del cable.
- Se alimenta por USB: funciona en cuanto su pin 14 (GND) se une a la GND del circuito. Sin eso, la placa dice «Sin GND común».
- La pantalla del centro muestra lo que entrega en ese momento: el PC que lee, el código, el operando, el dato y la instrucción. En la placa real no existe; ahí se ve con `mem` en el monitor serie.
- En el panel **Pieza** del ESP32 se cargan programas: los 13 de prueba o uno escrito a mano en el cuadro del ensamblador, con el mismo texto que el comando `asm` del monitor serie. Si el texto tiene un error, lo explica y no toca la memoria. Debajo está la memoria con sus 16 posiciones, qué es cada una (instrucción, operando o dato) y la instrucción del PC resaltada.
- **Cargar** hace lo mismo que harías a mano: pone AUTO en 0, escribe la memoria y pulsa RESET.
- Sus 8 entradas (PC, A y /STA) llegan por una resistencia de 10 kΩ en serie cada una. El cartel y la tabla de pines dicen de qué señal viene cada entrada, y la guía pide cada resistencia. El simulador avisa si una entrada del ESP32 queda unida directo a una salida 74LS.

## Guía de armado

La pestaña **Guía de armado** sigue los 8 pasos. En cada paso muestra las piezas que lleva (con **Colocar**), cuántos pines de cada chip están bien conectados, las resistencias, condensadores y LEDs que faltan, las conexiones que faltan (también como líneas naranjas punteadas), los cortos, las entradas sin usar y la prueba del paso. **Ver solución hasta el paso N** arma todo automáticamente para comparar; Ctrl+Z recupera tu armado.

- Los pasos 4, 6 y 7 se prueban con el Programa 1 y tienen el botón **Cargar «Programa 1: 5 + 3» en el ESP32**. El paso 7 tiene también **Ejecutar**.
- En el paso 4 va un cable temporal de /LDA a GND para probar el bus sin la unidad de control. La guía lo detecta y avisa que se quita al armar el paso 5.
- Las resistencias de A0 a A3 y de /STA se ponen en el paso 4, pero la guía las revisa cuando llega su señal: A en el paso 5 y /STA en el paso 6.
- En el paso 8 están los 13 programas de prueba, con su texto, el OUT esperado y el pulso en que se detiene. **Cargar** los pone en el ESP32 y **Ejecutar** pone AUTO en 1; si la CPU quedó detenida en HLT, antes pulsa RESET. Al terminar, cada programa marca ✓ si OUT dio lo esperado. El panel muestra el estado de la CPU (PC, fase, IR, A, B, OUT, banderas Z C N y HLT) y la memoria del ESP32.
- Para ir instrucción por instrucción: AUTO en 0 y dos pulsaciones de PASO por instrucción (fase T0, búsqueda; fase T1, ejecución).

## Modo «Cable por cable»

Arriba de la guía hay dos modos: **Por pasos (8)** y **Cable por cable**, para cablear la protoboard física con el simulador al lado. Son **280 pasos**: 1 de piezas y 279 de cables.

| Pasos | Qué se hace | Cables |
|---|---|---|
| 1 | Poner las 108 piezas en las 4 protoboards, sin cables. La fuente y el ESP32 quedan aparte | 0 |
| 2 a 17 | Alimentación: fuente y rieles | 16 |
| 18 a 51 | Reloj, fase y reset | 34 |
| 52 a 63 | Contador de programa | 12 |
| 64 a 86 | ESP32 (memoria) y bus | 23 |
| 87 a 146 | Registros | 60 |
| 147 a 163 | Unidad de control | 17 |
| 164 a 280 | ALU y banderas | 117 |

- **Cada cable** se ve opaco, con un halo ámbar y un anillo numerado en cada extremo; los anteriores, translúcidos. El panel dice su color, su señal, en qué agujero empieza y termina, a qué pines llega y el largo de corte aproximado.
- **Los cables del ESP32** dicen en qué pin van (nombre, GPIO, lado y lugar contando desde la antena) y que son dupont macho-hembra de 10 o 20 cm, con la hembra en el ESP32.
- **Moverse:** Anterior y Siguiente, flechas ← → (con Shift, de 10 en 10), Inicio y Fin, «Ir al paso» y la lista de módulos. La cámara sigue al cable; se puede desactivar.
- **Es de solo lectura:** tu armado vuelve intacto al pulsar «Por pasos». Sí puedes usar los interruptores, los pulsadores, la fuente y cargar programas.

### Recorrido de una protoboard hacia las otras

Con el menú **Recorrido**, «Protoboard N → otras» da, de uno en uno, los cables que salen de esa protoboard. Se hacen en orden, de la protoboard 1 a la 4, y ningún cable se repite: un cable entre dos protoboards va en el recorrido de la de número más bajo, y los de la fuente y el ESP32, en el de su protoboard. Dentro de cada recorrido van primero los de la fuente y el ESP32 y luego los de cada protoboard de destino.

| Protoboard | 1 | 2 | 3 | 4 | Total |
|---|---|---|---|---|---|
| Cables del recorrido | 26 | 39 | 18 | 1 | 84 |
| De ellos, al ESP32 | 3 | 17 | 0 | 1 | 21 |
| Cables hacia afuera (menú de la barra) | 26 | 50 | 39 | 30 | |

La fila de abajo cuenta todos los cables de cada protoboard hacia afuera, como los muestra el menú de la barra: ahí un cable entre dos protoboards se cuenta en las dos. La protoboard 1 incluye los 2 cables de la fuente.

## Qué simula y qué no

| Simula | Cómo |
|---|---|
| Lógica de los chips | 74LS00, 04, 08, 32, 86, 74, 138, 151, 157, 161, 283 y 377, NE555 y otros que no usa este diseño (74LS173, 244 y 245, y 74LVC245), con los mismos números de pin del datasheet |
| ESP32 | La misma lógica que el programa `memoria_esp32`: entrega código, operando y dato según el PC, y guarda A cuando /STA baja con STA (una sola vez por instrucción) |
| Alimentación | Un chip sin VCC o GND no funciona; con la alimentación invertida o más de 7 V se quema. El ESP32 no cuenta en el consumo de la fuente |
| Entradas flotantes | Se leen como 1, como en los 74LS, y aparecen como aviso |
| Buses | Dos salidas que fuerzan 0 y 1 en la misma red dan conflicto. El bus de este diseño es un multiplexor (74LS157): siempre tiene una sola salida |
| NE555 | Oscila según sus resistencias, el potenciómetro y el condensador: de 7 Hz a 480 Hz |
| Rebotes | Los pulsadores rebotan unos milisegundos; sin el antirrebote, una pulsación da varios pulsos |

| No simula | Consecuencia |
|---|---|
| Retardos reales | Todos los chips tienen el mismo retardo |
| Arranque del ESP32 | En la placa real tarda cerca de un segundo en arrancar y hay que pulsar RESET después. Aquí funciona en cuanto tiene GND |
| Monitor serie | Lo reemplaza el panel del ESP32 |
| Ruido y voltajes analógicos | Una red vale 0, 1, flotante o conflicto. Los desacoples no cambian nada, pero la guía los cuenta |

## Pruebas

```bash
node computadora_4_bits_esp32/simulador/pruebas/prueba-nucleo.js       # motor, guía y los 13 programas, sin navegador
node computadora_4_bits_esp32/simulador/pruebas/prueba-navegador.mjs   # la interfaz en Brave o Chrome sin ventana
```

**`prueba-nucleo.js`** comprueba:

- Que el armado automático de cada paso (1 a 8) queda completo según la guía y que la computadora completa no tiene avisos eléctricos.
- Que los 13 programas dan lo esperado con el reloj del 555 y pulso a pulso con PASO (con rebotes), comparando cada pulso con el modelo de referencia (`js/nucleo/emulador.js`).
- La prueba de cada paso, del 2 al 7, tal como la describe la guía.
- Que la guía detecta un cable que falta y una resistencia en serie que falta, y que el motor avisa si una entrada del ESP32 recibe 5 V directo.
- El ensamblador, el orden de cableado del modo «Cable por cable» y que del ESP32 salen 21 cables.

**`prueba-navegador.mjs`** hace clics como un usuario: enciende la fuente, tira cables, coloca el ESP32 desde la guía, le une la GND y revisa su cartel y su panel. Después carga la computadora completa y ejecuta programas desde la guía y desde el panel del ESP32, también uno escrito a mano y uno con un error. Revisa además los filtros de cables, el modo «Cable por cable» con sus recorridos, la recarga de la página y `computadora-armada.html`. Guarda capturas en `pruebas/capturas/`.

## Archivos

| Archivo | Contenido |
|---|---|
| `index.html`, `computadora-armada.html`, `css/estilos.css` | Páginas e interfaz |
| `js/nucleo/` | Motor eléctrico y lógico, chips (con el ESP32), piezas, diseño esperado, verificador, armado automático y programas. No usa el DOM |
| `js/nucleo/ensamblador.js` | El ensamblador. El del ESP32 (`../esp32/memoria_esp32/nucleo.h`) acepta el mismo texto y da los mismos errores |
| `js/nucleo/emulador.js` | Modelo de referencia de la CPU, fase por fase |
| `js/nucleo/datos.js` | Generado por `../herramientas/generar-diseno.mjs` |
| `js/ui/` | Dibujo en canvas, paneles, ratón y teclado, y el modo «Cable por cable» |

Si cambias el diseño, regenera los datos:

```bash
node computadora_4_bits_esp32/herramientas/generar-diseno.mjs
```
