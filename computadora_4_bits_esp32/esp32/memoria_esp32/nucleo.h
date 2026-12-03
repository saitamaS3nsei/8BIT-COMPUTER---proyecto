// Núcleo del programa memoria_esp32: la memoria de 16 posiciones de 4 bits, la escritura de STA, el ensamblador
// y los comandos del monitor serie. No usa nada de Arduino: el mismo código corre en el ESP32 y en la computadora,
// donde lo prueba esp32/prueba/prueba_nucleo.cpp.
//
// La instrucción k ocupa las posiciones 2k (código) y 2k + 1 (operando), así que caben 8 instrucciones.
// El ensamblador acepta el mismo texto que el del simulador (simulador/js/nucleo/ensamblador.js) y da los
// mismos errores:
//   LDA 14; LDB 15; ADD; OUT; HLT; 14=5; 15=3
// Instrucciones separadas por «;» o saltos de línea, en orden desde la posición 0, y datos «posición=valor».
// Los números van en decimal (0 a 15) o en binario con 0b (0b0101). Lo que sigue a «#» es un comentario.
#pragma once
#include <ctype.h>
#include <stdarg.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include "programas.h"

namespace memoria {

enum : uint8_t { OP_LDA = 0, OP_LDB = 1, OP_STA = 2, OP_JMP = 3, OP_JZ = 4, OP_OUT = 5, OP_HLT = 6, OP_NOP = 7, OP_LOG = 8, OP_ADD = 10, OP_SUB = 11 };

// Operaciones lógicas: el operando es la tabla de verdad f(A, B) que aplican los 74LS151 a cada bit.
// Bit 0 = f(A = 0, B = 0); bit 1 = f(1, 0); bit 2 = f(0, 1); bit 3 = f(1, 1).
struct Logica { const char *nombre; uint8_t tabla; };
static const Logica LOGICAS[] = { { "AND", 8 }, { "OR", 14 }, { "XOR", 6 }, { "NOT", 5 }, { "NAND", 7 }, { "NOR", 1 }, { "XNOR", 9 } };
static const uint8_t N_LOGICAS = sizeof(LOGICAS) / sizeof(LOGICAS[0]);
static const char *const NOMBRES[8] = { "LDA", "LDB", "STA", "JMP", "JZ", "OUT", "HLT", "NOP" };

inline bool conDireccion(uint8_t op) { return op <= OP_JZ; }   // LDA, LDB, STA, JMP y JZ llevan una posición
// ¿La instrucción usa su operando? Si no, su segunda posición puede guardar un dato.
inline bool usaOperando(uint8_t op) { return op >= 8 ? !((op >> 1) & 1) : conDireccion(op); }

// v en binario con «bits» cifras (out necesita bits + 1 caracteres).
inline void binario(uint8_t v, uint8_t bits, char *out) {
  for (uint8_t i = 0; i < bits; i++) out[i] = ((v >> (bits - 1 - i)) & 1) ? '1' : '0';
  out[bits] = 0;
}

inline bool igualSinMayusculas(const char *a, const char *b) {
  for (; *a && *b; a++, b++) if (toupper((unsigned char)*a) != toupper((unsigned char)*b)) return false;
  return *a == *b;
}

// Quita los espacios del principio y del final (también \r y tabuladores).
inline void recortar(char *s) {
  char *i = s;
  while (*i && isspace((unsigned char)*i)) i++;
  size_t n = strlen(i);
  while (n && isspace((unsigned char)i[n - 1])) n--;
  memmove(s, i, n);
  s[n] = 0;
}
inline bool tieneEspacios(const char *s) { for (; *s; s++) if (isspace((unsigned char)*s)) return true; return false; }

// Número de 0 a 15 (o más, para dar el error): decimal de 1 o 2 cifras o binario con 0b de 1 a 4 cifras.
// Devuelve -1 si el texto no es un número.
inline int numero(const char *t) {
  const size_t n = strlen(t);
  if (n >= 3 && n <= 6 && t[0] == '0' && (t[1] == 'b' || t[1] == 'B')) {
    int v = 0;
    for (size_t i = 2; i < n; i++) {
      if (t[i] != '0' && t[i] != '1') return -1;
      v = v * 2 + (t[i] - '0');
    }
    return v;
  }
  if (n == 1 && isdigit((unsigned char)t[0])) return t[0] - '0';
  if (n == 2 && isdigit((unsigned char)t[0]) && isdigit((unsigned char)t[1])) return (t[0] - '0') * 10 + (t[1] - '0');
  return -1;
}

// Texto de una instrucción tal como la decodifica el hardware (los códigos sin nombre se leen igual que el chip).
inline void desensamblar(uint8_t op, uint8_t opr, char *out, size_t n) {
  op &= 15; opr &= 15;
  if (op < 8) {
    if (conDireccion(op)) snprintf(out, n, "%s %u", NOMBRES[op], (unsigned)opr);
    else snprintf(out, n, "%s", NOMBRES[op]);
    return;
  }
  if ((op >> 1) & 1) { snprintf(out, n, "%s", (op & 1) ? "SUB" : "ADD"); return; }
  for (uint8_t i = 0; i < N_LOGICAS; i++) if (LOGICAS[i].tabla == opr) { snprintf(out, n, "%s", LOGICAS[i].nombre); return; }
  char b[5];
  binario(opr, 4, b);
  snprintf(out, n, "LOG %s", b);
}

// ---------------------------------------------------------------------------------------------- Ensamblador
struct Ensamblado {
  bool ok;
  uint8_t palabras[16];
  uint8_t instrucciones;
  char error[256];
};

// Recorre las partes del texto: separadas por «;» o saltos de línea, sin comentarios ni espacios a los lados.
// f(parte) devuelve false para cortar el recorrido. Devuelve false si cortó o si una parte es demasiado larga.
template <typename F> bool recorrerPartes(const char *texto, Ensamblado &r, F f) {
  char parte[100];
  const char *p = texto;
  for (;;) {
    const char *fin = p;
    while (*fin && *fin != ';' && *fin != '\n') fin++;
    const size_t n = (size_t)(fin - p);
    if (n >= sizeof parte) {
      snprintf(r.error, sizeof r.error, "Una parte del programa es demasiado larga (más de %u letras)", (unsigned)(sizeof parte - 1));
      return false;
    }
    memcpy(parte, p, n);
    parte[n] = 0;
    char *comentario = strchr(parte, '#');
    if (comentario) *comentario = 0;
    recortar(parte);
    if (*parte && !f(parte)) return false;
    if (!*fin) return true;
    p = fin + 1;
  }
}

// Si la parte es un dato «posición=valor», separa sus dos lados (sin espacios dentro de cada lado, como en el simulador).
inline bool esDato(const char *parte, char *izq, char *der, size_t n) {
  const char *igual = strrchr(parte, '=');
  if (!igual) return false;
  const size_t ni = (size_t)(igual - parte);
  if (ni >= n || strlen(igual + 1) >= n) return false;
  memcpy(izq, parte, ni); izq[ni] = 0;
  strcpy(der, igual + 1);
  recortar(izq); recortar(der);
  return *izq && *der && !tieneEspacios(izq) && !tieneEspacios(der);
}

inline bool ensamblar(const char *texto, Ensamblado &r) {
  memset(&r, 0, sizeof r);
  enum { NADA, CODIGO, OPERANDO, LIBRE };
  uint8_t usa[16] = { 0 };
  char lineas[8][12];
  // Primera pasada: instrucciones, en orden, y revisión de los números de los datos.
  bool ok = recorrerPartes(texto, r, [&](const char *parte) -> bool {
    char izq[100], der[100];
    if (esDato(parte, izq, der, sizeof izq)) {
      const int dir = numero(izq), v = numero(der);
      if (dir < 0 || dir > 15) { snprintf(r.error, sizeof r.error, "«%s»: la posición debe ir de 0 a 15", parte); return false; }
      if (v < 0 || v > 15) { snprintf(r.error, sizeof r.error, "«%s»: el valor debe ir de 0 a 15", parte); return false; }
      return true;
    }
    char may[100];
    size_t i = 0;
    for (; parte[i] && i < sizeof may - 1; i++) may[i] = (char)toupper((unsigned char)parte[i]);
    may[i] = 0;
    char *t[3];
    int nt = 0;
    for (char *s = may; *s && nt < 3;) {
      while (*s && isspace((unsigned char)*s)) s++;
      if (!*s) break;
      t[nt++] = s;
      while (*s && !isspace((unsigned char)*s)) s++;
      if (*s) *s++ = 0;
    }
    if (nt > 2) { snprintf(r.error, sizeof r.error, "«%s»: sobra texto", parte); return false; }
    const char *nom = t[0], *arg = nt > 1 ? t[1] : nullptr;
    const uint8_t k = r.instrucciones;
    if (k >= 8) { snprintf(r.error, sizeof r.error, "Hay más de 8 instrucciones: la memoria tiene 16 posiciones y cada instrucción ocupa 2"); return false; }
    int op = -1, opr = 0;
    bool usaOpr = false;
    for (uint8_t j = 0; j < N_LOGICAS; j++) if (!strcmp(nom, LOGICAS[j].nombre)) { op = OP_LOG; opr = LOGICAS[j].tabla; }
    if (op == OP_LOG) {
      if (arg) { snprintf(r.error, sizeof r.error, "«%s»: %s no lleva operando", parte, nom); return false; }
      usaOpr = true;
    } else if (!strcmp(nom, "LOG")) {
      const int f = numero(arg ? arg : "");
      if (f < 0 || f > 15) { snprintf(r.error, sizeof r.error, "«%s»: LOG necesita una tabla de verdad de 0 a 15", parte); return false; }
      op = OP_LOG; opr = f; usaOpr = true;
    } else {
      int codigo = -1;
      for (uint8_t j = 0; j < 8; j++) if (!strcmp(nom, NOMBRES[j])) codigo = j;
      if (!strcmp(nom, "ADD")) codigo = OP_ADD;
      if (!strcmp(nom, "SUB")) codigo = OP_SUB;
      if (codigo < 0) { snprintf(r.error, sizeof r.error, "«%s»: instrucción desconocida", parte); return false; }
      if (conDireccion((uint8_t)codigo)) {
        const int n = numero(arg ? arg : "");
        if (n < 0 || n > 15) { snprintf(r.error, sizeof r.error, "«%s»: %s necesita una posición de 0 a 15", parte, nom); return false; }
        if ((codigo == OP_JMP || codigo == OP_JZ) && (n & 1)) {
          snprintf(r.error, sizeof r.error, "«%s»: el destino de un salto debe ser par (cada instrucción empieza en una posición par)", parte);
          return false;
        }
        opr = n; usaOpr = true;
      } else if (arg) { snprintf(r.error, sizeof r.error, "«%s»: %s no lleva operando", parte, nom); return false; }
      op = codigo;
    }
    r.palabras[2 * k] = (uint8_t)op;
    r.palabras[2 * k + 1] = (uint8_t)opr;
    usa[2 * k] = CODIGO;
    usa[2 * k + 1] = usaOpr ? OPERANDO : LIBRE;
    desensamblar((uint8_t)op, (uint8_t)opr, lineas[k], sizeof lineas[k]);
    r.instrucciones++;
    return true;
  });
  // Segunda pasada: los datos, que no pueden pisar un código ni un operando que se usa.
  if (ok) ok = recorrerPartes(texto, r, [&](const char *parte) -> bool {
    char izq[100], der[100];
    if (!esDato(parte, izq, der, sizeof izq)) return true;
    const int dir = numero(izq), v = numero(der);
    if (usa[dir] == CODIGO) { snprintf(r.error, sizeof r.error, "«%s»: la posición %d es el código de la instrucción %d", parte, dir, dir / 2 + 1); return false; }
    if (usa[dir] == OPERANDO) { snprintf(r.error, sizeof r.error, "«%s»: la posición %d es el operando de %s", parte, dir, lineas[(dir - 1) / 2]); return false; }
    r.palabras[dir] = (uint8_t)v;
    return true;
  });
  if (!ok) memset(r.palabras, 0, sizeof r.palabras);
  r.ok = ok;
  return ok;
}

// Qué hay en cada posición: recorre el programa desde 0 (siguiendo JMP y JZ hasta HLT) para saber cuáles son
// instrucciones. tipo[i]: 1 = código de una instrucción, 2 = operando que se usa, 0 = dato.
inline void clasificar(const uint8_t mem[16], uint8_t tipo[16]) {
  bool codigo[16] = { false };
  uint8_t pendientes[24], np = 0;
  pendientes[np++] = 0;
  while (np) {
    uint8_t d = pendientes[--np];
    while (d <= 14 && !codigo[d]) {
      codigo[d] = true;
      const uint8_t op = mem[d];
      if (op == OP_HLT) break;
      if (op == OP_JMP) { if (np < sizeof pendientes) pendientes[np++] = mem[d + 1] & 14; break; }
      if (op == OP_JZ && np < sizeof pendientes) pendientes[np++] = mem[d + 1] & 14;
      d += 2;
    }
  }
  for (uint8_t i = 0; i < 16; i++) tipo[i] = codigo[i] ? 1 : (i > 0 && codigo[i - 1] && usaOperando(mem[i - 1])) ? 2 : 0;
}

// ---------------------------------------------------------------------------------------------- Memoria
// Lo que el ESP32 entrega a la protoboard, y si en esta lectura guardó A por un STA.
struct Salidas {
  uint8_t op, opr, dat;
  bool escribio;
  uint8_t dir, valor;
};

// La memoria y la lógica de STA. Es lo mismo que el modelo del ESP32 en el simulador (simulador/js/nucleo/chips.js).
struct Memoria {
  uint8_t mem[16];
  uint8_t staAnt;          // /STA en la lectura anterior
  uint32_t escrituras;     // cuántas veces guardó A con STA
  uint8_t pc, a, sta;      // lo último que leyó de la protoboard
  Memoria() : staAnt(1), escrituras(0), pc(0), a(0), sta(1) { memset(mem, 0, sizeof mem); }

