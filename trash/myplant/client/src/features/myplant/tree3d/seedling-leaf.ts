import { Shape } from 'three';

/** Lâmina oval ligada ao caule pela base, sem o volume de uma esfera. */
export function createSeedlingLeafShape() {
  const shape = new Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.14, 0.28, 0.72, 0.42, 1, 0.08);
  shape.bezierCurveTo(1.1, -0.08, 0.62, -0.38, 0.28, -0.21);
  shape.quadraticCurveTo(0.08, -0.12, 0, 0);
  return shape;
}

export const SEEDLING_LEAF_EXTRUSION = {
  depth: 0.035,
  bevelEnabled: true,
  bevelSegments: 1,
  steps: 1,
  bevelSize: 0.018,
  bevelThickness: 0.012,
  curveSegments: 8,
};
