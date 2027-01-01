import * as THREE from 'three';

const toVector = (point) => new THREE.Vector3(point.x, point.y, point.z);

function createLine(points, color, opacity = 1, lineWidth = 1) {
  if (points.length < 2) return null;
  const geometry = new THREE.BufferGeometry().setFromPoints(points.map(toVector));
  const material = new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity });
  const line = new THREE.Line(geometry, material);
  line.userData.lineWidth = lineWidth;
  return line;
}

function triangulateFace(vertices) {
  if (vertices.length < 3) return [];
  const origin = toVector(vertices[0]);
  const first = toVector(vertices[1]).sub(origin);
  const normal = first.clone().cross(toVector(vertices[2]).sub(origin));
  if (first.lengthSq() < 1e-16 || normal.lengthSq() < 1e-16) return [];
  first.normalize();
  normal.normalize();
  const second = normal.clone().cross(first).normalize();
  const contour = vertices.map((vertex) => {
    const relative = toVector(vertex).sub(origin);
    return new THREE.Vector2(relative.dot(first), relative.dot(second));
  });
  const triangles = THREE.ShapeUtils.triangulateShape(contour, []);
  return triangles.flatMap((triangle) => triangle.map((index) => vertices[index]));
}

function createFilledGeometry(vertices, faces) {
  const positions = [];
  faces.forEach((face) => {
    const points = face.map((index) => vertices[index]).filter(Boolean);
    triangulateFace(points).forEach((point) => positions.push(point.x, point.y, point.z));
  });
  if (!positions.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createSurfaceGeometry(surfaceFunction, range, divisions = 64) {
  const positions = [];
  const colors = [];
  const indices = [];
  const samples = [];
  for (let row = 0; row <= divisions; row++) {
    const y = range - 2 * range * row / divisions;
    for (let column = 0; column <= divisions; column++) {
      const x = -range + 2 * range * column / divisions;
      const z = surfaceFunction(x, y);
      samples.push(Number.isFinite(z) && Math.abs(z) <= range * 5 ? z : null);
      positions.push(x, y, Number.isFinite(z) ? z : 0);
      const normalized = Number.isFinite(z)
        ? THREE.MathUtils.clamp((z / (range * 2) + 1) / 2, 0, 1)
        : 0;
      const color = new THREE.Color().setHSL(.63 - normalized * .1, .68, .89 - normalized * .18);
      colors.push(color.r, color.g, color.b);
    }
  }
  for (let row = 0; row < divisions; row++) {
    for (let column = 0; column < divisions; column++) {
      const a = row * (divisions + 1) + column;
      const b = a + 1;
      const d = (row + 1) * (divisions + 1) + column;
      const c = d + 1;
      if ([samples[a], samples[b], samples[c], samples[d]].some((value) => value === null)) continue;
      indices.push(a, b, d, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createTextSprite(text, color, scale) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.font = '600 52px "DM Sans", sans-serif';
  context.textBaseline = 'middle';
  context.fillStyle = color;
  context.fillText(text, 12, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(scale * Math.max(1.4, text.length * .25), scale * .35, 1);
  return sprite;
}

function disposeGroup(group) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  group.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
    objectMaterials.filter(Boolean).forEach((material) => {
      materials.add(material);
      if (material.map) textures.add(material.map);
    });
  });
  geometries.forEach((geometry) => geometry.dispose());
  textures.forEach((texture) => texture.dispose());
  materials.forEach((material) => material.dispose());
  group.clear();
}

function addPolygon(group, vertices, color, opacity, edges = true) {
  if (vertices.length < 3) return;
  const geometry = createFilledGeometry(vertices, [vertices.map((_, index) => index)]);
  if (geometry) {
    group.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: opacity < 1,
      opacity,
      roughness: .82,
      depthWrite: opacity >= .8,
    })));
  }
  if (edges) {
    group.add(createLine([...vertices, vertices[0]], color, .9, 1.5));
  }
}

function addCircle(group, center, radius, normal, color, opacity = 1, segments = 128) {
  const axis = toVector(normal);
  if (axis.lengthSq() < 1e-16 || radius < 1e-10) return;
  axis.normalize();
  const reference = Math.abs(axis.z) < .9
    ? new THREE.Vector3(0, 0, 1)
    : new THREE.Vector3(1, 0, 0);
  const first = axis.clone().cross(reference).normalize();
  const second = axis.clone().cross(first).normalize();
  const origin = toVector(center);
  const points = Array.from({ length: segments + 1 }, (_, index) => {
    const angle = index / segments * Math.PI * 2;
    return origin.clone()
      .addScaledVector(first, radius * Math.cos(angle))
      .addScaledVector(second, radius * Math.sin(angle));
  });
  group.add(createLine(points, color, opacity, 2));
}

