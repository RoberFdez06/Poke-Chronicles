# Optimización: que vaya mucho más rápido y haga exactamente lo mismo

Rama `velocidad` (sale de `main` ya con el rediseño). Un commit por mejora, para poder deshacer una sola.

## Cómo se mide

`npm run build && node scripts/medir.mjs [arranque|pantallas|dibujos|partida|bajar|salas|fotograma|corte]`. Siempre la misma prueba: mismo azar,
mismos datos, línea de 10 Mb/s con 40 ms, y la mediana de 3. PokeAPI y los sprites salen de una copia en disco. Todo lo que
quiera salir a otro sitio se corta (`corte` lo comprueba con datos inventados: ni Firestore ni las cuentas reciben nada).
La construcción de las medidas lleva una configuración de Firebase inventada; nunca la de verdad.

No hay analítica en la web, así que no existen datos de los jugadores. Como referencia real: en el PC de Roberto, con la web
publicada, entrar en una partida tardó 3,2 s (26/12).

## Resultado (27/12, la misma máquina, antes `a4cd0a0` y después `velocidad`, mediana de 3)

| Qué | Antes | Ahora | ¿Lo nota una persona? | Cuántas veces pasa |
|---|---:|---:|---|---|
| Entrar en una partida | 3220 ms (98 peticiones, 3,7 MB) | 804 ms (62, 0,3 MB) | sí | cada partida |
| Bajar de piso, con la caída (1160 ms son la animación) | 3578 ms | 1646 ms | sí | 4 por partida; en Infinito y Torre, sin parar |
| Entrar en la Defensa de torres | 2707 ms | 874 ms | sí | cada nivel |
| Abrir la web, primera visita | 2137 ms (1320 KB) | 839 ms (462 KB) | sí | cada jugador nuevo y tras cada versión |
| Abrir la web otra vez | 888 ms | 560 ms | a veces | cada día |
| Elegir Pokémon, hasta verlos | 1547 ms | 575 ms | sí | cada partida |
| Gacha, hasta ver la estrella | 975 ms | 375 ms | sí | a menudo |
| Mejoras, hasta ver el Pokémon | 1377 ms | 671 ms | sí | a menudo |
| Menú, hasta ver a tus Pokémon | 1180 ms | 503 ms | sí | al abrir y tras cada partida |
| Pokédex, hasta verlos | 830 ms | 567 ms | a veces | a menudo |
| Registro de combate | 462 ms | 46 ms | a veces | pocas |
| Entrar en una sala, la peor | 110 ms | 76 ms | no | 10 por piso |
| Entrar en una sala, lo normal | 7 ms | 6 ms | no | 10 por piso |
| Un fotograma con 30 enemigos | 4,4 + 1,6 ms | 4,6 + 1,7 ms | no (igual) | 60 por segundo |
| Resto de pantallas | 7-86 ms | 7-93 ms | no (igual) | — |

La máquina de medir no tiene gráfica y pinta unos 12 fotogramas por segundo, así que cada paso de una descarga espera más que en
un PC: lo que vale es la comparación, no el número suelto.

Una pantalla empeora, y solo si se abre en el primer segundo tras el título: el menú de la Defensa (52 → 265 ms), porque su
código aún viene de camino. Yendo por los menús da tiempo de sobra.

## Medida de la víspera (26/12, `a4cd0a0`)

La primera, con la que se hizo la lista. Los números bailan de un día a otro, por eso el resultado repite el «antes» el mismo día.

| Qué | 26/12 |
|---|---:|
| Entrar en una partida | 3720 ms |
| Volver a entrar o cambiar de piso | 2977 ms |
| Entrar en la Defensa de torres | 3121 ms |
| Abrir la web, primera visita / otra vez | 2221 / 862 ms |
| `npm test` | 63 s |
| `tsc` + `vite build` | 8,5 s + 11,5 s |

Base de datos: una sola lectura al entrar (el documento del jugador) y una escritura juntada cada 1,5 s. No hay consultas por
fila ni repetidas. Sin funciones de servidor. No se ha tocado.

## Lista, por lo que más se nota (tiempo × veces)

