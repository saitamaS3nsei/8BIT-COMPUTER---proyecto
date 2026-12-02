# Simulador de protoboard (estilo CRUMB)

Banco de trabajo virtual para armar la computadora de 8 bits pieza por pieza, como en la protoboard real. Colocas los chips 74LS, LEDs, resistencias, interruptores y cables. Después enciendes la fuente y usas los interruptores y pulsadores. La guía de armado revisa cada conexión contra el diseño de `PLAN_CONSTRUCCION.md`.

## Abrir

Abre `simulador/index.html` con doble clic en Firefox, Brave o Chrome. No necesita internet ni instalar nada.

Tu armado se guarda solo en el navegador. Para tener una copia en archivo usa **Guardar**, y para recuperarla, **Abrir**.

Para ver la computadora ya armada, abre `simulador/computadora-armada.html`. Cada protoboard está rotulada con el módulo que lleva: su nombre lo dice, una franja de color encima marca qué columnas son de cada paso del plan, y los LEDs de cada registro están en una fila, del bit 7 (izquierda) al bit 0 (derecha), con su nombre debajo. En la guía, el «Mapa de las protoboards» las lista con sus chips. Trae las 12 protoboards con todas las piezas y cables, lista para cargar programas. Tiene su propio guardado, así que lo que cambies ahí no toca tu armado de `index.html`. Para volver a la computadora armada original, usa **Ver solución hasta el paso 8** en la guía.

## Qué puedes hacer

- **Colocar piezas** desde la paleta de la izquierda. Los chips se ponen cruzando el canal central y R los gira 180°. Los LEDs, las resistencias y los condensadores se colocan con dos clics, uno en cada pata (en el LED, primero el ánodo).
- **Tirar cables** con la herramienta Cable (W): un clic en cada extremo. Las teclas 1 a 8 cambian el color. Como en la protoboard real, cada agujero admite una sola pata o punta de cable.
- **Usar las piezas** con la herramienta Mover (V):
  - Clic en el botón de la fuente para encenderla. El voltaje se ajusta en el panel Pieza.
  - Clic en cada interruptor del DIP y en el interruptor deslizante para cambiarlos.
  - Mantén presionado el botón del ratón sobre un pulsador para pulsarlo.
  - Usa la rueda del ratón sobre la perilla del potenciómetro para girarlo.
- **Medir** con la Punta lógica (P): pasa el puntero por un agujero para ver si marca 5 V, 0 V, flotante o conflicto. Con un clic fijas la red, y todos sus agujeros y cables se resaltan.
- **Ver los cables por partes** con el menú «Todos los cables» de la barra:
  - **Dentro de cada protoboard** muestra los cables que tienen las dos puntas en la misma protoboard y oculta los que van de una protoboard a otra o a la fuente.
  - **Entre protoboards** es lo contrario: muestra solo los cables que van de una protoboard a otra o a la fuente. Son los que faltan después de cablear cada protoboard por separado. En la computadora armada son 269 (267 entre protoboards y 2 de la fuente); los 632 restantes son internos.
  - **Solo los de una protoboard** muestra únicamente los cables con las dos puntas en la protoboard que elijas y lleva la cámara a ella. Oculta los que la unen con otras protoboards o con la fuente.
  - **De una protoboard hacia las otras** es su complemento: eliges una protoboard y solo se ven sus cables con una punta en ella y la otra en otra protoboard o en la fuente. La cámara abarca la protoboard y las otras puntas de esos cables, y un aviso dice cuántos van a cada protoboard. Sirve para unir las protoboards de una en una, después de cablear cada una por separado.
  - Los cables ocultos tampoco se pueden seleccionar. Funciona en tu armado, en la computadora armada y en el modo «Cable por cable», donde el cable del paso actual se ve siempre.
- **Ver los pines** de una pieza con doble clic. El panel Pieza muestra, para cada pin, su nombre, a qué señal debe ir y su valor en vivo. También muestra el contenido de los registros y de las celdas de memoria.
- **Deshacer y rehacer** con Ctrl+Z y Ctrl+Y.

## Guía de armado

La pestaña **Guía de armado** sigue los 8 pasos del plan. En cada paso muestra:

- Las piezas que lleva. **Colocar** no pone la pieza sola: activa el modo colocar. La pieza aparece como una sombra sobre la protoboard y sigue al ratón, el botón cambia a «Colocando…» y sale un letrero abajo con la instrucción y un botón «Cancelar» (también sirve Esc). Haces clic en la protoboard y la pieza queda puesta con su función asignada, para que la guía la revise.
- Cuántos pines de cada chip están bien conectados.
- Las resistencias, condensadores y LEDs que faltan, con un botón para colocarlos.
- Las **conexiones que faltan**, también dibujadas en la protoboard como líneas naranjas punteadas. Un clic en la lista te lleva a esa conexión.
- Los **cortos** entre señales distintas y las entradas sin usar que conviene llevar a GND.
- La prueba del paso.
- **Ver solución hasta el paso N**, que arma todo automáticamente para comparar con lo tuyo. Reemplaza tu armado, pero Ctrl+Z lo recupera.

