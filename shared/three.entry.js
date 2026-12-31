// The parts of three.js the games use. To rebuild three.min.js after a change here:
//
//   npm install --no-save three@0.188.0 esbuild@0.28.2
//   npx esbuild shared/three.entry.js --bundle --minify --format=iife --global-name=THREE \
//     --legal-comments=inline --outfile=shared/three.min.js
export {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, CatmullRomCurve3,
  CircleGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide, ExtrudeGeometry, Group,
  HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D,
  OctahedronGeometry, Path, PCFShadowMap, PerspectiveCamera, PlaneGeometry, RingGeometry, Scene, Shape,
  ShapeGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3, WebGLRenderer,
} from 'three'
export { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
