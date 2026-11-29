import React from 'react';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';

export const PostFX: React.FC = () => {
  return (
    <EffectComposer multisampling={4}>
      <Bloom
        mipmapBlur
        luminanceThreshold={1.15}
        luminanceSmoothing={0.25}
        intensity={0.42}
      />
      <Vignette eskil={false} offset={0.32} darkness={0.38} />
    </EffectComposer>
  );
};