En el paso 8, **Cargar** escribe un programa en la memoria moviendo los interruptores DIP y el pulsador ESCRIBIR, igual que a mano. **Ejecutar** pone PROG en 0 y AUTO en 1. El panel muestra el estado de la CPU: PC, fase, IR, A, B, OUT, banderas y memoria.

Una pieza que colocas desde la paleta toma la siguiente función libre del paso que tengas abierto en la guía. Puedes cambiarla en el panel Pieza.

## Modo «Cable por cable»

En la parte de arriba de la guía hay dos modos: **Por pasos (8)**, el de siempre, y **Cable por cable**, pensado para ir cableando la protoboard física con el simulador al lado.

Son **902 pasos**: 1 de piezas y 901 de cables.

| Pasos | Qué se hace | Cables |
|---|---|---|
| 1 | Poner las 220 piezas en las 12 protoboards, **sin cables** | 0 |
| 2 a 49 | Alimentación: fuente y rieles | 48 |
| 50 a 116 | Reloj y reset | 67 |
| 117 a 122 | Contador de programa | 6 |
| 123 a 287 | Registros y bus | 165 |
| 288 a 499 | Memoria | 212 |
| 500 a 783 | ALU y banderas | 284 |
| 784 a 902 | Unidad de control | 119 |

- **Paso 1:** muestra todas las piezas ya puestas, un resumen de cuántas hay de cada tipo y, por protoboard, dónde va cada una (columnas, pin 1 y, en los LEDs, ánodo y cátodo).
- **Cada cable:** el simulador lo dibuja opaco, con un halo ámbar y un anillo numerado (1 y 2) en cada extremo. Los cables de los pasos anteriores se ven translúcidos, para no confundirlos con el actual. Con el menú de la barra puedes volverlos opacos u ocultarlos («Cables ocultos» deja solo el cable del paso actual). Al volver a «Por pasos» se recupera lo que tenía ese menú. El panel dice su color, su señal, en qué agujero empieza y termina, a qué pines de qué chips llega, la distancia entre agujeros y un largo de corte aproximado.
- **Orden:** por módulo del plan; dentro de cada uno, primero la alimentación de cada chip (de izquierda a derecha) y luego las señales, con todos los cables de una misma señal seguidos. Al final de cada módulo muestra su prueba.
- **Moverse:** botones Anterior y Siguiente, flechas ← → del teclado (con Shift de 10 en 10), Re Pág y Av Pág, Inicio y Fin, un cuadro «Ir al paso» y una lista para saltar a cada módulo. La cámara sigue al cable; se puede desactivar.
- **Es de solo lectura.** Tu armado se guarda aparte y vuelve intacto al pulsar «Por pasos». Sí puedes usar interruptores, pulsadores y la fuente. Si recargas la página, sigues en el mismo recorrido y en el mismo paso.

### Recorrido de una protoboard hacia las otras

Arriba del panel hay un menú **Recorrido**. Con «Toda la computadora» son los 902 pasos de arriba. Con **«Protoboard N → otras»** recorres, de uno en uno, los cables entre protoboards que le tocan a esa protoboard. Sirve para unir las protoboards después de cablear cada una por dentro.

Los recorridos se hacen **en orden, de la protoboard 1 a la 12**, y **ningún cable se repite**: cada cable entre dos protoboards va solo en el recorrido de la de número más bajo. Por ejemplo, un cable entre la protoboard 2 y la 5 está en el recorrido de la 2 y no en el de la 5. Los cables de la fuente van en el de la protoboard 1. Entre los 12 recorridos están los 269 cables entre protoboards, una vez cada uno.

- **Paso 1:** un resumen con los cables nuevos, cuántos van a cada destino y en qué pasos. También dice cuántos cables de esa protoboard ya pusiste en recorridos anteriores. Por ejemplo, en la protoboard 4 ya están los 26 que van a la 3. Los cables internos de todas las protoboards y los de los recorridos anteriores ya cuentan como puestos.
- **Cada cable:** el extremo **1** está en la protoboard elegida y el **2** en el destino. El panel dice a qué protoboard va, cuál es dentro de ese destino (por ejemplo, «cable 3 de 8») y, al empezar y terminar cada destino, lo avisa.
- **Orden dentro del recorrido:** primero los cables a la fuente, luego por protoboard de destino. Dentro de cada destino, en el orden del plan.
- **Al terminar un recorrido**, un botón lleva al de la siguiente protoboard que tenga cables nuevos. En el último dice que ya están todos los cables entre protoboards.
- **El menú de cables de la barra** pasa a «Protoboard N → otras protoboards». Se ven los cables de esa protoboard hacia las otras: los de recorridos anteriores y los que ya pusiste, translúcidos, y el del paso actual, opaco. Al volver a «Toda la computadora» o a «Por pasos», el menú recupera lo que tenía.
- **Atajo:** si en «Por pasos» ya tienes elegido en la barra «Protoboard N → otras protoboards», «Cable por cable» entra directo a ese recorrido.