  void cargar(const uint8_t palabras[16]) { for (uint8_t i = 0; i < 16; i++) mem[i] = palabras[i] & 15; }

  // Una lectura de las entradas: pcLeido = PC0 a PC2 (instrucción 0 a 7), aLeido = registro A, staLeido = /STA.
  // Con el PC entrega a la vez el código (posición 2·PC), el operando (2·PC + 1) y el dato de la posición del
  // operando. Cuando /STA baja de 1 a 0 y la instrucción del PC es STA, guarda A en la posición del operando:
  // una sola vez por STA. Si /STA baja con otra instrucción (un pico al cambiar el IR), no guarda nada.
  Salidas paso(uint8_t pcLeido, uint8_t aLeido, uint8_t staLeido) {
    pc = pcLeido & 7; a = aLeido & 15; sta = staLeido ? 1 : 0;
    Salidas s = { 0, 0, 0, false, 0, 0 };
    if (staAnt == 1 && sta == 0 && mem[2 * pc] == OP_STA) {
      s.dir = mem[2 * pc + 1] & 15;
      s.valor = a;
      mem[s.dir] = a;
      s.escribio = true;
      escrituras++;
    }
    staAnt = sta;
    s.op = mem[2 * pc];
    s.opr = mem[2 * pc + 1];
    s.dat = mem[s.opr & 15];
    return s;
  }
};

// Cambios que muestra el comando «traza»: el PC pasó a otra instrucción (tipo 0) o STA guardó A (tipo 1).
struct Evento { uint8_t tipo, pc, op, opr, dat, dir, valor; };

inline void textoEvento(const Evento &e, char *out, size_t n) {
  char b[5], c[5], d[5], ins[12];
  if (e.tipo == 1) {
    binario(e.valor, 4, b);
    snprintf(out, n, "  STA: guarda A = %s en la posición %u", b, (unsigned)e.dir);
    return;
  }
  binario(e.pc, 3, b); binario(e.op, 4, c); binario(e.dat, 4, d);
  desensamblar(e.op, e.opr, ins, sizeof ins);
  char o[5];
  binario(e.opr, 4, o);
  snprintf(out, n, "PC %s · instrucción %u: código %s, operando %s, dato %s · %s", b, (unsigned)e.pc, c, o, d, ins);
}

// ---------------------------------------------------------------------------------------------- Monitor serie
typedef void (*Escribir)(const char *linea);
typedef void (*Cerrojo)();

// Intérprete de los comandos del monitor serie. bloquear y desbloquear protegen la memoria mientras se copia
// (en el ESP32 la lee otra tarea, en el otro núcleo); dentro del cerrojo nunca se escribe al monitor.
struct Consola {
  Memoria &m;
  Escribir escribir;
  Cerrojo bloquear, desbloquear;
  bool traza;
  char programa[24];   // qué hay en la memoria: la clave de un programa de prueba, «asm», «a mano» o «ninguno»

