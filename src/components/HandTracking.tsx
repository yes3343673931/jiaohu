import React, { useEffect, useRef, useState } from 'react';
import '@tensorflow/tfjs-backend-webgl';
import * as handPoseDetection from '@tensorflow-models/hand-pose-detection';

export interface HandTrackingProps {
  onHandsDetected: (hands: handPoseDetection.Hand[]) => void;
}

export function HandTracking({ onHandsDetected }: HandTrackingProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [detector, setDetector] = useState<handPoseDetection.HandDetector | null>(null);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const animationRef = useRef<number>(0);

  useEffect(() => {
    async function initDetector() {
      const model = handPoseDetection.SupportedModels.MediaPipeHands;
      const detectorConfig = {
        runtime: 'tfjs',
        modelType: 'lite',
        maxHands: 2,
      } as handPoseDetection.MediaPipeHandsTfjsModelConfig;
      try {
        const _detector = await handPoseDetection.createDetector(model, detectorConfig);
        setDetector(_detector);
      } catch (err) {
        console.error("Error creating hand detector:", err);
      }
    }
    initDetector();
  }, []);

  useEffect(() => {
    async function setupCamera() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        console.error("Browser API navigator.mediaDevices.getUserMedia not available");
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: 'user', width: 640, height: 480 },
        });

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.onloadedmetadata = () => {
            videoRef.current?.play();
            setIsCameraReady(true);
          };
        }
      } catch (err) {
        console.error("Error accessing camera:", err);
      }
    }

    setupCamera();

    return () => {
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  useEffect(() => {
    async function detectHands() {
      if (!detector || !isCameraReady || !videoRef.current) return;

      if (videoRef.current.readyState >= 2) {
        const hands = await detector.estimateHands(videoRef.current, { flipHorizontal: true });
        onHandsDetected(hands);
      }
      animationRef.current = requestAnimationFrame(detectHands);
    }

    if (isCameraReady && detector) {
      detectHands();
    }

    return () => {
      cancelAnimationFrame(animationRef.current);
    };
  }, [detector, isCameraReady, onHandsDetected]);

  return (
    <video
      ref={videoRef}
      style={{ display: 'none' }}
      playsInline
      muted
      autoPlay
    />
  );
}
