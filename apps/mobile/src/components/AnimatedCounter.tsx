import React, { useEffect, useState } from 'react';
import { Text } from 'react-native';

interface AnimatedCounterProps {
  target: number;
  suffix?: string;
  duration?: number;
  className?: string;
  triggerKey?: any;
}

export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  target,
  suffix = '',
  duration = 2200,
  className = '',
  triggerKey,
}) => {
  const [count, setCount] = useState<number>(0);

  useEffect(() => {
    setCount(0);
    let startTimestamp: number | null = null;
    let animationFrameId: number;

    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / duration, 1);
      
      // Easing out cubic para desaceleración elegante cerca del final
      const easedProgress = 1 - Math.pow(1 - progress, 3);
      setCount(Math.floor(easedProgress * target));

      if (progress < 1) {
        animationFrameId = requestAnimationFrame(step);
      } else {
        setCount(target);
      }
    };

    animationFrameId = requestAnimationFrame(step);

    return () => {
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
    };
  }, [target, duration, triggerKey]);

  const formattedValue = target >= 1000 ? count.toLocaleString('es-CL') : count;

  return (
    <Text className={className}>
      {formattedValue}
      {suffix}
    </Text>
  );
};
