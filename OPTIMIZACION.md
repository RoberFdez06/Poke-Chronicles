# Optimización: que vaya mucho más rápido y haga exactamente lo mismo

Rama `velocidad` (sale de `main` ya con el rediseño). Un commit por mejora, para poder deshacer una sola.

## Cómo se mide

`npm run build && node scripts/medir.mjs [arranque|pantallas|partida|salas|fotograma|corte]`. Siempre la misma prueba: mismo azar,
mismos datos, línea de 10 Mb/s con 40 ms, y la mediana de 3. PokeAPI y los sprites salen de una copia en disco. Todo lo que
quiera salir a otro sitio se corta (`corte` lo comprueba con datos inventados: ni Firestore ni las cuentas reciben nada).
La construcción de las medidas lleva una configuración de Firebase inventada; nunca la de verdad.

No hay analítica en la web, así que no existen datos de los jugadores. Como referencia real: en el PC de Roberto, con la web
publicada, entrar en una partida tardó 3,2 s (26/12).

## Medida de partida (26/12, commit a4cd0a0)

| Qué | Hoy | Cuántas veces pasa |
|---|---:|---|
| Entrar en una partida | 3720 ms | cada partida |
| Cambiar de piso (lo mismo por dentro) | 2977 ms | 4 veces por partida; en Infinito y Torre, sin parar |
| Entrar en la Defensa de torres | 3121 ms | cada nivel |
| Abrir la web, primera visita | 2221 ms (1320 KB) | cada jugador nuevo y tras cada versión |
| Abrir la web otra vez | 862 ms | cada día |
| Mejoras, con sus dibujos | 1549 ms | a menudo |
| Menú, con los Pokémon paseando | 1169 ms (2 MB) | al abrir y tras cada partida |
| Pokédex, con sus dibujos | 955 ms | a menudo |
| Gacha, con su estrella | 321 ms | a menudo |
| Elegir Pokémon, con sus dibujos | 303 ms (2 MB) | cada partida |
| Resto de pantallas | 7-86 ms | — |
| Entrar en una sala | 8 ms (la peor, 120) | 10 por piso |
| Un fotograma con 30 enemigos | 6,7 ms de lógica y 2,4 de dibujo | 60 por segundo |
| `npm test` | 63 s | al programar |
| `tsc` + `vite build` | 8,5 s + 11,5 s | al publicar |

Base de datos: una sola lectura al entrar (el documento del jugador) y una escritura juntada cada 1,5 s. No hay consultas por
fila ni repetidas. Sin funciones de servidor.

## Lista, por lo que más se nota (tiempo × veces)

| # | Qué lo hace lento | Dónde | Hoy | Estado |
|---|---|---|---:|---|
| 1 | Entrar en partida y cambiar de piso: ficha, movimientos, enemigos, guardianes y ayudantes se piden en cadena a PokeAPI, y luego sprites, `AnimData.xml` y hojas en otras tres tandas | `GameScene`, `pokeapi.ts`, `pmdSprites.ts` | 3720 ms | pendiente |
| 2 | Cada ficha de PokeAPI pesa 200-500 KB y se usa 1 KB | `pokeapi.ts` | 2-3,7 MB por pantalla | pendiente |
| 3 | Defensa de torres: 142 peticiones en varias tandas antes de empezar | `TowerDefenseScene` | 3121 ms | pendiente |
| 4 | Primera visita: un solo fichero de 3,5 MB con las 38 pantallas; se espera a Firebase (950 KB) antes de pintar nada | `main.ts`, `cloud.ts` | 2221 ms | pendiente |
| 5 | Menú, Mejoras, Pokédex, Gacha y Elegir: los dibujos esperan a las fichas | escenas | 300-1549 ms | pendiente |
| 6 | Construir el piso entero de golpe (procesador) | `GameScene.startFloor`, `ui/art` | por medir | pendiente |
| 7 | La peor sala al entrar | `GameScene.enterRoom` | 120 ms | pendiente |
| 8 | Las pruebas de lógica | `tests/` | 63 s | pendiente |
