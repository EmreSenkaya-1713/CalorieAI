import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { colors } from '../theme/colors';

export function CalorieRing({ consumed = 0, goal = 2000 }) {
  const size = 168;
  const stroke = 14;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const ratio = goal > 0 ? Math.min(1, consumed / goal) : 0;
  const over = consumed > goal;
  const remaining = Math.max(0, Math.round(goal - consumed));
  const offset = c * (1 - ratio);

  return (
    <View style={styles.ringWrap}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.cardAlt}
          strokeWidth={stroke}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={over ? colors.danger : colors.primary}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={styles.ringCenter}>
        <Text style={[styles.ringNum, over && { color: colors.danger }]}>
          {over ? `+${Math.round(consumed - goal)}` : remaining}
        </Text>
        <Text style={styles.ringLabel}>
          {over ? 'aşım (kcal)' : 'kalan kcal'}
        </Text>
        <Text style={styles.ringPct}>%{Math.round(ratio * 100)}</Text>
      </View>
    </View>
  );
}

export function MacroBar({ label, value, goal, color }) {
  const pct = Math.min(100, goal > 0 ? Math.round((value / goal) * 100) : 0);
  const surface = color === colors.protein ? colors.lilacSurface
    : color === colors.carbs ? colors.peachSurface : colors.dangerSurface;
  return (
    <View style={[styles.macroCard, { backgroundColor: surface }]}>
      <Text style={styles.macroTitle}>{label}</Text>
      <Text style={[styles.macroBig, { color }]}>{Math.round(value)}g</Text>
      <Text style={styles.macroGoal}>/ {Math.round(goal)}g</Text>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${pct}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

export function WeeklyChart({ points = [], goal = 2000 }) {
  const data = points.length
    ? points.slice(-7)
    : [{ Date: 'Bugün', Calories: 0 }];
  const maxVal = Math.max(goal * 1.15, ...data.map((d) => Number(d.Calories) || 0), 200);
  const width = 320;
  const height = 152;
  const chartBottom = 122;
  const chartHeight = 96;
  const barW = Math.max(20, Math.min(34, Math.floor((width - 28) / Math.max(data.length, 1)) - 10));
  const goalY = chartBottom - Math.round((goal / maxVal) * chartHeight);

  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
      <Line
        x1={10}
        y1={goalY}
        x2={width - 10}
        y2={goalY}
        stroke={colors.muted}
        strokeWidth={1}
        strokeDasharray="4 4"
        opacity={0.45}
      />
      {data.map((pt, i) => {
        const val = Number(pt.Calories) || 0;
        const barH = Math.max(6, Math.round((val / maxVal) * chartHeight));
        const x = 18 + i * ((width - 36) / Math.max(data.length, 1));
        const y = chartBottom - barH;
        const label = String(pt.Date || '').slice(5, 10) || String(pt.Date || '').slice(0, 3);
        return (
          <React.Fragment key={`${label}-${i}`}>
            <Rect
              x={x}
              y={y}
              width={barW}
              height={barH}
              rx={7}
              fill={val > goal ? colors.danger : colors.primary}
            />
            <SvgText
              x={x + barW / 2}
              y={y - 5}
              fontSize="9"
              fill={colors.muted}
              textAnchor="middle"
            >
              {val > 0 ? Math.round(val) : ''}
            </SvgText>
            <SvgText
              x={x + barW / 2}
              y={140}
              fontSize="10"
              fill={colors.muted}
              textAnchor="middle"
            >
              {label}
            </SvgText>
          </React.Fragment>
        );
      })}
    </Svg>
  );
}

export function WeightChart({ points = [] }) {
  if (!points || points.length === 0) {
    return (
      <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center', paddingVertical: 14 }}>
        İlk kilonuzu kaydettiğinizde değişim grafiği burada oluşur.
      </Text>
    );
  }
  const vals = points.map((p) => Number(p.WeightKg) || 0);
  const minW = Math.floor(Math.min(...vals) - 1);
  const maxW = Math.ceil(Math.max(...vals) + 1);
  const span = Math.max(1, maxW - minW);
  const width = 300;
  const height = 116;
  const padX = 24;
  const padY = 20;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;
  const times = points.map((p) => Date.parse(String(p.Date).slice(0, 10) + 'T00:00:00Z'));
  const firstTime = times[0];
  const timeSpan = times[times.length - 1] - firstTime;

  const coords = points.map((p, i) => {
    const x = points.length === 1 || !Number.isFinite(timeSpan) || timeSpan <= 0
      ? width / 2
      : padX + ((times[i] - firstTime) / timeSpan) * usableW;
    const y = padY + (1 - ((Number(p.WeightKg) || 0) - minW) / span) * usableH;
    const date = String(p.Date || '').slice(0, 10);
    return { x, y, val: Number(p.WeightKg) || 0, label: `${date.slice(8, 10)}.${date.slice(5, 7)}` };
  });

  const linePts = coords.map((c) => `${c.x},${c.y}`).join(' ');

  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
      {coords.length > 1 && (
        <Polyline
          points={linePts}
          fill="none"
          stroke={colors.accent}
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
      {coords.map((c, idx) => (
        <React.Fragment key={`${c.label}-${idx}`}>
          <Circle cx={c.x} cy={c.y} r={coords.length > 30 ? 2 : 4} fill={colors.primary} />
          {(coords.length <= 8 || idx === coords.length - 1) && (
            <SvgText x={c.x} y={c.y - 8} fontSize="9" fill={colors.text} textAnchor="middle">
              {c.val.toFixed(1)}
            </SvgText>
          )}
          {(idx === 0 || idx === coords.length - 1 || coords.length <= 5) && (
            <SvgText x={c.x} y={height - 4} fontSize="9" fill={colors.muted} textAnchor="middle">
              {c.label}
            </SvgText>
          )}
        </React.Fragment>
      ))}
    </Svg>
  );
}

const styles = StyleSheet.create({
  ringWrap: { alignItems: 'center', justifyContent: 'center', position: 'relative' },
  ringCenter: { position: 'absolute', alignItems: 'center' },
  ringNum: { color: colors.text, fontSize: 32, fontWeight: '900' },
  ringLabel: { color: colors.muted, fontSize: 12, marginTop: 1 },
  ringPct: { color: colors.primary, fontSize: 11, fontWeight: '700', marginTop: 3 },
  macroCard: {
    flex: 1,
    backgroundColor: colors.cardAlt,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  macroTitle: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  macroBig: { fontSize: 18, fontWeight: '800', marginTop: 4 },
  macroGoal: { color: colors.muted, fontSize: 11, marginBottom: 8 },
  track: { height: 6, backgroundColor: colors.bg, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
});
