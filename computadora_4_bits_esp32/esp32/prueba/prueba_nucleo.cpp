// Prueba del núcleo del programa memoria_esp32 en la computadora, sin ESP32.
// Uso (desde esta carpeta):
//   g++ -std=c++11 -Wall -Wextra -o prueba_nucleo prueba_nucleo.cpp && ./prueba_nucleo
//
// 1. El ensamblador, el texto de cada código y el de la memoria dan lo mismo que el simulador (casos_ensamblador.h,
//    generado desde simulador/js/nucleo/ensamblador.js).
// 2. Cada programa de prueba corre en un modelo de la CPU que hace lo mismo que las compuertas, fase por fase, y que
//    solo ve lo que entrega el ESP32 (Memoria::paso). OUT y los pulsos hasta HLT deben coincidir con programas.h,
//    con los registros en 0 y en 1111 al empezar (RESET no los borra).
// 3. STA guarda A una sola vez por flanco de /STA y solo si la instrucción del PC es STA.
// 4. Los comandos del monitor serie.
#include <cstdio>
#include <cstring>
#include <string>
#include "../memoria_esp32/nucleo.h"
#include "casos_ensamblador.h"

using namespace memoria;

static int fallos = 0;
static void ok(bool c, const std::string &msg) {
  printf("%s %s\n", c ? "PASS" : "FAIL", msg.c_str());
  if (!c) fallos++;
}
static std::string palabras(const uint8_t *p) {
  std::string s;
  for (int i = 0; i < 16; i++) { char b[5]; binario(p[i], 4, b); s += (i ? " " : ""); s += b; }
  return s;
}

// ---------------------------------------------------------------- Modelo de la CPU (las compuertas)
// ALU: el 74LS283 suma A con B (invertido si el bit 0 del código vale 1, más 1 de acarreo); los 74LS151 eligen la
// suma (bit 1 del código en 1) o la tabla de verdad del operando aplicada a cada bit. Banderas como en el 74LS173:
// bit 0 = /Z, bit 1 = C, bit 2 = N, bit 3 = Z.
static void alu(uint8_t op, uint8_t a, uint8_t b, uint8_t f, uint8_t &r, uint8_t &flags) {
  const unsigned arit = (op >> 1) & 1, resta = op & 1;
  const unsigned s = a + (resta ? (~b & 15u) : b) + resta;
  r = s & 15;
  if (!arit) {
    r = 0;
    for (int i = 0; i < 4; i++) r |= ((f >> ((((b >> i) & 1) << 1) | ((a >> i) & 1))) & 1) << i;
  }
  const unsigned z = r == 0, c = (s >> 4) & 1, n = (r >> 3) & 1;
  flags = (uint8_t)((z ^ 1) | (c << 1) | (n << 2) | (z << 3));
}

struct Cpu {
  Memoria &m;
  Salidas s;
  uint8_t pc, fase, ir, a, b, out, flags;
  bool detenida;
  Cpu(Memoria &mem, uint8_t regs) : m(mem), pc(0), fase(0), ir(regs), a(regs), b(regs), out(regs), flags(regs), detenida(false) { leer(); }
  // /STA es una salida del 74LS138: vale 0 solo en la fase T1 de STA.
  uint8_t sta() const { return fase == 1 && ir == OP_STA ? 0 : 1; }
  void leer() { s = m.paso(pc, a, sta()); }
  void pulso() {
    if (detenida) return;
    if (fase == 0) {
      // Fin de T0: el IR guarda el código que entrega el ESP32. Empieza T1: /STA puede bajar y el ESP32 guarda A.
      ir = s.op;
      fase = 1;
      leer();
      if (ir == OP_HLT) detenida = true;   // HLT apaga el reloj en cuanto empieza su T1
      return;
    }
    // Fin de T1: A, B, OUT y las banderas cargan; el PC avanza o carga el destino (bits 1 a 3 del operando).
    uint8_t nuevo = (pc + 1) & 7;
    if (ir >= 8) alu(ir, a, b, s.opr, a, flags);
    else if (ir == OP_LDA) a = s.dat;
    else if (ir == OP_LDB) b = s.dat;
    else if (ir == OP_JMP) nuevo = s.opr >> 1;
    else if (ir == OP_JZ) { if ((flags >> 3) & 1) nuevo = s.opr >> 1; }
    else if (ir == OP_OUT) out = a;
    pc = nuevo;
    fase = 0;
    leer();
  }
};

// ---------------------------------------------------------------- Monitor serie
static std::string salida;
static void capturar(const char *l) { salida += l; salida += '\n'; }
static int bloqueos = 0, abiertos = 0;
static void bloquear() { bloqueos++; }
static void desbloquear() { abiertos++; }
static bool contiene(const std::string &t, const char *s) { return t.find(s) != std::string::npos; }
static int veces(const std::string &t, const char *s) {
  int n = 0;
  for (size_t i = t.find(s); i != std::string::npos; i = t.find(s, i + 1)) n++;
  return n;
}