| # | Qué lo hacía lento | Qué se ha hecho | Commits | Estado |
|---|---|---|---|---|
| 1 | Entrar en partida y cambiar de piso pedían los datos en cadena a PokeAPI, y luego los dibujos en otras tres tandas | Los datos salen de un fichero propio de 46 KB y todo lo demás se pide a la vez. Lo del piso siguiente, durante la caída | `1e23aa6` `51c9fb4` `238df0d` | hecho |
| 2 | Cada ficha de PokeAPI pesa 200-500 KB y se usa 1 KB | El mismo fichero: `public/data/pokedata.json`. Si falta o falla, se pregunta a PokeAPI como antes | `1e23aa6` `51c9fb4` | hecho |
| 3 | La Defensa esperaba 142 peticiones antes de empezar | Empieza con el equipo y la primera oleada; el resto carga por detrás. Si una oleada llega antes que sus dibujos, espera y avisa | `c32ef6a` `7f9fc49` | hecho |
| 4 | La primera visita bajaba las 38 pantallas de golpe y esperaba a Firebase | Primero el título; lo demás, con él ya pintado. Con sesión abierta se lee la cuenta mientras se ve el título y nadie entra al menú sin ella | `e628280` `65582f9` `76d3173` `3f4f387` `5a2a85f` | hecho |
| 5 | Menú, Mejoras, Pokédex, Gacha y Elegir: los dibujos esperaban a las fichas | Sale solo con el fichero de datos | `51c9fb4` | hecho |
| 6 | Montar el piso de golpe: 1348 ms el primero | Los mismos dibujos con menos cuentas; las salas que no se ven se pintan en ratos libres: 393 ms | `631932b` `ccf920a` `2e72109` `9bdb908` `6f66e6d` `184e91b` | hecho |
| 7 | La peor sala al entrar | De rebote con lo anterior | — | mejora poco |
| 8 | Las pruebas de lógica, 60 s | Casi todo es arrancar un proceso por fichero y los robots de la Defensa. No lo nota ningún jugador | — | sin tocar |

## Lo que se guarda para no repetirlo, y hasta cuándo

| Qué | Dónde | Cuándo caduca |
|---|---|---|
| `pokedata.json` | memoria de la pestaña y caché del navegador | al cerrar la pestaña; en la caché, 10 minutos (GitHub Pages). Su dirección lleva versión (`PACK_VERSION`) |
| Dibujos del piso siguiente, pedidos durante la caída | memoria de la pestaña | al usarse o al pedir los de otro piso |
| Suelos, paredes y sprites ya pintados | texturas de Phaser | al cerrar la pestaña, como antes |
| «Efectos bajos» del último que entró (`pokeisaacFxBajos`) | este navegador | se corrige cada vez que se lee la cuenta. Solo es un sí o un no, para pintar el título |

Nada de esto lleva datos de un jugador ni se comparte entre cuentas.

## Cómo se ha comprobado que hace lo mismo

- `npm test` (1281) y las 23 pruebas de navegador.
- Comparado con lo de antes: 8833 respuestas de datos, 39 pisos con semilla, unas 11 400 imágenes pintadas y 266 fotos de partida, iguales.
- Un repaso aparte, buscando romperlo. Encontró cinco fallos de esta rama, arreglados cada uno en su commit:
  - `6bb50f1`: sin conexión, desde el piso 2 los enemigos salían sin dibujo. La prueba de navegador sin conexión ahora baja al piso 3.
  - `ac7e032`: si se iba la red con el título puesto, la página se recargaba y se perdía.
  - `b47dda7`: la Defensa se paraba sin decir nada si faltaban dibujos.
  - `67811a2` y `2662b30`: un fichero de datos a medio servir dejaba la partida sin arrancar.
  - `dcbff2f`: «Volver al menú» en la pantalla de error, sin la cuenta leída, abría como invitado.
- Un fallo que ya estaba y no tiene que ver con la velocidad, en `8e30460`: la suma de estadísticas de Growlithe y Arcanine de Hisui.

## Lo que no se ha tocado, y por qué

- Cada fotograma: con 30 enemigos son 6 ms de los 16 que hay. Nadie lo notaría.
- `npm test` en menos procesos: comodidad al programar, no velocidad del juego.

## Lo que sigue lento

- Bajar al piso 2 tarda unos 0,8 s más que a los siguientes (2346 ms con la caída; antes, 4233).
- La primera visita con el móvil o con mala red: Phaser son 290 KB que hay que bajar antes de pintar nada.
- Infinito va sumando dibujos en memoria piso tras piso. Ya pasaba antes.

## Sin comprobar

Safari, Firefox, un móvil de verdad, la cuenta de Firebase de verdad y dos pestañas a la vez.
