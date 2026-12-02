# Simulador de protoboard de la computadora de 4 bits

Banco de trabajo virtual para armar la computadora de 4 bits pieza por pieza, como en la protoboard real. Colocas los chips 74LS, LEDs, resistencias, interruptores y cables. Después enciendes la fuente y usas los interruptores y pulsadores. La guía de armado revisa cada conexión contra el diseño (`../diseno/netlist.json`).

Es el mismo simulador de la computadora de 8 bits, adaptado: chips 74LS173, memoria de 16 posiciones de 4 bits, instrucciones de dos posiciones y 5 fases. Guarda tu armado aparte del de 8 bits, así que puedes usar los dos.

## Abrir

Abre `index.html` con doble clic en Brave, Chrome o Firefox. No necesita internet ni instalar nada.

Tu armado se guarda solo en el navegador. Para tener una copia en archivo usa **Guardar**, y para recuperarla, **Abrir**.

Para ver la computadora ya armada, abre `computadora-armada.html`. Trae las 11 protoboards con todas las piezas y cables, lista para cargar programas. Cada protoboard está rotulada con el módulo que lleva, y los LEDs de cada registro están en una fila, del bit 3 (izquierda) al bit 0 (derecha). Tiene su propio guardado, así que lo que cambies ahí no toca tu armado de `index.html`.

## Qué puedes hacer

- **Colocar piezas** desde la paleta de la izquierda. Los chips se ponen cruzando el canal central y R los gira 180°. Los LEDs, las resistencias y los condensadores se colocan con dos clics, uno en cada pata (en el LED, primero el ánodo).
- **Tirar cables** con la herramienta Cable (W): un clic en cada extremo. Las teclas 1 a 8 cambian el color. Como en la protoboard real, cada agujero admite una sola pata o punta de cable.
- **Usar las piezas** con la herramienta Mover (V):
  - Clic en el botón de la fuente para encenderla.
  - Clic en cada interruptor del DIP y en los interruptores deslizantes para cambiarlos.
  - Mantén presionado el botón del ratón sobre un pulsador para pulsarlo.
  - Usa la rueda del ratón sobre la perilla del potenciómetro para girarlo.
- **Medir** con la Punta lógica (P): pasa el puntero por un agujero para ver si marca 5 V, 0 V, flotante o conflicto. Con un clic fijas la red y se resaltan todos sus agujeros y cables.
- **Ver solo los cables de una protoboard** con el menú «Todos los cables» de la barra:
  - **Dentro de cada protoboard** muestra los cables que tienen las dos puntas en la misma protoboard y oculta los que van de una protoboard a otra o a la fuente.
  - **Solo los de una protoboard** muestra únicamente los cables con las dos puntas en la protoboard que elijas y lleva la cámara a ella.
  - Los cables ocultos tampoco se pueden seleccionar. En el modo «Cable por cable», el cable del paso actual se ve siempre.
- **Ver los pines** de una pieza con doble clic. El panel Pieza muestra, para cada pin, su nombre, a qué señal debe ir y su valor en vivo. En los 74LS173 muestra el valor guardado; en las celdas de memoria, además, qué instrucción o dato es.
- **Deshacer y rehacer** con Ctrl+Z y Ctrl+Y.

## Guía de armado

La pestaña **Guía de armado** tiene dos modos.

### Por pasos (8)

| Paso | Módulo |
|---|---|
| 1 | Alimentación |
| 2 | Reloj y reset |
| 3 | Contador de programa |
| 4 | Registros y bus |
| 5 | Memoria |
| 6 | ALU y banderas |
| 7 | Unidad de control |
| 8 | Programas |

En cada paso la guía muestra:
- Las piezas que lleva, cada una con un botón **Colocar**.
- Cuántos pines de cada chip están bien conectados.
- Las resistencias, condensadores y LEDs que faltan.
- Las conexiones que faltan, también dibujadas como líneas naranjas punteadas.
- Los cortos entre señales y las entradas sin usar que conviene llevar a GND.
- La prueba del paso.
- **Ver solución hasta el paso N**, que arma todo automáticamente para comparar con lo tuyo (Ctrl+Z lo deshace).

En el paso 8, **Cargar** escribe un programa en la memoria moviendo los interruptores DIP y el pulsador ESCRIBIR, igual que a mano. Primero pone AUTO en 0 y PROG en 1. **Ejecutar** pone PROG en 0 y después AUTO en 1. El panel muestra el estado de la CPU y las 16 posiciones de memoria, con cada instrucción desensamblada.

