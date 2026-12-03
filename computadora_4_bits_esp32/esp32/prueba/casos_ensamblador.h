// Generado por herramientas/generar-diseno.mjs con el ensamblador del simulador. No editar a mano.
// prueba_nucleo.cpp exige que el núcleo del ESP32 (memoria_esp32/nucleo.h) dé exactamente lo mismo.
#pragma once
#include <stdint.h>

// Texto, si se ensambla, las 16 palabras y el mensaje de error.
struct CasoEnsamblador { const char *texto; bool ok; uint8_t palabras[16]; const char *error; };
const CasoEnsamblador CASOS_ENSAMBLADOR[] = {
  { "LDA 14; LDB 15; ADD; OUT; HLT; 14=5; 15=3", true, { 0, 14, 1, 15, 10, 0, 5, 0, 6, 0, 0, 0, 0, 0, 5, 3 }, "" },
  { "LDA 14; LDB 15; AND; OUT; HLT; 14=15; 15=5", true, { 0, 14, 1, 15, 8, 8, 5, 0, 6, 0, 0, 0, 0, 0, 15, 5 }, "" },
  { "LDA 14; LDB 15; OR; OUT; HLT; 14=15; 15=5", true, { 0, 14, 1, 15, 8, 14, 5, 0, 6, 0, 0, 0, 0, 0, 15, 5 }, "" },
  { "LDA 14; LDB 15; XOR; OUT; HLT; 14=15; 15=5", true, { 0, 14, 1, 15, 8, 6, 5, 0, 6, 0, 0, 0, 0, 0, 15, 5 }, "" },
  { "LDA 14; OUT; LDB 15; SUB; JZ 12; OUT; HLT; 14=7; 15=7", true, { 0, 14, 5, 0, 1, 15, 11, 0, 4, 12, 5, 0, 6, 0, 7, 7 }, "" },
  { "LDA 14; OUT; LDB 15; SUB; JZ 12; OUT; HLT; 14=7; 15=5", true, { 0, 14, 5, 0, 1, 15, 11, 0, 4, 12, 5, 0, 6, 0, 7, 5 }, "" },
  { "LDA 14; LDB 15; SUB; OUT; JZ 12; JMP 4; HLT; 14=3; 15=1", true, { 0, 14, 1, 15, 11, 0, 5, 0, 4, 12, 3, 4, 6, 0, 3, 1 }, "" },
  { "LDA 14; STA 15; LDB 15; ADD; OUT; HLT; 14=3", true, { 0, 14, 2, 15, 1, 15, 10, 0, 5, 0, 6, 0, 0, 0, 3, 0 }, "" },
  { "LDA 15; STA 7; LDB 7; ADD; OUT; HLT; 15=9", true, { 0, 15, 2, 7, 1, 7, 10, 0, 5, 0, 6, 0, 0, 0, 0, 9 }, "" },
  { "JMP 6; HLT; HLT; LDA 15; OUT; HLT; 15=10", true, { 3, 6, 6, 0, 6, 0, 0, 15, 5, 0, 6, 0, 0, 0, 0, 10 }, "" },
  { "LDA 14; LDB 15; NAND; NOT; XNOR; OUT; HLT; 14=12; 15=10", true, { 0, 14, 1, 15, 8, 7, 8, 5, 8, 9, 5, 0, 6, 0, 12, 10 }, "" },
  { "LDA 14; LDB 15; SUB; OUT; HLT; 14=3; 15=5", true, { 0, 14, 1, 15, 11, 0, 5, 0, 6, 0, 0, 0, 0, 0, 3, 5 }, "" },
  { "LDA 14; LDB 15; ADD; OUT; HLT; 14=15; 15=1", true, { 0, 14, 1, 15, 10, 0, 5, 0, 6, 0, 0, 0, 0, 0, 15, 1 }, "" },
  { "JMP 5", false, { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "«JMP 5»: el destino de un salto debe ser par (cada instrucción empieza en una posición par)" },
  { "LDA 16", false, { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "«LDA 16»: LDA necesita una posición de 0 a 15" },
  { "ADD 3", false, { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "«ADD 3»: ADD no lleva operando" },
  { "FOO", false, { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "«FOO»: instrucción desconocida" },
  { "LDA 14; 1=3", false, { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "«1=3»: la posición 1 es el operando de LDA 14" },
  { "NOP;NOP;NOP;NOP;NOP;NOP;NOP;NOP;NOP", false, { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "Hay más de 8 instrucciones: la memoria tiene 16 posiciones y cada instrucción ocupa 2" },
  { "LDA 14; 0=3", false, { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "«0=3»: la posición 0 es el código de la instrucción 1" },
  { "LOG", false, { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "«LOG»: LOG necesita una tabla de verdad de 0 a 15" },
  { "LOG 0b1x", false, { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "«LOG 0b1x»: LOG necesita una tabla de verdad de 0 a 15" },
  { "LOG 0b1001", true, { 8, 9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "" },
  { "AND 3", false, { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "«AND 3»: AND no lleva operando" },
  { "lda 0b1110 # comentario; out; hlt; 14=0B0101", true, { 0, 14, 5, 0, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 0 }, "" },
  { "A B C", false, { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "«A B C»: sobra texto" },
  { "5=", false, { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "«5=»: instrucción desconocida" },
  { "=5", false, { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "«=5»: instrucción desconocida" },
  { "1=2=3", false, { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "«1=2=3»: la posición debe ir de 0 a 15" },
  { "LDA 14; LDB 15; ADD; OUT; HLT; 14 = 5 ; 15=3", true, { 0, 14, 1, 15, 10, 0, 5, 0, 6, 0, 0, 0, 0, 0, 5, 3 }, "" },
  { "JZ 12\nOUT\r\nHLT", true, { 4, 12, 5, 0, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "" },
  { "LDA 007", false, { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "«LDA 007»: LDA necesita una posición de 0 a 15" },
  { "14=16", false, { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "«14=16»: el valor debe ir de 0 a 15" },
  { "STA 7; ADD; 3=1", true, { 2, 7, 10, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "" },
  { "LDA 14; 14=3; 14=4", true, { 0, 14, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 0 }, "" },
  { "# solo un comentario", true, { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "" },
  { "", true, { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, "" }
};
const unsigned N_CASOS_ENSAMBLADOR = 37;

// Texto de cada código (fila) con cada operando (columna).
const char *const DESENSAMBLADO[16][16] = {
  { "LDA 0", "LDA 1", "LDA 2", "LDA 3", "LDA 4", "LDA 5", "LDA 6", "LDA 7", "LDA 8", "LDA 9", "LDA 10", "LDA 11", "LDA 12", "LDA 13", "LDA 14", "LDA 15" },
  { "LDB 0", "LDB 1", "LDB 2", "LDB 3", "LDB 4", "LDB 5", "LDB 6", "LDB 7", "LDB 8", "LDB 9", "LDB 10", "LDB 11", "LDB 12", "LDB 13", "LDB 14", "LDB 15" },
  { "STA 0", "STA 1", "STA 2", "STA 3", "STA 4", "STA 5", "STA 6", "STA 7", "STA 8", "STA 9", "STA 10", "STA 11", "STA 12", "STA 13", "STA 14", "STA 15" },
  { "JMP 0", "JMP 1", "JMP 2", "JMP 3", "JMP 4", "JMP 5", "JMP 6", "JMP 7", "JMP 8", "JMP 9", "JMP 10", "JMP 11", "JMP 12", "JMP 13", "JMP 14", "JMP 15" },
  { "JZ 0", "JZ 1", "JZ 2", "JZ 3", "JZ 4", "JZ 5", "JZ 6", "JZ 7", "JZ 8", "JZ 9", "JZ 10", "JZ 11", "JZ 12", "JZ 13", "JZ 14", "JZ 15" },
  { "OUT", "OUT", "OUT", "OUT", "OUT", "OUT", "OUT", "OUT", "OUT", "OUT", "OUT", "OUT", "OUT", "OUT", "OUT", "OUT" },
  { "HLT", "HLT", "HLT", "HLT", "HLT", "HLT", "HLT", "HLT", "HLT", "HLT", "HLT", "HLT", "HLT", "HLT", "HLT", "HLT" },
  { "NOP", "NOP", "NOP", "NOP", "NOP", "NOP", "NOP", "NOP", "NOP", "NOP", "NOP", "NOP", "NOP", "NOP", "NOP", "NOP" },
  { "LOG 0000", "NOR", "LOG 0010", "LOG 0011", "LOG 0100", "NOT", "XOR", "NAND", "AND", "XNOR", "LOG 1010", "LOG 1011", "LOG 1100", "LOG 1101", "OR", "LOG 1111" },
  { "LOG 0000", "NOR", "LOG 0010", "LOG 0011", "LOG 0100", "NOT", "XOR", "NAND", "AND", "XNOR", "LOG 1010", "LOG 1011", "LOG 1100", "LOG 1101", "OR", "LOG 1111" },
  { "ADD", "ADD", "ADD", "ADD", "ADD", "ADD", "ADD", "ADD", "ADD", "ADD", "ADD", "ADD", "ADD", "ADD", "ADD", "ADD" },
  { "SUB", "SUB", "SUB", "SUB", "SUB", "SUB", "SUB", "SUB", "SUB", "SUB", "SUB", "SUB", "SUB", "SUB", "SUB", "SUB" },
  { "LOG 0000", "NOR", "LOG 0010", "LOG 0011", "LOG 0100", "NOT", "XOR", "NAND", "AND", "XNOR", "LOG 1010", "LOG 1011", "LOG 1100", "LOG 1101", "OR", "LOG 1111" },
  { "LOG 0000", "NOR", "LOG 0010", "LOG 0011", "LOG 0100", "NOT", "XOR", "NAND", "AND", "XNOR", "LOG 1010", "LOG 1011", "LOG 1100", "LOG 1101", "OR", "LOG 1111" },
  { "ADD", "ADD", "ADD", "ADD", "ADD", "ADD", "ADD", "ADD", "ADD", "ADD", "ADD", "ADD", "ADD", "ADD", "ADD", "ADD" },
  { "SUB", "SUB", "SUB", "SUB", "SUB", "SUB", "SUB", "SUB", "SUB", "SUB", "SUB", "SUB", "SUB", "SUB", "SUB", "SUB" }
};

// Lo que muestra la memoria de cada programa de prueba (mismo orden que PROGRAMAS en programas.h).
const char *const TEXTO_MEMORIA[13][16] = {
  { "LDA 14", "operando", "LDB 15", "operando", "ADD", "dato", "OUT", "dato", "HLT", "dato", "dato", "dato", "dato", "dato", "dato", "dato" },
  { "LDA 14", "operando", "LDB 15", "operando", "AND", "operando", "OUT", "dato", "HLT", "dato", "dato", "dato", "dato", "dato", "dato", "dato" },
  { "LDA 14", "operando", "LDB 15", "operando", "OR", "operando", "OUT", "dato", "HLT", "dato", "dato", "dato", "dato", "dato", "dato", "dato" },
  { "LDA 14", "operando", "LDB 15", "operando", "XOR", "operando", "OUT", "dato", "HLT", "dato", "dato", "dato", "dato", "dato", "dato", "dato" },
  { "LDA 14", "operando", "OUT", "dato", "LDB 15", "operando", "SUB", "dato", "JZ 12", "operando", "OUT", "dato", "HLT", "dato", "dato", "dato" },
  { "LDA 14", "operando", "OUT", "dato", "LDB 15", "operando", "SUB", "dato", "JZ 12", "operando", "OUT", "dato", "HLT", "dato", "dato", "dato" },
  { "LDA 14", "operando", "LDB 15", "operando", "SUB", "dato", "OUT", "dato", "JZ 12", "operando", "JMP 4", "operando", "HLT", "dato", "dato", "dato" },
  { "LDA 14", "operando", "STA 15", "operando", "LDB 15", "operando", "ADD", "dato", "OUT", "dato", "HLT", "dato", "dato", "dato", "dato", "dato" },
  { "LDA 15", "operando", "STA 7", "operando", "LDB 7", "operando", "ADD", "dato", "OUT", "dato", "HLT", "dato", "dato", "dato", "dato", "dato" },
  { "JMP 6", "operando", "dato", "dato", "dato", "dato", "LDA 15", "operando", "OUT", "dato", "HLT", "dato", "dato", "dato", "dato", "dato" },
  { "LDA 14", "operando", "LDB 15", "operando", "NAND", "operando", "NOT", "operando", "XNOR", "operando", "OUT", "dato", "HLT", "dato", "dato", "dato" },
  { "LDA 14", "operando", "LDB 15", "operando", "SUB", "dato", "OUT", "dato", "HLT", "dato", "dato", "dato", "dato", "dato", "dato", "dato" },
  { "LDA 14", "operando", "LDB 15", "operando", "ADD", "dato", "OUT", "dato", "HLT", "dato", "dato", "dato", "dato", "dato", "dato", "dato" }
};
