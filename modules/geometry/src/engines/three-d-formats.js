import * as THREE from 'three';

export function meshGeometry(mesh) {
  const positions = [];
  mesh.faces.forEach((face) => {
    if (face.length < 3) return;
    for (let index = 1; index < face.length - 1; index++) {
      [0, index, index + 1].forEach((offset) => {
        const vertex = mesh.vertices[face[offset]];
        if (vertex) positions.push(vertex.x, vertex.y, vertex.z);
      });
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function exportBinaryStl(meshes) {
  const triangles = meshes.reduce((count, mesh) => {
    return count + mesh.faces.reduce((sum, face) => sum + Math.max(0, face.length - 2), 0);
  }, 0);
  const buffer = new ArrayBuffer(84 + triangles * 50);
  const view = new DataView(buffer);
  view.setUint32(80, triangles, true);
  let offset = 84;
  meshes.forEach((mesh) => {
    mesh.faces.forEach((face) => {
      for (let index = 1; index < face.length - 1; index++) {
        const vertices = [face[0], face[index], face[index + 1]]
          .map((vertexIndex) => mesh.vertices[vertexIndex])
          .filter(Boolean);
        if (vertices.length !== 3) continue;
        const a = new THREE.Vector3(vertices[0].x, vertices[0].y, vertices[0].z);
        const b = new THREE.Vector3(vertices[1].x, vertices[1].y, vertices[1].z);
        const c = new THREE.Vector3(vertices[2].x, vertices[2].y, vertices[2].z);
        const normal = b.sub(a).cross(c.sub(a)).normalize();
        [normal.x, normal.y, normal.z].forEach((value) => {
          view.setFloat32(offset, value, true);
          offset += 4;
        });
        vertices.forEach((vertex) => {
          view.setFloat32(offset, vertex.x, true); offset += 4;
          view.setFloat32(offset, vertex.y, true); offset += 4;
          view.setFloat32(offset, vertex.z, true); offset += 4;
        });
        view.setUint16(offset, 0, true);
        offset += 2;
      }
    });
  });
  return new Blob([buffer], { type: 'model/stl' });
}

export function exportAsciiPly(meshes, name = 'ZenithMath') {
  const allVertices = [];
  const faces = [];
  let offset = 0;
  meshes.forEach((mesh) => {
    mesh.faces.forEach((face) => {
      for (let index = 1; index < face.length - 1; index++) {
        const ids = [face[0], face[index], face[index + 1]];
        faces.push(ids.map((vertexIndex) => vertexIndex + offset));
      }
    });
    allVertices.push(...mesh.vertices);
    offset += mesh.vertices.length;
  });
  const lines = [
    'ply',
    'format ascii 1.0',
    `comment ${name}`,
    `element vertex ${allVertices.length}`,
    'property float x', 'property float y', 'property float z',
    `element face ${faces.length}`,
    'property list uchar int vertex_indices',
    'end_header',
  ];
  allVertices.forEach((vertex) => lines.push(`${vertex.x} ${vertex.y} ${vertex.z}`));
  faces.forEach((face) => lines.push(`3 ${face.join(' ')}`));
  return new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
}

export async function parseAsciiOrBinaryPly(buffer) {
  const { PLYLoader } = await import('three/examples/jsm/loaders/PLYLoader.js');
  const geometry = new PLYLoader().parse(buffer);
  const position = geometry.getAttribute('position');
  if (!position) throw new RangeError('Die PLY-Datei enthält keine 3D-Punkte.');
  const vertices = [];
  for (let index = 0; index < position.count; index++) {
    vertices.push({
      x: position.getX(index),
      y: position.getY(index),
      z: position.getZ(index),
    });
  }
  const index = geometry.index;
  const faces = [];
  if (index) {
    for (let offset = 0; offset < index.count; offset += 3) {
      faces.push([index.getX(offset), index.getX(offset + 1), index.getX(offset + 2)]);
    }
  }
  geometry.dispose();
  if (!faces.length) throw new RangeError('Die PLY-Datei enthält kein trianguliertes Polygonnetz.');
  return { vertices, faces };
}

export async function parseBinaryStl(buffer) {
  const { STLLoader } = await import('three/examples/jsm/loaders/STLLoader.js');
  const geometry = new STLLoader().parse(buffer);
  geometry.computeBoundingBox();
  const position = geometry.getAttribute('position');
  if (!position) throw new RangeError('Die STL-Datei enthält keine 3D-Geometrie.');
  const vertices = [];
  const vertexMap = new Map();
  const faces = [];
  for (let index = 0; index < position.count; index += 3) {
    const ids = [];
    for (let step = 0; step < 3; step++) {
      const vertexIndex = index + step;
      const key = [
        position.getX(vertexIndex).toFixed(6),
        position.getY(vertexIndex).toFixed(6),
        position.getZ(vertexIndex).toFixed(6),
      ].join(':');
      if (!vertexMap.has(key)) {
        vertexMap.set(key, vertices.length);
        vertices.push({
          x: position.getX(vertexIndex),
          y: position.getY(vertexIndex),
          z: position.getZ(vertexIndex),
        });
      }
      ids.push(vertexMap.get(key));
    }
    if (new Set(ids).size === 3) faces.push(ids);
  }
  geometry.dispose();
  if (!faces.length) throw new RangeError('Die STL-Datei enthält keine Dreiecksflächen.');
  return { vertices, faces };
}

export async function exportGltf(meshes) {
  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
  const group = new THREE.Group();
  meshes.forEach((mesh, index) => {
    const geometry = meshGeometry(mesh);
    const object = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ name: `ZenithMath-Material-${index + 1}` }),
    );
    object.name = `ZenithMath-Body-${index + 1}`;
    group.add(object);
  });
  const exporter = new GLTFExporter();
  const binary = await exporter.parseAsync(group, { binary: true });
  group.traverse((object) => object.geometry?.dispose());
  return new Blob([binary], { type: 'model/gltf-binary' });
}

export async function parseGltf(buffer) {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const blobUrl = URL.createObjectURL(new Blob([buffer], { type: 'model/gltf-binary' }));
  try {
    const gltf = await new GLTFLoader().loadAsync(blobUrl);
    const meshes = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((object) => {
      if (!object.isMesh || !object.geometry) return;
      const geometry = object.geometry.clone();
      geometry.applyMatrix4(object.matrixWorld);
      const position = geometry.getAttribute('position');
      if (!position) return;
      const vertices = [];
      const vertexMap = new Map();
      const faces = [];
      for (let index = 0; index < position.count; index += 3) {
        const ids = [];
        for (let step = 0; step < 3; step++) {
          const vertexIndex = index + step;
          const key = [
            position.getX(vertexIndex).toFixed(6),
            position.getY(vertexIndex).toFixed(6),
            position.getZ(vertexIndex).toFixed(6),
          ].join(':');
          if (!vertexMap.has(key)) {
            vertexMap.set(key, vertices.length);
            vertices.push({
              x: position.getX(vertexIndex),
              y: position.getY(vertexIndex),
              z: position.getZ(vertexIndex),
            });
          }
          ids.push(vertexMap.get(key));
        }
        if (new Set(ids).size === 3) faces.push(ids);
      }
      geometry.dispose();
      if (faces.length) meshes.push({ vertices, faces });
    });
    if (!meshes.length) throw new RangeError('Die GLTF-Datei enthält keine Meshes.');
    return meshes;
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}
