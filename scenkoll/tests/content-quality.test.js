import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function setup(width, height) {
  let listener, canvas;
  const video = {readyState: 2, videoWidth: width, videoHeight: height};
  const document = {
    querySelectorAll: selector => selector === 'video' ? [video] : [],
    createElement: () => (canvas = {getContext: () => ({drawImage() {}}), toDataURL: type => `data:${type};base64,test`})
  };
  const context = {window: {}, document, chrome: {runtime: {onMessage: {addListener(fn) { listener = fn; }}}}, setTimeout, clearTimeout, console};
  vm.runInNewContext(readFileSync(new URL('../src/content.js', import.meta.url), 'utf8'), context);
  let response;
  listener({type:'CAPTURE_FRAME'}, {}, value => { response = value; });
  return {canvas, response};
}
test('bildrutan är skarp utan uppskalning och minnet är begränsat', () => {
  const small = setup(320, 180);
  assert.equal(small.canvas.width, 320); assert.equal(small.canvas.height, 180);
  assert.match(small.response.frame, /^data:image\/png/);
  const landscape = setup(3840, 2160);
  assert.equal(landscape.canvas.width, 1280); assert.equal(landscape.canvas.height, 720);
  const portrait = setup(1080, 1920);
  assert.equal(portrait.canvas.width, 720); assert.equal(portrait.canvas.height, 1280);
  const square = setup(4000, 4000);
  assert.ok(square.canvas.width * square.canvas.height <= 925000);
});
