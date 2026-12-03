// memoria_esp32: el ESP32 es la memoria de la computadora de 4 bits (16 posiciones de 4 bits).
//
// Qué hace: lee el PC (3 bits), el registro A y /STA, que le llegan cada uno por una resistencia de 10 kΩ en serie,
// y entrega a la vez el código de la instrucción (al IR), su operando (al PC y a la ALU) y el dato de la posición del
// operando (al bus, por el 74LS157). Cuando /STA baja con una instrucción STA, guarda A en la posición del operando.
// Las operaciones las hacen las compuertas: el ESP32 solo entrega datos e instrucciones.
//
// Placa: ESP32 DevKit de 30 pines con módulo ESP32-WROOM-32 (no WROVER: ahí GPIO16 y GPIO17 son de la PSRAM).
// Arduino IDE: paquete «esp32» de Espressif (2.x o 3.x), placa «ESP32 Dev Module». Monitor serie a 115200 baudios.
// Alimentación: por el USB de la computadora. Solo su GND se une a la GND de la protoboard; no uses el pin VIN.
// Enchufa el USB antes de encender la fuente de la protoboard y apaga la fuente antes de desenchufarlo.
//
// Una tarea en el núcleo 0 atiende la memoria en un bucle sin pausas: cada vuelta tarda unas decenas de
// microsegundos y la fase más corta del reloj (555 a la máxima velocidad) dura cerca de 0.7 ms. El monitor serie
// y la flash van en loop(), en el núcleo 1. La traza es para ir lento: a toda velocidad se salta eventos.
// Los pines salen de la netlist (pines.h) y los programas de prueba, del simulador (programas.h).
#include <Preferences.h>
#include "pines.h"
#include "programas.h"
#include "nucleo.h"

static memoria::Memoria mem;
static portMUX_TYPE cerrojo = portMUX_INITIALIZER_UNLOCKED;
static void bloquear() { portENTER_CRITICAL(&cerrojo); }
static void desbloquear() { portEXIT_CRITICAL(&cerrojo); }
static void escribirLinea(const char *texto) { Serial.println(texto); }
static memoria::Consola consola(mem, escribirLinea, bloquear, desbloquear);
static QueueHandle_t cola;                 // eventos de la traza, de la tarea de la memoria a loop()
static volatile bool trazaActiva = false;
static Preferences prefs;

// Las 8 entradas en un byte: bits 0 a 2 = PC, 3 a 6 = A, 7 = /STA.
static uint8_t leerEntradas() {
  uint8_t v = 0;
  for (uint8_t i = 0; i < 3; i++) v |= (digitalRead(PIN_PC[i]) ? 1 : 0) << i;
  for (uint8_t i = 0; i < 4; i++) v |= (digitalRead(PIN_A[i]) ? 1 : 0) << (3 + i);
  v |= (digitalRead(PIN_STA) ? 1 : 0) << 7;
  return v;
}
// Lectura estable: dos lecturas seguidas iguales (filtra un cambio a medias o un pico de ruido).
static uint8_t leerEstable() {
  for (;;) {
    const uint8_t e = leerEntradas();
    if (e == leerEntradas()) return e;
  }
}

static void escribirCuatro(const uint8_t pines[4], uint8_t v) {
  for (uint8_t i = 0; i < 4; i++) digitalWrite(pines[i], ((v >> i) & 1) ? HIGH : LOW);
}
static void escribirSalidas(const memoria::Salidas &s) {
  escribirCuatro(PIN_OP, s.op);
  escribirCuatro(PIN_OPR, s.opr);
  escribirCuatro(PIN_DAT, s.dat);
}

static void tareaMemoria(void *) {
  // La primera lectura no cuenta como flanco de /STA: al arrancar, la CPU puede estar a mitad de un STA.
  const uint8_t e0 = leerEstable();
  bloquear();
  mem.staAnt = e0 >> 7;
  desbloquear();
  uint8_t pcAnt = 0xFF;
  memoria::Salidas antes = { 0xFF, 0xFF, 0xFF, false, 0, 0 };
  for (;;) {
    const uint8_t e = leerEstable(), pc = e & 7;
    bloquear();
    const memoria::Salidas s = mem.paso(pc, (e >> 3) & 15, e >> 7);
    desbloquear();
    if (s.op != antes.op || s.opr != antes.opr || s.dat != antes.dat) { escribirSalidas(s); antes = s; }
    if (trazaActiva) {
      if (s.escribio) { const memoria::Evento ev = { 1, pc, s.op, s.opr, s.dat, s.dir, s.valor }; xQueueSend(cola, &ev, 0); }
      if (pc != pcAnt) { const memoria::Evento ev = { 0, pc, s.op, s.opr, s.dat, 0, 0 }; xQueueSend(cola, &ev, 0); }
    }
    pcAnt = pc;
  }
}

// La memoria y el nombre del programa quedan en la flash (NVS): siguen ahí al desenchufar el ESP32.
// Lo que guarda STA no se escribe en la flash: al reiniciar, vuelve el último programa cargado.
static void guardar() {
  uint8_t copia[16];
  bloquear();
  memcpy(copia, mem.mem, sizeof copia);
  desbloquear();
  prefs.begin("memoria", false);
  prefs.putBytes("mem", copia, sizeof copia);
  prefs.putString("prog", consola.programa);
  prefs.end();
}
static void cargarGuardado() {
  if (!prefs.begin("memoria", true)) return;   // la primera vez no hay nada guardado: la memoria queda en 0
  uint8_t copia[16];
  if (prefs.getBytesLength("mem") == sizeof copia && prefs.getBytes("mem", copia, sizeof copia) == sizeof copia) {
    mem.cargar(copia);
    consola.ponerPrograma(prefs.getString("prog", "a mano").c_str());
  }
  prefs.end();
}

void setup() {
  for (uint8_t i = 0; i < 3; i++) pinMode(PIN_PC[i], INPUT);
  for (uint8_t i = 0; i < 4; i++) pinMode(PIN_A[i], INPUT);
  pinMode(PIN_STA, INPUT);
  for (uint8_t i = 0; i < 4; i++) {
    pinMode(PIN_OP[i], OUTPUT);
    pinMode(PIN_OPR[i], OUTPUT);
    pinMode(PIN_DAT[i], OUTPUT);
  }
  cargarGuardado();
  Serial.begin(115200);
  cola = xQueueCreate(64, sizeof(memoria::Evento));
  // La tarea de la memoria no cede el núcleo 0: se quita ese núcleo del perro guardián.
  disableCore0WDT();
  xTaskCreatePinnedToCore(tareaMemoria, "memoria", 4096, nullptr, 1, nullptr, 0);
  delay(100);
  consola.bienvenida();
}

void loop() {
  // Comandos del monitor serie, una línea por comando (sirve con «nueva línea» o con «NL y CR»).
  static char texto[220];
  static size_t n = 0;
  while (Serial.available()) {
    const char c = (char)Serial.read();
    if (c == '\n' || c == '\r') {
      if (!n) continue;
      texto[n] = 0;
      n = 0;
      if (consola.comando(texto)) guardar();
      trazaActiva = consola.traza;
    } else if (n < sizeof texto - 1) {
      texto[n++] = c;
    }
  }
  memoria::Evento ev;
  while (xQueueReceive(cola, &ev, 0) == pdTRUE) {
    char linea[160];
    memoria::textoEvento(ev, linea, sizeof linea);
    Serial.println(linea);
  }
  delay(2);
}