  Consola(Memoria &mem, Escribir e, Cerrojo b = nullptr, Cerrojo d = nullptr)
    : m(mem), escribir(e), bloquear(b), desbloquear(d), traza(false) { ponerPrograma("ninguno"); }

  void ponerPrograma(const char *p) { strncpy(programa, p, sizeof programa - 1); programa[sizeof programa - 1] = 0; }

  void linea(const char *fmt, ...) {
    char buf[200];
    va_list args;
    va_start(args, fmt);
    vsnprintf(buf, sizeof buf, fmt, args);
    va_end(args);
    escribir(buf);
  }
  void cerrar() { if (bloquear) bloquear(); }
  void abrir() { if (desbloquear) desbloquear(); }
  void reemplazar(const uint8_t palabras[16]) { cerrar(); m.cargar(palabras); abrir(); }

  // Número de programa de prueba (1 a N_PROGRAMAS) o su clave (P1_SUMA). Devuelve -1 si no existe.
  static int buscarPrograma(const char *t) {
    int n = 0;
    bool cifras = *t != 0;
    for (const char *s = t; *s; s++) if (!isdigit((unsigned char)*s)) cifras = false;
    if (cifras && strlen(t) <= 3) { n = atoiSimple(t); return n >= 1 && n <= N_PROGRAMAS ? n - 1 : -1; }
    for (uint8_t i = 0; i < N_PROGRAMAS; i++) if (igualSinMayusculas(t, PROGRAMAS[i].clave)) return i;
    return -1;
  }
  static int atoiSimple(const char *t) { int v = 0; for (; *t; t++) v = v * 10 + (*t - '0'); return v; }

