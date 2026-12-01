import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'

function PlaceholderStage() {
  return (
    <group>
      <mesh position={[0, 0.75, -5]}>
        <boxGeometry args={[18, 1.5, 10]} />
        <meshStandardMaterial color="#2b3245" />
      </mesh>
      <mesh position={[0, 6.5, -9.5]}>
        <planeGeometry args={[12, 6.75]} />
        <meshStandardMaterial color="#1b6fd1" emissive="#1b6fd1" emissiveIntensity={0.6} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 15]}>
        <planeGeometry args={[60, 50]} />
        <meshStandardMaterial color="#141824" />
      </mesh>
    </group>
  )
}

export default function App() {
  return (
    <div className="app">
      <Canvas camera={{ position: [0, 1.15, 15], fov: 60 }}>
        <color attach="background" args={['#07090f']} />
        <ambientLight intensity={0.35} />
        <directionalLight position={[5, 10, 5]} intensity={1.2} />
        <PlaceholderStage />
        <OrbitControls target={[0, 2, -5]} />
      </Canvas>
      <div className="overlay">
        <h1>좌석 시야 미리보기</h1>
        <p>개발 중인 테스트 화면입니다. 이번 주 안에 좌석 입력, 3D 시야, 비교 기능이 들어옵니다.</p>
      </div>
    </div>
  )
}
