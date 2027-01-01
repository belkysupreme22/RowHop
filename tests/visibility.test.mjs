import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { visibility } from "../apps/web/viewer/visible.js";

function fixture() {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(90, 1, 0.1, 50);
  camera.updateMatrixWorld();
  const mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 128);
  scene.add(mesh);
  function set(positions) {
    mesh.count = positions.length;
    positions.forEach(([x, z], i) => {
      mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0, z));
      mesh.setColorAt(i, new T.Color(i, 0, 0));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }
  return { scene, mesh, camera, set };
}

test("turning restores previously hidden seats and keeps colors paired", () => {
  const { scene, mesh, camera, set } = fixture();
  set([
    [0, 8],
    [0, -5],
    [0, -8],
  ]);
  const select = visibility();
  for (const [angle, count, color] of [
    [0, 2, 1],
    [Math.PI / 2, 0],
    [Math.PI, 1, 0],
    [0, 2, 1],
  ]) {
    camera.rotation.y = angle;
    camera.updateMatrixWorld();
    select(scene, camera);
    assert.equal(mesh.count, count);
    if (count) assert.equal(mesh.instanceColor.getX(0), color);
  }
  set([[0, -4]]);
  select(scene, camera);
  assert.equal(mesh.count, 1);
  assert.equal(mesh.instanceMatrix.array[14], -4);
});

test("a cheering fan just outside the frame remains eligible for animation", () => {
  const { scene, mesh, camera, set } = fixture();
  set([
    [6.5, -5],
    [9, -5],
  ]);
  visibility(0.55)(scene, camera);
  assert.equal(mesh.count, 1);
});
