// Escenario de píxel: todo lo que se dibuja aquí sale como pixel art de verdad, pegado a la rejilla del mundo (el mismo
// tamaño de píxel que los Pokémon), con la paleta maestra del juego (pixelPalette.ts) y contorno oscuro.
// Cómo va: los efectos se pintan con formas planas (cel.ts) en una capa aparte y un shader la pasa a píxel.
//   · opaco (alfa ≥ 0,5): color de la paleta; si es un cuerpo grueso lleva contorno, los hilos y chispas no
//   · tenue (alfa < 0,5): luz sobre el suelo, en dos escalones
// Para que cueste poco, la capa se pinta a baja resolución, el shader trabaja una sola vez por casilla (no por píxel de
// pantalla) y el resultado se estira, y todo eso solo donde hay algo dibujado (stageBlocks.ts).
import Phaser from 'phaser';
import { paletteTexture } from './pixelPalette';
import { Blocks, markObject, type Run } from './stageBlocks';

type Renderer = Phaser.Renderer.WebGL.WebGLRenderer;
type Target = Phaser.Renderer.WebGL.RenderTarget;

/** Lado de un píxel del dibujo, en unidades de juego (los sprites van a unas 2 por píxel). */
export const CELL = 2;
const cells = new WeakMap<Phaser.Scene, number>();
/** Escenas con los dibujos más grandes (retratos de jefe): píxel más gordo, para que case con ellos. */
export const stageCell = (sc: Phaser.Scene, side: number) => void cells.set(sc, side);
const cellOf = (sc: Phaser.Scene) => cells.get(sc) ?? CELL;

const FRAG = `
#define SHADER_NAME PIXEL_STAGE_FS
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMainSampler;
uniform sampler2D uLut;
uniform vec2 uRes;    // tamaño del lienzo
uniform vec4 uInv;    // de pantalla a mundo: escala y origen
uniform vec4 uGrid;   // primera casilla que se ve y tamaño de la textura de casillas
uniform float uCell;
uniform float uPaste; // 0: calcular las casillas · 1: pegarlas en pantalla
varying vec2 outTexCoord;

vec4 at(vec2 world) {
  vec2 s = (world - uInv.zw) / uInv.xy / uRes;
  return texture2D(uMainSampler, vec2(s.x, 1.0 - s.y));
}
vec4 tap(vec2 c) { return at((c + 0.5) * uCell); }
/** Casilla entera: cuánto cubre (cuatro muestras) y el color de su centro, sin mezclar con el vecino. */
vec4 cell(vec2 c, vec4 m) {
  vec2 w = (c + 0.5) * uCell;
  float q = uCell * 0.25;
  vec4 s = (at(w + vec2(-q, -q)) + at(w + vec2(q, -q)) + at(w + vec2(-q, q)) + at(w + vec2(q, q))) * 0.25;
  return m.a > 0.5 ? vec4(m.rgb / m.a, s.a) : vec4(s.rgb / max(s.a, 0.001), s.a);
}
/** Si la casilla de al lado es de un cuerpo y no de un hilo, lleva contorno. */
bool body(vec4 n, vec2 c, vec2 d) { return n.a > 0.6 && tap(c + d * 2.0).a > 0.95 && tap(c + d * 3.0).a > 0.95; }
vec3 ink(vec3 c, float row) {
  vec3 q = floor(clamp(c, 0.0, 1.0) * 31.0 + 0.5);
  return texture2D(uLut, vec2((q.b * 32.0 + q.r + 0.5) / 1024.0, (q.g + 0.5 + row * 32.0) / 64.0)).rgb;
}
void main() {
  if (uPaste > 0.5) {
    vec2 screen = vec2(outTexCoord.x, 1.0 - outTexCoord.y) * uRes;
    vec2 k = floor((screen * uInv.xy + uInv.zw) / uCell) - uGrid.xy;
    gl_FragColor = texture2D(uMainSampler, (k + 0.5) / uGrid.zw);
    return;
  }
  vec2 c = floor(gl_FragCoord.xy) + uGrid.xy;
  vec4 m = tap(c);
  vec4 n = tap(c + vec2(0.0, -1.0));
  vec4 o = tap(c + vec2(0.0, 1.0));
  vec4 w = tap(c + vec2(-1.0, 0.0));
  vec4 e = tap(c + vec2(1.0, 0.0));
  // Lo normal es que no haya nada: fuera cuanto antes
  if (m.a + n.a + o.a + w.a + e.a < 0.01) { gl_FragColor = vec4(0.0); return; }
  vec4 s = cell(c, m);
  if (s.a >= 0.5) { gl_FragColor = vec4(ink(s.rgb, 0.0), 1.0); return; }
  // Contorno: el tono más oscuro de lo que tiene al lado
  vec4 b = vec4(0.0);
  if (body(n, c, vec2(0.0, -1.0))) b = n;
  else if (body(o, c, vec2(0.0, 1.0))) b = o;
  else if (body(w, c, vec2(-1.0, 0.0))) b = w;
  else if (body(e, c, vec2(1.0, 0.0))) b = e;
  if (b.a > 0.0) { gl_FragColor = vec4(ink(b.rgb / b.a, 1.0), 1.0); return; }
  gl_FragColor = vec4(0.0);
  if (s.a > 0.07) {
    float k = s.a > 0.24 ? 0.42 : 0.2;
    // Lo claro alumbra (suma más que tapa); lo casi negro es sombra y solo oscurece
    float dark = step(dot(s.rgb, vec3(0.3, 0.6, 0.1)), 0.16);
    gl_FragColor = vec4(s.rgb * k, k * mix(0.55, 1.0, dark));
  }
}`;

