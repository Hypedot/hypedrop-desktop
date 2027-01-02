import test from 'node:test';
import assert from 'node:assert/strict';
import { hasGraphicsCard } from '../src/renderer/src/lib/graphics.ts';

const canvas = (renderer, seen = {}) => ({ getContext(kind, options) {
  Object.assign(seen, options);
  if (renderer === null) return null;
  return {
    RENDERER: 1,
    getExtension: name => name === 'WEBGL_debug_renderer_info' ? { UNMASKED_RENDERER_WEBGL: 2 } : { loseContext() { seen.released = true; } },
    getParameter: key => key === 2 ? renderer : 'WebKit WebGL'
  };
} });

test('a real graphics card keeps the name moving', () => {
  const seen = {};
  for (const name of ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)'])
    assert.equal(hasGraphicsCard(canvas(name, seen)), true, name);
  assert.equal(seen.failIfMajorPerformanceCaveat, true);
  assert.equal(seen.released, true);
});

test('drawing on the processor keeps the name still', () => {
  for (const name of [null, 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)', 'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)', 'llvmpipe (LLVM 15.0.7, 256 bits)'])
    assert.equal(hasGraphicsCard(canvas(name)), false, String(name));
  assert.equal(hasGraphicsCard({ getContext() { throw new Error('blocked'); } }), false);
});
