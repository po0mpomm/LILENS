import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { CameraControls } from '@react-three/drei';
import type CameraControlsImpl from 'camera-controls';
import { getPlayerDeathTime, positionAtTime3D } from '../lib/interp';
import { CameraMode3D, MapInfo, MatchData, TerrainData } from '../types';
import { sampleTerrainHeight, uvToWorldXZ, yNormToWorldY } from './coord3D';

interface CameraRigProps {
  mode: CameraMode3D;
  mapInfo: MapInfo;
  terrain: TerrainData | null;
  match: MatchData | null;
  selectedPlayerUid: string | null;
  playbackT: number;
  verticalExag?: number;
  resetSignal?: number;
  topDownSignal?: number;
  zoomSignal?: { dir: 1 | -1; seq: number } | null;
  flyTarget?: { u: number; v: number; close?: boolean; seq: number } | null;
  onBearingChange?: (deg: number) => void;
}

export const CameraRig: React.FC<CameraRigProps> = ({
  mode,
  mapInfo,
  terrain,
  match,
  selectedPlayerUid,
  playbackT,
  verticalExag = 1.6,
  resetSignal = 0,
  topDownSignal = 0,
  zoomSignal = null,
  flyTarget = null,
  onBearingChange,
}) => {
  const controlsRef = useRef<CameraControlsImpl>(null);
  const { camera } = useThree();
  const lastBearingRef = useRef<number>(-999);
  const lastFlyIdxRef = useRef<number>(-1);
  const fppEyeRef = useRef<THREE.Vector3 | null>(null);
  const fppLookRef = useRef<THREE.Vector3 | null>(null);
  const fppForwardRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, -1));
  const aspect = mapInfo.w / Math.max(1, mapInfo.h);

  // Sync CameraControls cleanly when switching out of FPP or when map/reset changes
  useEffect(() => {
    if (mode !== 'pov') {
      fppEyeRef.current = null;
      fppLookRef.current = null;
    }
  }, [mode]);

  // Reset / initial framing when map changes or resetSignal increments
  useEffect(() => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    ctrl.setLookAt(0, 62, 68, 0, 2, 0, true);
  }, [mapInfo.image, resetSignal]);

  // Instant Top-Down tactical snap
  useEffect(() => {
    if (topDownSignal === 0) return;
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    ctrl.setLookAt(0, 112, 0.01, 0, 0, 0, true);
  }, [topDownSignal]);

  // Smooth + / - Zoom dolly
  useEffect(() => {
    if (!zoomSignal) return;
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    ctrl.dolly(zoomSignal.dir * 16, true);
  }, [zoomSignal]);

  // Fly to specific UV target (e.g. from Pillar click, Zone Box, or Kill Feed click)
  useEffect(() => {
    if (!flyTarget) return;
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    const [wx, wz] = uvToWorldXZ(flyTarget.u, flyTarget.v, aspect);
    const wy = sampleTerrainHeight(terrain, flyTarget.u, flyTarget.v, verticalExag);
    if (flyTarget.close) {
      ctrl.setLookAt(wx + 6.5, wy + 10.5, wz + 8.5, wx, wy + 1.5, wz, true);
    } else {
      ctrl.setLookAt(wx + 12, wy + 18, wz + 16, wx, wy + 1, wz, true);
    }
  }, [flyTarget, aspect, terrain, verticalExag]);

  useFrame(({ clock }, delta) => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;

    // Report camera azimuth bearing to top compass (throttled to >=2 deg change)
    if (onBearingChange) {
      const dir = new THREE.Vector3();
      camera.getWorldDirection(dir);
      const deg = Math.round(((Math.atan2(dir.x, -dir.z) * 180) / Math.PI + 360) % 360);
      if (Math.abs(deg - lastBearingRef.current) >= 2) {
        lastBearingRef.current = deg;
        onBearingChange(deg);
      }
    }

    if (mode === 'pov' && match) {
      // Silky-smooth First-Person Perspective (FPP) using frame-rate-independent exponential damping
      const targetPlayer =
        match.players.find((p) => p.uid === selectedPlayerUid) ??
        match.players.find((p) => !p.bot) ??
        match.players[0];

      if (targetPlayer && targetPlayer.path.length > 0) {
        const deathT = getPlayerDeathTime(targetPlayer);
        const effT = Math.min(playbackT, deathT);
        const pNow = positionAtTime3D(targetPlayer.path, effT);
        const pAhead = positionAtTime3D(targetPlayer.path, Math.min(effT + 5.0, deathT));
        const pFar = positionAtTime3D(targetPlayer.path, Math.min(effT + 10.0, deathT));

        if (pNow) {
          const [px, pz] = uvToWorldXZ(pNow[0], pNow[1], aspect);
          const groundNow = sampleTerrainHeight(terrain, pNow[0], pNow[1], verticalExag);
          const py =
            pNow[2] > 0
              ? Math.max(groundNow, yNormToWorldY(pNow[2], verticalExag))
              : groundNow;

          const desiredFwd = new THREE.Vector3();
          const lookSample = pFar ?? pAhead;
          if (lookSample) {
            const [ax, az] = uvToWorldXZ(lookSample[0], lookSample[1], aspect);
            const ay =
              lookSample[2] > 0
                ? yNormToWorldY(lookSample[2], verticalExag)
                : sampleTerrainHeight(terrain, lookSample[0], lookSample[1], verticalExag);
            desiredFwd.set(ax - px, (ay - py) * 0.35, az - pz);
          }
          if (desiredFwd.lengthSq() > 0.04) {
            desiredFwd.normalize();
            const turnAlpha = 1 - Math.exp(-3.2 * Math.min(delta, 0.05));
            fppForwardRef.current.lerp(desiredFwd, turnAlpha).normalize();
          }

          const fwd = fppForwardRef.current;
          const targetEye = new THREE.Vector3(px, py + 2.0, pz);
          const targetLook = new THREE.Vector3(
            px + fwd.x * 18,
            py + 1.85 + fwd.y * 10 - 0.35,
            pz + fwd.z * 18
          );

          if (!fppEyeRef.current || !fppLookRef.current) {
            fppEyeRef.current = targetEye.clone();
            fppLookRef.current = targetLook.clone();
          } else {
            const eyeAlpha = 1 - Math.exp(-8.5 * Math.min(delta, 0.05));
            const lookAlpha = 1 - Math.exp(-5.5 * Math.min(delta, 0.05));
            fppEyeRef.current.lerp(targetEye, eyeAlpha);
            fppLookRef.current.lerp(targetLook, lookAlpha);
          }

          camera.position.copy(fppEyeRef.current);
          camera.lookAt(fppLookRef.current);
        }
      }
    } else if (mode === 'flythrough') {
      if (match) {
        const events = match.players.flatMap((p) =>
          p.ev.filter((e) => e[3] === 'K' || e[3] === 'BK' || e[3] === 'S')
        );
        if (events.length > 0) {
          const sorted = [...events].sort((a, b) => a[0] - b[0]);
          const idx = Math.floor(clock.elapsedTime / 5.5) % sorted.length;
          if (idx !== lastFlyIdxRef.current) {
            lastFlyIdxRef.current = idx;
            const ev = sorted[idx];
            const [wx, wz] = uvToWorldXZ(ev[1], ev[2], aspect);
            const wy = sampleTerrainHeight(terrain, ev[1], ev[2], verticalExag);
            ctrl.setLookAt(wx + 14, wy + 16, wz + 16, wx, wy + 1.2, wz, true);
          }
          return;
        }
      }
      ctrl.azimuthAngle += delta * 0.14;
    }
  });

  return (
    <CameraControls
      ref={controlsRef}
      makeDefault
      smoothTime={0.32}
      minDistance={3}
      maxDistance={160}
      maxPolarAngle={Math.PI * 0.48}
      enabled={mode === 'orbit'}
    />
  );
};