  void bienvenida() {
    linea("memoria_esp32 · computadora de 4 bits con ESP32 (16 posiciones de 4 bits)");
    linea("En la memoria: %s. Escribe «ayuda» para ver los comandos.", programa);
    linea("Pulsa RESET en la protoboard: mientras el ESP32 arrancaba, la CPU pudo avanzar al azar.");
  }

  void ayuda() {
    linea("Comandos (monitor serie a 115200 baudios):");
    linea("  programas        lista los programas de prueba");
    linea("  cargar N         carga el programa de prueba N (1 a %u) o por su nombre: cargar P1_SUMA", (unsigned)N_PROGRAMAS);
    linea("  asm TEXTO        ensambla y carga un programa: asm LDA 14; LDB 15; ADD; OUT; HLT; 14=5; 15=3");
    linea("  mem              muestra las 16 posiciones y lo que lee de la protoboard (PC, A y /STA)");
    linea("  poner P V        pone el valor V en la posición P (de 0 a 15, en decimal o con 0b)");
    linea("  borrar           pone toda la memoria en 0");
    linea("  traza            muestra cada instrucción que pide el PC y cada STA (otra vez «traza» la apaga)");
    linea("Lo que cargas queda guardado en la flash: sigue ahí al desenchufar el ESP32. Lo que guarda STA, no.");
    linea("Después de cargar: AUTO en 0, RESET, y luego PASO (dos pulsaciones por instrucción) o AUTO en 1.");
  }

