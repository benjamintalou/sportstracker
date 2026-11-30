"use client";

import { Box, Group, Paper, SegmentedControl, Stack, Text } from "@mantine/core";
import dayjs from "dayjs";
import "dayjs/locale/fr";
import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCount, formatDuration } from "@/lib/format";
import type { SleepBar } from "@/lib/sleep";

const COLOR = "var(--viz-sleep)";
const AXIS = "var(--mantine-color-dimmed)";
const GRID = "var(--viz-track)";
const BAND = "var(--viz-band)";
const Y_TICKS = [0, 25, 50, 75, 100];

type Mode = "day" | "week";

const MODES: Record<Mode, { label: string; hint: string }> = {
  day: { label: "Par jour", hint: "Score de chaque nuit. Les bandes alternées séparent les semaines (du lundi au dimanche)." },
  week: { label: "Par semaine", hint: "Score moyen de chaque semaine. Les bandes alternées séparent les mois." },
};

const fr = (date: string) => dayjs(date).locale("fr");

/** Garmin's own score bands. */
const quality = (score: number) => (score >= 90 ? "Excellent" : score >= 80 ? "Bon" : score >= 60 ? "Passable" : "Mauvais");

/** Sleep score as bars, per night or per week, with alternating bands marking weeks or months. */
export function SleepScoreChart({ days, weeks }: { days: SleepBar[]; weeks: SleepBar[] }) {
  const [mode, setMode] = useState<Mode>("day");
  const rows = mode === "day" ? days : weeks;

  // Consecutive bars of the same week (or month): one band and one axis label per run.
  const groups = useMemo(() => {
    const runs: { group: string; first: string; last: string }[] = [];
    for (const row of rows) {
      const run = runs.at(-1);
      if (run?.group === row.group) run.last = row.key;
      else runs.push({ group: row.group, first: row.key, last: row.key });
    }
    return runs;
  }, [rows]);

  const ticks = useMemo(() => groups.map((g) => g.first), [groups]);
  const tickLabel = (key: string) => (mode === "day" ? fr(key).format("D MMM") : fr(key).add(3, "day").format("MMM YY"));

  return (
    <Stack gap="sm">
      <Group justify="space-between" align="center" gap="sm">
        <Text fz="sm" c="dimmed" maw={520}>
          {MODES[mode].hint}
        </Text>
        <SegmentedControl
          size="xs"
          aria-label="Regroupement du graphique"
          value={mode}
          onChange={(value) => setMode(value as Mode)}
          data={(Object.keys(MODES) as Mode[]).map((value) => ({ value, label: MODES[value].label }))}
        />
      </Group>
      <Box h={{ base: 240, sm: 300 }} role="img" aria-label={`Score de sommeil sur 100, ${MODES[mode].label.toLowerCase()}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -20 }} barCategoryGap="20%">
            {groups.map((g, i) => (i % 2 === 1 ? <ReferenceArea key={g.group} x1={g.first} x2={g.last} fill={BAND} fillOpacity={0.7} stroke="none" ifOverflow="visible" /> : null))}
            <CartesianGrid vertical={false} stroke={GRID} strokeWidth={1} />
            <XAxis
              dataKey="key"
              ticks={ticks}
              tickFormatter={tickLabel}
              tick={{ fill: AXIS, fontSize: 12 }}
              axisLine={{ stroke: GRID }}
              tickLine={false}
              interval="preserveStart"
              minTickGap={12}
            />
            <YAxis domain={[0, 100]} ticks={Y_TICKS} tick={{ fill: AXIS, fontSize: 12 }} axisLine={false} tickLine={false} width={52} />
            <Tooltip
              cursor={{ fill: AXIS, fillOpacity: 0.15 }}
              content={(props) => <ScoreTooltip mode={mode} active={props.active} payload={props.payload as unknown as { payload: SleepBar }[]} />}
              isAnimationActive={false}
            />
            <Bar dataKey="score" fill={COLOR} radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </Box>
    </Stack>
  );
}

function ScoreTooltip({ mode, active, payload }: { mode: Mode; active?: boolean; payload?: readonly { payload: SleepBar }[] }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  const week = mode === "week";
  const title = week
    ? `Semaine du ${fr(row.key).format("D MMM")} au ${fr(row.key).add(6, "day").format("D MMM YYYY")}`
    : fr(row.key).format("dddd D MMMM YYYY");
  return (
    <Paper withBorder shadow="sm" p="xs" radius="md">
      <Text fz="xs" fw={600} mb={4}>
        {title}
      </Text>
      {row.nights === 0 ? (
        <Text fz="xs" c="dimmed">
          Pas de nuit suivie
        </Text>
      ) : (
        <>
          <TooltipRow
            swatch
            label={week ? "Score moyen" : "Score"}
            value={row.score === null ? "pas de score" : `${formatCount(row.score)} / 100 · ${quality(Math.round(row.score))}`}
          />
          {row.sleepSeconds !== null && <TooltipRow label={week ? "Durée moyenne" : "Durée"} value={formatDuration(row.sleepSeconds)} />}
          {week && <TooltipRow label="Nuits suivies" value={`${row.nights} sur 7`} />}
        </>
      )}
    </Paper>
  );
}

function TooltipRow({ label, value, swatch = false }: { label: string; value: string; swatch?: boolean }) {
  return (
    <Group gap="md" wrap="nowrap" justify="space-between">
      <Group gap={6} wrap="nowrap">
        <Box w={8} h={8} style={{ borderRadius: 2, background: swatch ? COLOR : "transparent" }} aria-hidden />
        <Text fz="xs" c="dimmed">
          {label}
        </Text>
      </Group>
      <Text fz="xs" fw={600} className="tabular">
        {value}
      </Text>
    </Group>
  );
}