int main() {
  // 1. Ensamblador, desensamblador y texto de la memoria, contra el simulador.
  {
    int malos = 0;
    std::string detalle;
    for (unsigned i = 0; i < N_CASOS_ENSAMBLADOR; i++) {
      const CasoEnsamblador &c = CASOS_ENSAMBLADOR[i];
      Ensamblado r;
      ensamblar(c.texto, r);
      const bool igual = r.ok == c.ok && (c.ok ? !memcmp(r.palabras, c.palabras, 16) : !strcmp(r.error, c.error));
      if (!igual && !malos++) detalle = std::string(" | «") + c.texto + "»: ESP32 " + (r.ok ? palabras(r.palabras) : r.error) + " / simulador " + (c.ok ? palabras(c.palabras) : c.error);
    }
    ok(!malos, "Ensamblador: los " + std::to_string(N_CASOS_ENSAMBLADOR) + " casos dan lo mismo que en el simulador (palabras y mensajes de error)" + detalle);
    int distintos = 0;
    for (int op = 0; op < 16; op++) for (int opr = 0; opr < 16; opr++) {
      char t[12];
      desensamblar((uint8_t)op, (uint8_t)opr, t, sizeof t);
      if (strcmp(t, DESENSAMBLADO[op][opr])) distintos++;
    }
    ok(!distintos, "Desensamblador: los 256 pares de código y operando se leen igual que en el simulador");
    int difMem = 0;
    for (uint8_t p = 0; p < N_PROGRAMAS; p++) {
      uint8_t tipo[16];
      clasificar(PROGRAMAS[p].palabras, tipo);
      for (int i = 0; i < 16; i++) {
        char t[12];
        if (tipo[i] == 1) desensamblar(PROGRAMAS[p].palabras[i], i < 15 ? PROGRAMAS[p].palabras[i + 1] : 0, t, sizeof t);
        else snprintf(t, sizeof t, "%s", tipo[i] == 2 ? "operando" : "dato");
        if (strcmp(t, TEXTO_MEMORIA[p][i])) difMem++;
      }
    }
    ok(!difMem, "Texto de la memoria («mem»): las 16 posiciones de los 13 programas se clasifican igual que en el simulador");
  }

  // 2. Los programas de prueba en el modelo de la CPU, que solo ve lo que entrega el ESP32.
  for (uint8_t p = 0; p < N_PROGRAMAS; p++) {
    const ProgramaPrueba &prog = PROGRAMAS[p];
    std::string res;
    bool bien = true;
    for (uint8_t regs : { (uint8_t)0, (uint8_t)15 }) {
      Memoria m;
      m.cargar(prog.palabras);
      Cpu cpu(m, regs);
      int pulsos = 0;
      while (!cpu.detenida && pulsos < 300) { cpu.pulso(); pulsos++; }
      char b[5];
      binario(cpu.out, 4, b);
      if (cpu.out != prog.out || pulsos != prog.pulsos) bien = false;
      if (regs == 0) res = std::string("OUT = ") + b + ", HLT en el pulso " + std::to_string(pulsos) + ", STA guardó " + std::to_string(m.escrituras);
    }
    ok(bien, std::string(prog.clave) + ": " + res);
  }

  // 3. STA: una sola vez por flanco y solo con la instrucción STA.
  {
    Memoria m;
    const uint8_t prog[16] = { OP_STA, 9, OP_LDA, 9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 };
    m.cargar(prog);
    m.paso(0, 5, 1);
    const Salidas s1 = m.paso(0, 5, 0);       // baja /STA: guarda A = 5 en la posición 9
    const Salidas s2 = m.paso(0, 7, 0);       // sigue en 0 y A cambia: no vuelve a guardar
    m.paso(0, 7, 1);
    const Salidas s3 = m.paso(0, 7, 0);       // otro flanco: guarda 7
    m.paso(1, 3, 1);
    const Salidas s4 = m.paso(1, 3, 0);       // /STA baja con LDA en el PC (un pico): no guarda
    ok(s1.escribio && s1.dir == 9 && s1.valor == 5 && !s2.escribio && s3.escribio && m.mem[9] == 7 && !s4.escribio && m.escrituras == 2 && s4.dat == 7,
       "STA: guarda A al bajar /STA, una sola vez por flanco, y no guarda si la instrucción del PC no es STA");
    const Salidas s5 = m.paso(1, 0, 1);
    ok(s5.op == OP_LDA && s5.opr == 9 && s5.dat == 7, "Con el PC en 1 entrega código 0000 (LDA), operando 1001 y el dato de la posición 9 (0111)");
  }

  // 4. Comandos del monitor serie.
  {
    Memoria m;
    Consola con(m, capturar, bloquear, desbloquear);
    auto cmd = [&](const char *t) { salida.clear(); return con.comando(t); };
    bool g = cmd("cargar 1");
    ok(g && !memcmp(m.mem, PROGRAMAS[0].palabras, 16) && contiene(salida, "Programa 1: 5 + 3") && contiene(salida, "RESET") && !strcmp(con.programa, "P1_SUMA"),
       "«cargar 1» carga el Programa 1, pide guardarlo en la flash y recuerda pulsar RESET");
    g = cmd("CARGAR p2_xor");
    ok(g && !memcmp(m.mem, PROGRAMAS[3].palabras, 16), "«cargar» también acepta el nombre del programa, en mayúsculas o minúsculas");
    const uint8_t antes[16] = { 0 };
    uint8_t copia[16];
    memcpy(copia, m.mem, 16);
    g = cmd("cargar 99");
    ok(!g && contiene(salida, "No hay un programa") && !memcmp(m.mem, copia, 16), "«cargar 99» avisa que no existe y no toca la memoria");
    g = cmd("cargar");
    ok(!g && contiene(salida, "Uso: cargar N (1 a 13)"), "«cargar» sin número explica cómo se usa");
    g = cmd("asm LDA 14; JMP 5");
    ok(!g && contiene(salida, "Error: «JMP 5»: el destino de un salto debe ser par") && !memcmp(m.mem, copia, 16),
       "«asm» con un error lo explica y no toca la memoria: " + salida.substr(0, salida.size() - 1));
    g = cmd("asm   LDA 15; STA 7; LDB 7; ADD; OUT; HLT; 15=9  ");
    ok(g && !memcmp(m.mem, PROGRAMAS[8].palabras, 16) && contiene(salida, "6 instrucciones") && contiene(salida, "1: STA 7") && !strcmp(con.programa, "asm"),
       "«asm» ensambla, lista las instrucciones y carga el programa");
    g = cmd("asm");
    ok(!g && contiene(salida, "Escribe al menos una instrucción"), "«asm» sin texto no borra la memoria");
    salida.clear();
    m.paso(3, 5, 1);
    cmd("mem");
    ok(contiene(salida, "  0 · 0000   0000  LDA 15") && contiene(salida, ">  6 · 0110   1010  ADD") && contiene(salida, "PC = 011 (instrucción 3), A = 0101, /STA = 1") && veces(salida, " · ") >= 16,
       "«mem» muestra las 16 posiciones, marca la instrucción del PC y lo que lee de la protoboard");
    g = cmd("poner 15 0b0011");
    ok(g && m.mem[15] == 3 && !strcmp(con.programa, "a mano"), "«poner 15 0b0011» cambia una posición");
    g = cmd("poner 16 3");
    ok(!g && contiene(salida, "Uso: poner P V") && m.mem[15] == 3, "«poner» con una posición fuera de 0 a 15 explica cómo se usa");
    cmd("traza");
    const bool t1 = con.traza;
    cmd("traza");
    ok(t1 && !con.traza && contiene(salida, "Traza apagada"), "«traza» se enciende y se apaga");
    g = cmd("borrar");
    ok(g && !memcmp(m.mem, antes, 16) && !strcmp(con.programa, "ninguno"), "«borrar» pone la memoria en 0");
    cmd("programas");
    ok(veces(salida, "OUT esperado") == N_PROGRAMAS && contiene(salida, " 1. Programa 1: 5 + 3") && contiene(salida, "13. "), "«programas» lista los 13 programas de prueba, numerados");
    cmd("ayuda");
    ok(contiene(salida, "cargar N") && contiene(salida, "asm TEXTO") && contiene(salida, "traza"), "«ayuda» explica los comandos");
    g = cmd("xyz 1");
    ok(!g && contiene(salida, "Comando desconocido: «xyz»"), "Un comando desconocido lo dice y sugiere «ayuda»");
    g = cmd("   \r");
    ok(!g && salida.empty(), "Una línea vacía no hace nada");
    ok(bloqueos > 0 && bloqueos == abiertos, "La consola siempre cierra el cerrojo que abre (" + std::to_string(bloqueos) + " veces)");
    char t[160];
    const Evento e1 = { 0, 3, OP_ADD, 0, 5, 0, 0 }, e2 = { 1, 1, OP_STA, 15, 3, 15, 3 };
    textoEvento(e1, t, sizeof t);
    std::string a = t;
    textoEvento(e2, t, sizeof t);
    ok(a == "PC 011 · instrucción 3: código 1010, operando 0000, dato 0101 · ADD" && std::string(t) == "  STA: guarda A = 0011 en la posición 15",
       "Traza: «" + a + "» y «" + t + "»");
  }

  if (fallos) printf("\n%d prueba(s) fallaron\n", fallos);
  else printf("\nTodas las pruebas del núcleo del ESP32 pasan\n");
  return fallos ? 1 : 0;
}