Antes del paso 7, HALT_D y MEM_RD quedan flotantes. La guía explica cómo unirlos a GND con cables temporales para probar los pasos intermedios. Los marca como error cuando armas el paso 7 si siguen puestos.

### Cable por cable

Pensado para ir cableando la protoboard física con el simulador al lado. Son **848 pasos**: 1 de piezas y 847 de cables.

| Pasos | Qué se hace | Cables |
|---|---|---|
| 1 | Poner las 211 piezas en las 11 protoboards, **sin cables** | 0 |
| 2 a 45 | Alimentación: fuente y rieles | 44 |
| 46 a 112 | Reloj y reset | 67 |
| 113 a 117 | Contador de programa | 5 |
| 118 a 268 | Registros y bus | 151 |
| 269 a 571 | Memoria | 303 |
| 572 a 736 | ALU y banderas | 165 |
| 737 a 848 | Unidad de control | 112 |

Cada cable se dibuja con un halo y sus dos extremos numerados. El panel dice su color, su señal, en qué agujeros empieza y termina, a qué pines llega y un largo de corte aproximado. Te mueves con los botones, con las flechas ← → (Shift: de 10 en 10), con Inicio y Fin o con «Ir al paso». Es de solo lectura: tu armado se guarda aparte y vuelve intacto al pulsar «Por pasos».

## Qué simula y qué no

| Simula | Cómo |
|---|---|
| Lógica de los 14 tipos de chip | Con los mismos números de pin del datasheet |
| Alimentación | Un chip sin VCC o GND no funciona. Con la alimentación invertida o más de 7 V se quema |
| Entradas flotantes | Se leen como 1, como en los 74LS, y aparecen como aviso |
| Cortos y buses | Dos salidas que fuerzan 0 y 1 en la misma red dan conflicto. Las salidas triestado (74LS173, 74LS245) se desconectan del bus |
| Resistencias | Hacen de pull-up o pull-down |
| LEDs | Encienden con el ánodo en 1 y el cátodo en 0. Se avisa si van al revés o sin resistencia |
| NE555 | Oscila con la frecuencia que dan sus resistencias, el potenciómetro y el condensador |
| Rebotes | Los pulsadores rebotan unos milisegundos. Sin el latch de 74LS00, una pulsación da varios pulsos |
| Consumo | Estimado con la corriente típica de cada chip y de los LEDs |

| No simula | Consecuencia |
|---|---|
| Retardos reales | Todos los chips tienen el mismo retardo. Un problema de tiempos que solo aparece con retardos reales de 74LS no se ve aquí |
| Ruido y caídas de voltaje | Los condensadores de desacople no cambian nada, pero la guía los cuenta porque en la protoboard real sí importan |
| Voltajes analógicos | Una red vale 0, 1, flotante o conflicto |
| Estado al encender | La memoria arranca con valores al azar, como los chips reales. Los registros se borran con el reset (PROG en 1 o RESET) |

## Pruebas

```bash
node computadora_4_bits/simulador/pruebas/prueba-nucleo.js       # motor, guía y los 13 programas, sin navegador
node computadora_4_bits/simulador/pruebas/prueba-navegador.mjs   # la interfaz en Brave o Chrome sin ventana
```

**`prueba-nucleo.js`** comprueba:
- Que el armado automático de cada paso (1 a 8) queda completo según la guía.
- Que la computadora completa carga los 13 programas con los interruptores y llega al resultado esperado, con el 555 y paso a paso con rebotes. En paso a paso compara los registros con el modelo de referencia después de cada pulso.
- Que RESET a mitad de un programa borra los registros y el programa vuelve a dar el mismo resultado.
- Que las pruebas de la guía al final de los pasos 2, 3, 4, 5 y 7 funcionan con el armado de ese paso.
- Que la guía detecta un cable que falta y un corto, que un chip girado se quema, el funcionamiento del 74LS173 y que sin antirrebote un pulsador da pulsos de más.

**`prueba-navegador.mjs`** hace clics como un usuario y después carga la computadora completa, ejecuta el programa 1 desde la interfaz y recorre el modo «Cable por cable». Guarda capturas en `pruebas/capturas/`.

## Archivos

| Archivo | Contenido |
|---|---|
| `index.html`, `css/estilos.css` | Página e interfaz |
| `js/nucleo/` | Motor eléctrico y lógico, chips, piezas, diseño esperado, verificador, armado automático, programas y el modelo de referencia (`emulador.js`). No usa el DOM |
| `js/ui/` | Dibujo en canvas, paneles y manejo del ratón y el teclado |
| `js/nucleo/datos.js` | Generado por `../herramientas/generar-diseno.mjs`. No lo edites a mano |
