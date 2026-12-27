import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cloudDelta, mergeRemote, SyncedStorage } from '../src/data/storage.ts';

test('a la nube va solo lo que ha cambiado', () => {
  const was = { tickets: '10', 'run.0': 'A', 'run.1': 'B' };
  assert.deepEqual(cloudDelta(was, was), { changed: {}, gone: [] });
  assert.deepEqual(cloudDelta(was, { tickets: '12', 'run.0': 'A', dex: '[1]' }), { changed: { tickets: '12', dex: '[1]' }, gone: ['run.1'] });
  assert.deepEqual(cloudDelta({}, was), { changed: was, gone: [] });
});

test('el PC con el juego abierto de ayer no pisa lo jugado hoy en el móvil', () => {
  const start = { tickets: '10', 'run.0': 'piso 1' };
  // El móvil juega y sube lo suyo
  let cloud: Record<string, string> = { ...start, tickets: '50', 'run.0': 'piso 5' };
  // En el PC solo se cambia el volumen
  const pc = { ...start, audio: 'bajo' };
  const d = cloudDelta(start, pc);
  cloud = { ...cloud, ...d.changed };
  assert.deepEqual(cloud, { tickets: '50', 'run.0': 'piso 5', audio: 'bajo' });
});

test('al volver se trae lo de fuera sin perder lo de aquí', () => {
  const was = { tickets: '10', 'run.0': 'A', 'run.1': 'B', audio: 'alto' };
  const local = { tickets: '10', 'run.0': 'aquí', 'run.1': 'B', audio: 'alto' };
  const remote = { tickets: '50', 'run.0': 'allí', audio: 'alto', dex: '[1]' };
  assert.deepEqual(mergeRemote(local, was, remote), { tickets: '50', 'run.0': 'aquí', audio: 'alto', dex: '[1]' });
  assert.deepEqual(mergeRemote(local, was, was), local);
});

test('lo traído de la nube no se vuelve a subir', () => {
  const sent: Record<string, string>[] = [];
  const s = new SyncedStorage({ a: '1' }, (d) => sent.push(d));
  s.replaceAll({ a: '2', b: '3' });
  assert.equal(s.getItem('b'), '3');
  assert.equal(sent.length, 0);
  s.setItem('a', '4');
  assert.deepEqual(sent, [{ a: '4', b: '3' }]);
});