| Protoboard | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | Total |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Cables del recorrido | 14 | 29 | 47 | 28 | 27 | 10 | 18 | 36 | 33 | 6 | 21 | 0 | 269 |
| Cables hacia otras (ver en la barra) | 14 | 34 | 59 | 54 | 51 | 30 | 48 | 55 | 68 | 54 | 37 | 32 | |

La fila de abajo cuenta todos los cables de cada protoboard hacia las otras, como los muestra el menú de la barra. Ahí un cable entre dos protoboards se cuenta en las dos. La protoboard 12 queda sin cables nuevos porque todos los suyos van a protoboards anteriores. La protoboard 1 incluye los 2 cables de la fuente.

Los largos de corte son aproximados. Los cables entre protoboards dependen de cómo las acomodes.

## Qué simula y qué no

| Simula | Cómo |
|---|---|
| Lógica de los 15 tipos de chip | Con los mismos números de pin del datasheet |
| Alimentación | Un chip sin VCC o GND no funciona. Con la alimentación invertida o más de 7 V se quema |
| Entradas flotantes | Se leen como 1, como en los 74LS, y aparecen como aviso |
| Cortos y buses | Dos salidas que fuerzan 0 y 1 en la misma red dan conflicto. Las salidas triestado (74LS245, 74LS374) se desconectan del bus |
| Resistencias | Hacen de pull-up o pull-down: llevan un valor débil a una red que nadie maneja |
| LEDs | Encienden con el ánodo en 1 y el cátodo en 0. Se avisa si van al revés o sin resistencia. Conectados directo a la fuente se queman |
| NE555 | Oscila con la frecuencia que dan sus resistencias, el potenciómetro y el condensador: f = 1.44 / ((R1 + 2·R2)·C). Si falta una pieza, no oscila y dice cuál falta |
| Rebotes | Los pulsadores rebotan unos milisegundos. Sin el latch de 74LS00, una pulsación da varios pulsos. A velocidad × 0.01 se ven |
| Consumo | Estimado con la corriente típica de cada chip y de los LEDs. Es una aproximación |

| No simula | Consecuencia |
|---|---|
| Retardos reales | Todos los chips tienen el mismo retardo (como Logisim). Un problema de tiempos que solo aparece con retardos reales de 74LS no se ve aquí |
| Ruido y caídas de voltaje | Los condensadores de desacople no cambian nada, pero la guía los cuenta porque en la protoboard real sí importan |
| Voltajes analógicos | Una red vale 0, 1, flotante o conflicto. No hay niveles intermedios |
| Estado al encender | Los registros y la memoria arrancan con valores al azar, como los chips reales. Por eso hay que programar la memoria después de encender |

## Diferencia con el plan

El interruptor PROG está en el paso 2 y no en el 5, porque la compuerta de reset del paso 2 (nRST_TOTAL) lo usa.

Antes del paso 7, HALT_D y MEM_RD quedan flotantes. La guía explica cómo unirlos a GND con cables temporales para probar los pasos intermedios, y los marca como error cuando armas el paso 7 si siguen puestos.

## Pruebas

```bash
node simulador/pruebas/prueba-nucleo.js         # motor, guía y los 12 programas, sin navegador
node simulador/pruebas/prueba-navegador.mjs     # la interfaz en Brave o Chrome sin ventana
```

**`prueba-nucleo.js`** comprueba:
- Que el armado automático de cada paso (1 a 8) queda completo según la guía.
- Que la computadora completa carga los 12 programas de `fisico/pruebas/programas.json` con los interruptores y llega al mismo resultado que Logisim, también en modo paso a paso con rebotes.
- Que la guía detecta un cable que falta y un corto, que un chip girado se quema y que sin antirrebote un pulsador da pulsos de más.

**`prueba-navegador.mjs`** hace clics como un usuario: enciende la fuente, tira cables, coloca y arrastra un chip, coloca un LED y una resistencia, usa el DIP, el potenciómetro y un pulsador, mide con la punta lógica, borra y recarga la página. Después carga la computadora completa y ejecuta el programa 1 desde la interfaz. Guarda capturas en `simulador/pruebas/capturas/`.

## Archivos

| Archivo | Contenido |
|---|---|
| `index.html`, `css/estilos.css` | Página e interfaz |
| `js/nucleo/` | Motor eléctrico y lógico, chips, piezas, diseño esperado, verificador, armado automático y programas. No usa el DOM |
| `js/ui/` | Dibujo en canvas, paneles y manejo del ratón y el teclado |
| `js/nucleo/datos.js` | Generado desde `fisico/netlist.json` y `fisico/pruebas/programas.json` |

Si cambias el diseño en Logisim, regenera los datos con estos comandos:

```bash
node herramientas/generar-fisico.mjs
node herramientas/generar-datos-simulador.mjs
```