/** Lienzos de trabajo, compartidos por todas las capas (se pintan de una en una): la capa pequeña y sus casillas. */
let shared: { renderer: Renderer; art: Target; grid: Target } | undefined;
function buffers(renderer: Renderer) {
  if (shared?.renderer === renderer) return shared;
  const make = (filter: 0 | 1) => {
    const t = new Phaser.Renderer.WebGL.RenderTarget(renderer, 16, 16, 1, filter, true, false, false);
    // Sin escuchar el cambio de tamaño de la ventana: aquí se ajusta a mano
    (t as { autoResize: boolean }).autoResize = true;
    return t;
  };
  shared = { renderer, art: make(0), grid: make(1) };
  return shared;
}

/** Los objetos de WebGL que Phaser guarda envueltos y no declara en sus tipos. */
const raw = (t: Target) => t as unknown as { framebuffer: { webGLFramebuffer: WebGLFramebuffer }; texture: { webGLTexture: WebGLTexture } };

class PixelStagePipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  constructor(game: Phaser.Game) {
    // Sin comentarios: hay controladores que se atragantan con las tildes
    super({ game, name: 'PixelStage', renderTarget: false, fragShader: FRAG.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '') } as never);
  }

  /** De dónde a dónde mira la cámara, en casillas. */
  private seen() {
    const { scene: sc } = this.gameObject as unknown as Phaser.GameObjects.Layer;
    const cam = sc.cameras.main;
    const m = (cam as unknown as { matrix: Phaser.GameObjects.Components.TransformMatrix }).matrix;
    const side = cellOf(sc);
    const { width, height } = this.renderer;
    return { sc, side, m, ox: cam.scrollX - m.tx / m.a, oy: cam.scrollY - m.ty / m.d, cols: Math.ceil(width / m.a / side) + 2, rows: Math.ceil(height / m.d / side) + 2 };
  }

  preBatch(go: Phaser.GameObjects.GameObject) {
    this.gameObject = go;
    const { art, grid } = buffers(this.renderer);
    const { width, height } = this.renderer;
    const { side, m, cols, rows } = this.seen();
    // Los lienzos cambian de tamaño aquí: a mitad de pintar se perdería el que está puesto.
    // Con dos píxeles y pico por casilla sobra; solo se rehace si se ha quedado lejos (la cámara hace zoom)
    const want = Phaser.Math.Clamp(2.2 / (side * m.a), 0.2, 1);
    const have = art.width / width;
    if (Math.abs(have - want) > want * 0.3 || Math.abs(art.height / height - have) > 0.02) art.resize(Math.ceil(width * want), Math.ceil(height * want));
    if (grid.width < cols || grid.height < rows) grid.resize(Math.max(grid.width, cols + 16), Math.max(grid.height, rows + 16));
    art.bind(true);
    this.onPreBatch(go);
    return this;
  }

  onDraw() {
    const { gl } = this;
    const renderer = this.renderer;
    const { grid } = buffers(renderer);
    const { sc, side, m, ox, oy, cols, rows } = this.seen();
    const c0 = Math.floor(ox / side);
    const r0 = Math.floor(oy / side);
    const blocks = new Blocks({ c0, r0, cols, rows, side });
    for (const o of (this.gameObject as unknown as Phaser.GameObjects.Layer).list) markObject(blocks, o);
    const runs = blocks.runs();
    // Antes de nada: crearla cambia la unidad de textura activa
    const lut = (paletteTexture(sc) as unknown as { webGLTexture: WebGLTexture }).webGLTexture;
    // Lo último pintado pudo dejar puesto «sumar»: el escenario se pega normal
    renderer.setBlendMode(Phaser.BlendModes.NORMAL);
    this.bind();
    this.set1i('uMainSampler', 0);
    this.set1i('uLut', 1);
    this.set2f('uRes', renderer.width, renderer.height);
    this.set4f('uInv', 1 / m.a, 1 / m.d, ox, oy);
    this.set4f('uGrid', c0, r0, grid.width, grid.height);
    this.set1f('uCell', side);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, lut);
    gl.activeTexture(gl.TEXTURE0);

    // 1) De la capa pequeña a casillas: un píxel del lienzo por casilla
    const { art } = buffers(renderer);
    this.set1f('uPaste', 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, raw(grid).framebuffer.webGLFramebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, raw(grid).texture.webGLTexture, 0);
    gl.viewport(0, 0, grid.width, grid.height);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindTexture(gl.TEXTURE_2D, raw(art).texture.webGLTexture);
    this.quads(runs, (x, y) => [x / grid.width, y / grid.height]);

    // 2) De casillas a la pantalla (o a donde estuviera pintando la cámara)
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, raw(art).framebuffer.webGLFramebuffer);
    renderer.popFramebuffer(false, true);
    renderer.restoreStencilMask();
    renderer.resetScissor();
    this.set1f('uPaste', 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, raw(grid).texture.webGLTexture);
    this.quads(runs, (x, y) => [(((x + c0) * side - ox) * m.a) / renderer.width, 1 - (((y + r0) * side - oy) * m.d) / renderer.height]);
  }

  /** Pinta los rectángulos de casillas en una sola orden. `to`: de casilla a su sitio en el lienzo, de 0 a 1 y con el cero abajo. */
  private quads(runs: readonly Run[], to: (x: number, y: number) => [number, number]) {
    if (!runs.length) return;
    const { gl } = this;
    const v = new Float32Array(runs.length * 24);
    runs.forEach((r, i) => {
      const [u0, v0] = to(r.x0, r.y0);
      const [u1, v1] = to(r.x1, r.y1);
      [[u0, v0], [u0, v1], [u1, v1], [u0, v0], [u1, v1], [u1, v0]].forEach(([a, b], k) => v.set([a * 2 - 1, b * 2 - 1, a, b], i * 24 + k * 4));
    });
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, runs.length * 6);
  }
}

