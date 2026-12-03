// Generado por herramientas/generar-diseno.mjs con el ensamblador del simulador. No editar a mano.
// Las pruebas del ESP32 comprueban que su ensamblador da las mismas palabras a partir del texto.
#pragma once
#include <stdint.h>

struct ProgramaPrueba {
  const char *clave;
  const char *titulo;
  const char *fuente;
  uint8_t palabras[16];
  uint8_t out;        // valor esperado en los LEDs OUT al terminar
  uint8_t pulsos;     // pulsos de reloj hasta que HLT lo detiene
};

const ProgramaPrueba PROGRAMAS[] = {
  { "P1_SUMA", "Programa 1: 5 + 3", "LDA 14; LDB 15; ADD; OUT; HLT; 14=5; 15=3", { 0, 14, 1, 15, 10, 0, 5, 0, 6, 0, 0, 0, 0, 0, 5, 3 }, 8, 9 },
  { "P2_AND", "Programa 2: 1111 AND 0101", "LDA 14; LDB 15; AND; OUT; HLT; 14=15; 15=5", { 0, 14, 1, 15, 8, 8, 5, 0, 6, 0, 0, 0, 0, 0, 15, 5 }, 5, 9 },
  { "P2_OR", "Programa 2: 1111 OR 0101", "LDA 14; LDB 15; OR; OUT; HLT; 14=15; 15=5", { 0, 14, 1, 15, 8, 14, 5, 0, 6, 0, 0, 0, 0, 0, 15, 5 }, 15, 9 },
  { "P2_XOR", "Programa 2: 1111 XOR 0101", "LDA 14; LDB 15; XOR; OUT; HLT; 14=15; 15=5", { 0, 14, 1, 15, 8, 6, 5, 0, 6, 0, 0, 0, 0, 0, 15, 5 }, 10, 9 },
  { "P3_JZ_SALTA", "Programa 3: JZ salta (7 − 7 = 0)", "LDA 14; OUT; LDB 15; SUB; JZ 12; OUT; HLT; 14=7; 15=7", { 0, 14, 5, 0, 1, 15, 11, 0, 4, 12, 5, 0, 6, 0, 7, 7 }, 7, 11 },
  { "P3_JZ_NO_SALTA", "Programa 3: JZ no salta (7 − 5 = 2)", "LDA 14; OUT; LDB 15; SUB; JZ 12; OUT; HLT; 14=7; 15=5", { 0, 14, 5, 0, 1, 15, 11, 0, 4, 12, 5, 0, 6, 0, 7, 5 }, 2, 13 },
  { "CUENTA_ATRAS", "Cuenta atrás de 3 a 0 con JZ y JMP", "LDA 14; LDB 15; SUB; OUT; JZ 12; JMP 4; HLT; 14=3; 15=1", { 0, 14, 1, 15, 11, 0, 5, 0, 4, 12, 3, 4, 6, 0, 3, 1 }, 0, 27 },
  { "STA_LDA", "STA y LDA: guardar en memoria y volver a leer", "LDA 14; STA 15; LDB 15; ADD; OUT; HLT; 14=3", { 0, 14, 2, 15, 1, 15, 10, 0, 5, 0, 6, 0, 0, 0, 3, 0 }, 6, 11 },
  { "STA_OPERANDO", "STA en el operando libre de ADD (posición 7)", "LDA 15; STA 7; LDB 7; ADD; OUT; HLT; 15=9", { 0, 15, 2, 7, 1, 7, 10, 0, 5, 0, 6, 0, 0, 0, 0, 9 }, 2, 11 },
  { "JMP", "JMP: salto incondicional", "JMP 6; HLT; HLT; LDA 15; OUT; HLT; 15=10", { 3, 6, 6, 0, 6, 0, 0, 15, 5, 0, 6, 0, 0, 0, 0, 10 }, 10, 7 },
  { "LOGICA", "NAND, NOT y XNOR", "LDA 14; LDB 15; NAND; NOT; XNOR; OUT; HLT; 14=12; 15=10", { 0, 14, 1, 15, 8, 7, 8, 5, 8, 9, 5, 0, 6, 0, 12, 10 }, 13, 13 },
  { "RESTA_NEG", "Resta negativa: 3 − 5", "LDA 14; LDB 15; SUB; OUT; HLT; 14=3; 15=5", { 0, 14, 1, 15, 11, 0, 5, 0, 6, 0, 0, 0, 0, 0, 3, 5 }, 14, 9 },
  { "ACARREO_CERO", "Acarreo y cero: 1111 + 0001", "LDA 14; LDB 15; ADD; OUT; HLT; 14=15; 15=1", { 0, 14, 1, 15, 10, 0, 5, 0, 6, 0, 0, 0, 0, 0, 15, 1 }, 0, 9 }
};
const uint8_t N_PROGRAMAS = 13;
