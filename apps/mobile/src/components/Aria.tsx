import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing } from "react-native";
import Svg, { Circle, Ellipse, G, Path, Rect } from "react-native-svg";

interface Props {
  size?: number;
  /** Moves her mouth, e.g. while her reply is being read aloud. */
  talking?: boolean;
  /** Waves her hand. */
  waving?: boolean;
  /** Just her face, for small avatars. */
  faceOnly?: boolean;
}

/** Aria, the cartoon nurse. She bobs gently, blinks, and moves her mouth when she talks. */
export function Aria({ size = 140, talking = false, waving = false, faceOnly = false }: Props) {
  const [blink, setBlink] = useState(false);
  const [mouthOpen, setMouthOpen] = useState(false);
  const [waveUp, setWaveUp] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const bob = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
  }, []);

  useEffect(() => {
    if (reduceMotion) return;
    const id = setInterval(() => {
      setBlink(true);
      setTimeout(() => setBlink(false), 140);
    }, 3800);
    return () => clearInterval(id);
  }, [reduceMotion]);

  useEffect(() => {
    if (!talking || reduceMotion) {
      setMouthOpen(false);
      return;
    }
    const id = setInterval(() => setMouthOpen((o) => !o), 190);
    return () => clearInterval(id);
  }, [talking, reduceMotion]);

  useEffect(() => {
    if (!waving || reduceMotion) return;
    const id = setInterval(() => setWaveUp((w) => !w), 600);
    return () => clearInterval(id);
  }, [waving, reduceMotion]);

  useEffect(() => {
    if (reduceMotion || faceOnly) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: -5, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [bob, reduceMotion, faceOnly]);

  const eyeRy = blink ? 0.6 : 5;
  const mouth = mouthOpen
    ? "M69 87 Q80 104 91 87 Q80 92 69 87 Z"
    : "M70 89 Q80 99 90 89 Q80 94 70 89 Z";

  const face = (
    <>
      <Circle cx={80} cy={68} r={44} fill="#5A3825" />
      <Circle cx={80} cy={72} r={35} fill="#F6CDA8" />
      <Path d="M44 64 C48 38 70 30 84 32 C100 34 114 44 116 64 C104 52 90 48 78 50 C64 52 52 58 44 64 Z" fill="#5A3825" />
      <Path d="M50 40 L56 18 H104 L110 40 C96 33 64 33 50 40 Z" fill="#FFFFFF" stroke="#D9D0F5" strokeWidth={2} />
      <Rect x={77} y={20} width={6} height={14} rx={1} fill="#E5484D" />
      <Rect x={73} y={24} width={14} height={6} rx={1} fill="#E5484D" />
      <Circle cx={61} cy={84} r={6} fill="#F59AA0" opacity={0.7} />
      <Circle cx={99} cy={84} r={6} fill="#F59AA0" opacity={0.7} />
      <Ellipse cx={67} cy={72} rx={4} ry={eyeRy} fill="#2B2140" />
      <Ellipse cx={93} cy={72} rx={4} ry={eyeRy} fill="#2B2140" />
      <Path d={mouth} fill="#B33A4A" />
    </>
  );

  if (faceOnly) {
    return (
      <Svg width={size} height={size} viewBox="10 20 140 110" accessibilityLabel="Aria">
        {face}
      </Svg>
    );
  }

  return (
    <Animated.View style={{ transform: [{ translateY: bob }] }} accessible accessibilityLabel="Aria, your nurse companion">
      <Svg width={size} height={size * (170 / 160)} viewBox="0 0 160 170">
        <Path d="M28 172 C28 126 54 112 80 112 C106 112 132 126 132 172 Z" fill="#2BB3A3" />
        <G rotation={waveUp ? -18 : 0} origin="134, 140">
          <Path d="M122 140 C132 128 140 112 142 100" stroke="#2BB3A3" strokeWidth={14} strokeLinecap="round" fill="none" />
          <Circle cx={143} cy={96} r={9} fill="#F6CDA8" />
        </G>
        <Path d="M68 113 L80 132 L92 113 Z" fill="#F6CDA8" />
        <Path d="M62 118 C58 140 70 150 80 150 C90 150 102 140 98 118" stroke="#3A3F58" strokeWidth={3} fill="none" />
        <Circle cx={80} cy={152} r={5} fill="#3A3F58" />
        <Rect x={72} y={96} width={16} height={20} fill="#F6CDA8" />
        {face}
      </Svg>
    </Animated.View>
  );
}