/**
 * Alturas a las que hay escenario: hasta qué `depth` recoge cada uno y a cuál se pinta. En la partida los enemigos van
 * a 3 y el jugador a 5: suelo, entre unos y otro, por encima de todos y encima de lo que se dibuja a 12. El último es
 * para la Defensa de torres, que ordena sus Pokémon por fila (de 10 en adelante).
 */
const FLOORS = [[3, 1.9], [5, 3.9], [13, 8], [20, 14], [Infinity, 50]] as const;
type Stage = Map<number, Phaser.GameObjects.Layer>;
const stages = new WeakMap<Phaser.Scene, Stage>();

/** Los escenarios de una escena; en cada fotograma se apagan los que no tienen nada que enseñar. */
function stagesOf(sc: Phaser.Scene): Stage {
  const made = stages.get(sc);
  if (made) return made;
  const all: Stage = new Map();
  stages.set(sc, all);
  const tidy = () => {
    for (const l of all.values()) if (l.scene) l.visible = l.list.some((o) => { const g = o as unknown as { visible: boolean; commandBuffer?: unknown[] }; return g.visible && g.commandBuffer?.length !== 0; });
  };
  sc.events.on(Phaser.Scenes.Events.PRE_RENDER, tidy);
  sc.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    sc.events.off(Phaser.Scenes.Events.PRE_RENDER, tidy);
    stages.delete(sc);
  });
  return all;
}

function stageAt(sc: Phaser.Scene, depth: number): Phaser.GameObjects.Layer {
  const all = stagesOf(sc);
  const floor = FLOORS.find(([top]) => depth < top)![1];
  let l = all.get(floor);
  if (!l?.scene) {
    (sc.sys.renderer as Renderer).pipelines.addPostPipeline('PixelStage', PixelStagePipeline as never);
    l = sc.add.layer().setDepth(floor);
    l.setPostPipeline('PixelStage');
    // Phaser lo prepara al terminar su primer fotograma, que saldría sin pasar a píxel
    (l.postPipelines[0] as unknown as { bootFX(): void }).bootFX();
    all.set(floor, l);
  }
  return l;
}

/**
 * Crea ya los escenarios de la partida. Hay que hacerlo antes de montar las salas: si naciera uno al montar una sala,
 * contaría como cosa de esa sala y desaparecería al salir de ella.
 */
export function openStages(sc: Phaser.Scene) {
  if (sc.sys.renderer.type === Phaser.WEBGL) for (const [, f] of FLOORS) stageAt(sc, f - 0.01);
}

/** Mete un objeto en el escenario que toca a su altura (dentro, manda su `depth`). Sin WebGL se queda como está. */
export function onStage<T extends Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Depth>(o: T): T {
  if (o.scene.sys.renderer.type === Phaser.WEBGL) stageAt(o.scene, o.depth).add(o);
  return o;
}

/** Graphics nuevo ya puesto en el escenario. */
export const stageGraphics = (sc: Phaser.Scene, depth: number) => onStage(sc.add.graphics().setDepth(depth));