  void listarProgramas() {
    linea("Programas de prueba (cargar N):");
    for (uint8_t i = 0; i < N_PROGRAMAS; i++) {
      char b[5];
      binario(PROGRAMAS[i].out, 4, b);
      linea("  %2u. %s  (%s)", (unsigned)(i + 1), PROGRAMAS[i].titulo, PROGRAMAS[i].clave);
      linea("      %s · OUT esperado %s, HLT en el pulso %u", PROGRAMAS[i].fuente, b, (unsigned)PROGRAMAS[i].pulsos);
    }
  }

  void mostrarMemoria() {
    uint8_t mem[16], pc, a, sta;
    uint32_t esc;
    cerrar();
    memcpy(mem, m.mem, sizeof mem); pc = m.pc; a = m.a; sta = m.sta; esc = m.escrituras;
    abrir();
    uint8_t tipo[16];
    clasificar(mem, tipo);
    char bpc[4], ba[5];
    binario(pc, 3, bpc); binario(a, 4, ba);
    linea("Memoria (%s) · STA guardó A %lu %s", programa, (unsigned long)esc, esc == 1 ? "vez" : "veces");
    linea("El ESP32 lee de la protoboard: PC = %s (instrucción %u), A = %s, /STA = %u", bpc, (unsigned)pc, ba, (unsigned)sta);
    for (uint8_t i = 0; i < 16; i++) {
      char bi[5], bv[5], txt[12];
      binario(i, 4, bi); binario(mem[i], 4, bv);
      if (tipo[i] == 1) desensamblar(mem[i], i < 15 ? mem[i + 1] : 0, txt, sizeof txt);
      else snprintf(txt, sizeof txt, "%s", tipo[i] == 2 ? "operando" : "dato");
      linea("%c %2u · %s   %s  %s", (i >> 1) == pc ? '>' : ' ', (unsigned)i, bi, bv, txt);
    }
    linea("(> marca la instrucción que pide el PC)");
  }

