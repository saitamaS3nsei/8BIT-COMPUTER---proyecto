// Generado por herramientas/generar-diseno.mjs a partir de la netlist. No editar a mano.
// Número de GPIO de cada señal. Las entradas llegan de salidas 74LS por una resistencia de 10 kΩ en serie;
// las salidas van directo a entradas 74LS, que leen 3.3 V como 1.
#pragma once
#include <stdint.h>

// Entradas
const uint8_t PIN_PC[3] = { 36, 39, 34 };   // PC0, PC1, PC2: número de instrucción (0 a 7)
const uint8_t PIN_A[4] = { 35, 32, 33, 25 };   // A0 a A3: registro A (lo que guarda STA)
const uint8_t PIN_STA = 26;                 // /STA: vale 0 mientras se ejecuta STA

// Salidas
const uint8_t PIN_OP[4] = { 23, 22, 21, 19 };    // código de la instrucción, al IR
const uint8_t PIN_OPR[4] = { 18, 5, 17, 16 };   // operando: dirección, destino de salto o tabla de verdad
const uint8_t PIN_DAT[4] = { 4, 27, 14, 13 };   // dato de la posición del operando, al bus por el 74LS157