function addMesh(group, mesh, fillColor = '#4169e1', fillOpacity = .14, edgeColor = fillColor) {
  if (!mesh?.vertices?.length || !mesh.faces?.length) return;
  const geometry = createFilledGeometry(mesh.vertices, mesh.faces);
  if (geometry) {
    const meshObject = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      color: fillColor,
      side: THREE.DoubleSide,
      transparent: fillOpacity < 1,
      opacity: fillOpacity,
      roughness: .76,
      depthWrite: fillOpacity >= .8,
    }));
    meshObject.userData.selectable = true;
    meshObject.userData.objectType = 'solid';
    meshObject.userData.objectId = mesh.objectId;
    meshObject.castShadow = true;
    meshObject.receiveShadow = true;
    group.add(meshObject);
  }
  const edges = mesh.edges ?? [];
  const points = edges.flatMap(([from, to]) => {
    const a = mesh.vertices[from];
    const b = mesh.vertices[to];
    return a && b ? [toVector(a), toVector(b)] : [];
  });
  if (points.length) {
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    group.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: edgeColor })));
  }
}

function addPlane(group, point, normal, range, color, fillOpacity) {
  const axis = toVector(normal);
  if (axis.lengthSq() < 1e-16) return;
  axis.normalize();
  const reference = Math.abs(axis.z) < .9
    ? new THREE.Vector3(0, 0, 1)
    : new THREE.Vector3(1, 0, 0);
  const first = axis.clone().cross(reference).normalize();
  const second = axis.clone().cross(first).normalize();
  const origin = toVector(point);
  const vertices = [
    origin.clone().addScaledVector(first, -range).addScaledVector(second, -range),
    origin.clone().addScaledVector(first, range).addScaledVector(second, -range),
    origin.clone().addScaledVector(first, range).addScaledVector(second, range),
    origin.clone().addScaledVector(first, -range).addScaledVector(second, range),
  ];
  addPolygon(group, vertices, color, fillOpacity);
}

function addBezierSurface(group, surface, objectType = 'bezier') {
  if (!surface?.vertices?.length || !surface.indices?.length) return;
  const positions = surface.vertices.flatMap((point) => [point.x, point.y, point.z]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(surface.indices.flat());
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    color: '#9568d5',
    side: THREE.DoubleSide,
    transparent: true,
    opacity: .38,
    roughness: .7,
  }));
  mesh.userData.selectable = true;
  mesh.userData.objectType = objectType;
  mesh.userData.objectId = surface.id;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  const wire = new THREE.LineSegments(
    new THREE.WireframeGeometry(geometry),
    new THREE.LineBasicMaterial({ color: '#9568d5', transparent: true, opacity: .72 }),
  );
  group.add(wire);
}

export function configureThreeDCamera(camera, cameraState, range, width, height) {
  const halfHeight = range * 1.25 / cameraState.zoom;
  const halfWidth = halfHeight * width / height;
  camera.left = -halfWidth;
  camera.right = halfWidth;
  camera.top = halfHeight;
  camera.bottom = -halfHeight;
  camera.near = .01;
  camera.far = Math.max(10000, range * 100);
  camera.updateProjectionMatrix();

  const azimuth = cameraState.azimuth;
  const elevation = cameraState.elevation;
  const cosElevation = Math.cos(elevation);
  const direction = new THREE.Vector3(
    -Math.sin(azimuth) * cosElevation,
    -Math.cos(azimuth) * cosElevation,
    Math.sin(elevation),
  );
  camera.up.set(
    Math.sin(azimuth) * Math.sin(elevation),
    Math.cos(azimuth) * Math.sin(elevation),
    cosElevation,
  );
  camera.position.copy(direction.multiplyScalar(Math.max(range * 20, 100)));
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
}