  // Ejecuta una línea del monitor serie. Devuelve true si la memoria cambió y hay que guardarla en la flash.
  bool comando(const char *texto) {
    char l[220];
    strncpy(l, texto, sizeof l - 1);
    l[sizeof l - 1] = 0;
    recortar(l);
    if (!*l) return false;
    char *resto = l;
    while (*resto && !isspace((unsigned char)*resto)) resto++;
    if (*resto) *resto++ = 0;
    recortar(resto);
    const char *cmd = l;

    if (igualSinMayusculas(cmd, "ayuda") || !strcmp(cmd, "?") || igualSinMayusculas(cmd, "help")) { ayuda(); return false; }
    if (igualSinMayusculas(cmd, "programas")) { listarProgramas(); return false; }
    if (igualSinMayusculas(cmd, "mem")) { mostrarMemoria(); return false; }
    if (igualSinMayusculas(cmd, "traza")) {
      traza = !traza;
      linea("%s", traza ? "Traza encendida: cada cambio del PC y cada STA. Escribe «traza» otra vez para apagarla." : "Traza apagada.");
      return false;
    }
    if (igualSinMayusculas(cmd, "cargar")) {
      if (!*resto) { linea("Uso: cargar N (1 a %u) o cargar P1_SUMA", (unsigned)N_PROGRAMAS); return false; }
      const int i = buscarPrograma(resto);
      if (i < 0) { linea("No hay un programa «%s». Escribe «programas» para ver la lista.", resto); return false; }
      reemplazar(PROGRAMAS[i].palabras);
      ponerPrograma(PROGRAMAS[i].clave);
      char b[5];
      binario(PROGRAMAS[i].out, 4, b);
      linea("Cargado el programa %d (%s): %s", i + 1, PROGRAMAS[i].clave, PROGRAMAS[i].titulo);
      linea("  %s", PROGRAMAS[i].fuente);
      linea("OUT esperado: %s. Con AUTO en 0, pulsa RESET; después avanza con PASO o pon AUTO en 1.", b);
      return true;
    }
    if (igualSinMayusculas(cmd, "asm")) {
      Ensamblado r;
      ensamblar(resto, r);
      if (r.ok && !r.instrucciones) { r.ok = false; snprintf(r.error, sizeof r.error, "Escribe al menos una instrucción"); }
      if (!r.ok) { linea("Error: %s. La memoria no cambió.", r.error); return false; }
      reemplazar(r.palabras);
      ponerPrograma("asm");
      linea("Ensamblado: %u %s", (unsigned)r.instrucciones, r.instrucciones == 1 ? "instrucción" : "instrucciones");
      for (uint8_t k = 0; k < r.instrucciones; k++) {
        char txt[12];
        desensamblar(r.palabras[2 * k], r.palabras[2 * k + 1], txt, sizeof txt);
        linea("  %u: %s", (unsigned)k, txt);
      }
      linea("Cargado. Con AUTO en 0, pulsa RESET; después avanza con PASO o pon AUTO en 1.");
      return true;
    }
    if (igualSinMayusculas(cmd, "poner")) {
      char p[40] = "", v[40] = "";
      const char *s = resto;
      size_t i = 0;
      while (*s && !isspace((unsigned char)*s) && i < sizeof p - 1) p[i++] = *s++;
      p[i] = 0;
      while (*s && isspace((unsigned char)*s)) s++;
      strncpy(v, s, sizeof v - 1);
      v[sizeof v - 1] = 0;
      recortar(v);
      const int dir = numero(p), val = numero(v);
      if (dir < 0 || dir > 15 || val < 0 || val > 15 || tieneEspacios(v)) { linea("Uso: poner P V, con P y V de 0 a 15 (por ejemplo: poner 15 3 o poner 15 0b0011)"); return false; }
      cerrar(); m.mem[dir] = (uint8_t)val; abrir();
      ponerPrograma("a mano");
      char b[5];
      binario((uint8_t)val, 4, b);
      linea("Posición %d = %s (%d).", dir, b, val);
      return true;
    }
    if (igualSinMayusculas(cmd, "borrar")) {
      const uint8_t ceros[16] = { 0 };
      reemplazar(ceros);
      ponerPrograma("ninguno");
      linea("Memoria en 0.");
      return true;
    }
    linea("Comando desconocido: «%s». Escribe «ayuda» para ver los comandos.", cmd);
    return false;
  }
};

}  // namespace memoria