export function createThreeDRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor('#fbfcff', 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#fbfcff');
  scene.add(new THREE.HemisphereLight('#ffffff', '#dbe3f0', 2.1));
  const keyLight = new THREE.DirectionalLight('#ffffff', 1.8);
  keyLight.position.set(-8, -10, 14);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  scene.add(keyLight);
  const content = new THREE.Group();
  scene.add(content);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 10000);
  const rayProjector = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();

  function resize(cameraState, range) {
    const bounds = canvas.parentElement.getBoundingClientRect();
    if (bounds.width < 1 || bounds.height < 1) return false;
    configureThreeDCamera(camera, cameraState, range, bounds.width, bounds.height);
    renderer.setSize(bounds.width, bounds.height, false);
    return true;
  }

  function updateScene(model) {
    disposeGroup(content);
    const { range, surfaceFunction } = model;
    const divisions = Math.max(4, Math.floor(range * 2));
    const grid = new THREE.GridHelper(range * 2, divisions, '#aeb9c9', '#e8edf4');
    grid.rotation.x = Math.PI / 2;
    grid.position.z = -.015;
    content.add(grid);

    const axisColors = { x: '#e26a70', y: '#49a781', z: '#4d73d8' };
    [
      [{ x: -range, y: 0, z: 0 }, { x: range, y: 0, z: 0 }, 'x'],
      [{ x: 0, y: -range, z: 0 }, { x: 0, y: range, z: 0 }, 'y'],
      [{ x: 0, y: 0, z: -range }, { x: 0, y: 0, z: range }, 'z'],
    ].forEach(([start, end, axis]) => {
      content.add(createLine([toVector(start), toVector(end)], axisColors[axis], 1, 2));
      const label = createTextSprite(axis, axisColors[axis], range * .5);
      if (label) {
        label.position.copy(toVector(end));
        content.add(label);
      }
    });

    const surface = new THREE.Mesh(
      createSurfaceGeometry(surfaceFunction, range),
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: .88,
        roughness: .8,
        depthWrite: false,
      }),
    );
    surface.receiveShadow = true;
    content.add(surface);

    model.vectors.filter((vector) => vector.visible).forEach((vector) => {
      const direction = toVector(vector);
      const length = direction.length();
      if (length < 1e-10) return;
      content.add(new THREE.ArrowHelper(
        direction.normalize(),
        new THREE.Vector3(0, 0, 0),
        length,
        '#9a6be8',
        Math.min(.28, length * .18),
        Math.min(.15, length * .1),
      ));
    });

    model.lines.filter((line) => line.visible).forEach((line) => {
      const direction = toVector(line.to).sub(toVector(line.from));
      if (direction.lengthSq() < 1e-16) return;
      direction.normalize().multiplyScalar(range * 2);
      content.add(createLine([
        toVector(line.from).sub(direction),
        toVector(line.from).add(direction),
      ], '#10a783', 1, 2));
    });

    model.planes.filter(Boolean).forEach((plane) => {
      addPlane(content, plane.point, plane.normal, range, '#4169e1', .08);
    });
    model.solids.filter(Boolean).forEach((mesh) => {
      addMesh(content, mesh, '#4169e1', .14);
    });
    model.polygons.forEach((vertices) => addPolygon(content, vertices, '#9a6be8', .14));
    model.bezierSurfaces?.forEach((surface) => addBezierSurface(content, surface));
    model.nurbsSurfaces?.forEach((surface) => addBezierSurface(content, surface, 'nurbs'));

    model.intersections.filter(Boolean).forEach((intersection) => {
      if (intersection.kind === 'plane-plane') {
        const direction = toVector(intersection.direction);
        if (direction.lengthSq() < 1e-16) return;
        direction.normalize().multiplyScalar(range * 2);
        content.add(createLine([
          toVector(intersection.point).sub(direction),
          toVector(intersection.point).add(direction),
        ], '#ed9b42', 1, 2.5));
      } else if (intersection.kind === 'plane-solid') {
        addPolygon(content, intersection.points, '#ed9b42', .16);
      } else if (intersection.radius !== undefined && intersection.normal) {
        addCircle(content, intersection.point, intersection.radius, intersection.normal, '#ed9b42', 1);
      } else if (intersection.point) {
        const marker = new THREE.Mesh(
          new THREE.SphereGeometry(range * .025, 16, 12),
          new THREE.MeshStandardMaterial({ color: '#ed9b42' }),
        );
        marker.position.copy(toVector(intersection.point));
        content.add(marker);
      }
    });

    model.circles.filter(Boolean).forEach((circle) => {
      addCircle(content, circle.center, circle.radius, circle.normal, '#9a6be8', 1);
    });
    model.constructions.filter(Boolean).forEach((construction) => {
      if (construction.kind === 'line') {
        const direction = toVector(construction.to).sub(toVector(construction.from));
        if (direction.lengthSq() < 1e-16) return;
        direction.normalize().multiplyScalar(range * 2);
        content.add(createLine([
          toVector(construction.from).sub(direction),
          toVector(construction.from).add(direction),
        ], '#d86476', 1, 2));
      } else {
        addPlane(content, construction.through, construction.normal, range, '#d86476', .08);
      }
    });

    const pointGeometry = new THREE.SphereGeometry(range * .025, 18, 14);
    const pointMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#4169e1',
      emissiveIntensity: .15,
      roughness: .42,
    });
    model.points.filter((point) => point.visible).forEach((point) => {
      const marker = new THREE.Mesh(pointGeometry, pointMaterial);
      marker.position.copy(toVector(point));
      content.add(marker);
      const label = createTextSprite(
        `(${point.x}; ${point.y}; ${point.z})`,
        '#345bd0',
        range * .38,
      );
      if (label) {
        label.position.copy(toVector(point)).add(new THREE.Vector3(range * .1, 0, range * .12));
        content.add(label);
      }
    });
  }

  function render(cameraState, range) {
    if (!resize(cameraState, range)) return;
    renderer.render(scene, camera);
  }

  function project(point) {
    rayProjector.copy(toVector(point)).project(camera);
    const bounds = canvas.getBoundingClientRect();
    return {
      x: (rayProjector.x + 1) * bounds.width / 2,
      y: (1 - rayProjector.y) * bounds.height / 2,
      depth: rayProjector.z,
    };
  }

  function unprojectPoint(screenX, screenY, z = 0) {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return null;
    const ndcX = screenX / bounds.width * 2 - 1;
    const ndcY = -(screenY / bounds.height * 2 - 1);
    const near = new THREE.Vector3(ndcX, ndcY, -1).unproject(camera);
    const far = new THREE.Vector3(ndcX, ndcY, 1).unproject(camera);
    const direction = far.clone().sub(near);
    if (direction.lengthSq() < 1e-16 || Math.abs(direction.z) < 1e-10) return null;
    const distance = (z - near.z) / direction.z;
    const world = near.clone().addScaledVector(direction, distance);
    return { x: world.x, y: world.y, z };
  }

  function raycast(screenX, screenY) {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return null;
    const pointer = new THREE.Vector2(
      screenX / bounds.width * 2 - 1,
      -(screenY / bounds.height * 2 - 1),
    );
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(content.children, true)
      .find((item) => item.object.userData.selectable);
    return hit ? {
      objectType: hit.object.userData.objectType,
      objectId: hit.object.userData.objectId,
      point: { x: hit.point.x, y: hit.point.y, z: hit.point.z },
      distance: hit.distance,
    } : null;
  }

  function unprojectOnPlane(screenX, screenY, planePoint = { x: 0, y: 0, z: 0 }, planeNormal = { x: 0, y: 0, z: 1 }) {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return null;
    const ndcX = screenX / bounds.width * 2 - 1;
    const ndcY = -(screenY / bounds.height * 2 - 1);
    const near = new THREE.Vector3(ndcX, ndcY, -1).unproject(camera);
    const far = new THREE.Vector3(ndcX, ndcY, 1).unproject(camera);
    const direction = far.clone().sub(near);
    const normal = toVector(planeNormal);
    const denominator = direction.dot(normal);
    if (Math.abs(denominator) < 1e-10) return null;
    const distance = toVector(planePoint).sub(near).dot(normal) / denominator;
    const world = near.clone().addScaledVector(direction, distance);
    return { x: world.x, y: world.y, z: world.z };
  }

  function snapPoint(point, enabled, spacing = 1) {
    if (!enabled) return point;
    const snap = (value) => Math.round(value / spacing) * spacing;
    return { x: snap(point.x), y: snap(point.y), z: snap(point.z) };
  }

  function setSelected(objectType, objectId) {
    content.traverse((object) => {
      if (!object.isMesh || !object.material) return;
      const selected = object.userData.objectType === objectType &&
        object.userData.objectId === objectId;
      if (object.material.emissive) {
        object.material.emissive.set(selected ? '#ed9b42' : '#000000');
        object.material.emissiveIntensity = selected ? .24 : 0;
      }
    });
  }

  function recoverContext() {
    const context = renderer.getContext();
    if (context?.isContextLost?.()) return false;
    renderer.setAnimationLoop(null);
    renderer.render(scene, camera);
    return true;
  }

  return {
    canvas,
    project,
    unprojectPoint,
    unprojectOnPlane,
    raycast,
    snapPoint,
    setSelected,
    recoverContext,
    render,
    updateScene,
  };
}
