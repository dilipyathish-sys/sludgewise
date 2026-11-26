/**
 * Engineering calculation helpers for SludgeWise.
 * Handles zero values and missing data safely.
 * Explicitly separates measured values from calculated estimates.
 */

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function calculateSludgeGenerationRate(
  sludgeGeneratedKg?: number | null,
  wastewaterTreatedM3?: number | null
): { rate: number | null; status: 'Calculated' | 'Unavailable' } {
  if (
    sludgeGeneratedKg === undefined ||
    sludgeGeneratedKg === null ||
    wastewaterTreatedM3 === undefined ||
    wastewaterTreatedM3 === null ||
    !Number.isFinite(sludgeGeneratedKg) ||
    !Number.isFinite(wastewaterTreatedM3) ||
    wastewaterTreatedM3 <= 0 ||
    sludgeGeneratedKg < 0
  ) {
    return { rate: null, status: 'Unavailable' };
  }
  return {
    rate: round2(sludgeGeneratedKg / wastewaterTreatedM3),
    status: 'Calculated',
  };
}

export function calculateSolidsAndMoisture(params: {
  drySolidsMassKg?: number | null;
  wetSludgeMassKg?: number | null;
  measuredMoisturePct?: number | null;
  measuredTotalSolidsPct?: number | null;
}): {
  totalSolidsPct: number;
  moistureContentPct: number;
  basis: 'Calculated from Mass' | 'Measured Lab Value';
} {
  const { drySolidsMassKg, wetSludgeMassKg, measuredMoisturePct, measuredTotalSolidsPct } = params;

  if (
    drySolidsMassKg !== undefined &&
    drySolidsMassKg !== null &&
    wetSludgeMassKg !== undefined &&
    wetSludgeMassKg !== null &&
    wetSludgeMassKg > 0 &&
    drySolidsMassKg >= 0 &&
    drySolidsMassKg <= wetSludgeMassKg
  ) {
    const totalSolidsPct = round2((drySolidsMassKg / wetSludgeMassKg) * 100);
    const moistureContentPct = round2(100 - totalSolidsPct);
    return {
      totalSolidsPct,
      moistureContentPct,
      basis: 'Calculated from Mass',
    };
  }

  if (
    measuredTotalSolidsPct !== undefined &&
    measuredTotalSolidsPct !== null &&
    Number.isFinite(measuredTotalSolidsPct)
  ) {
    const ts = Math.max(0, Math.min(100, round2(measuredTotalSolidsPct)));
    return {
      totalSolidsPct: ts,
      moistureContentPct: round2(100 - ts),
      basis: 'Measured Lab Value',
    };
  }

  const mc =
    measuredMoisturePct !== undefined &&
    measuredMoisturePct !== null &&
    Number.isFinite(measuredMoisturePct)
      ? Math.max(0, Math.min(100, round2(measuredMoisturePct)))
      : 0;
  return {
    totalSolidsPct: round2(100 - mc),
    moistureContentPct: mc,
    basis: 'Measured Lab Value',
  };
}

export function calculateProcessingMetrics(params: {
  inputSludgeKg?: number | null;
  outputSludgeKg?: number | null;
  initialMoisturePct?: number | null;
  finalMoisturePct?: number | null;
  operationalCostInr?: number | null;
}): {
  moistureReductionPct: number | null;
  massReductionPct: number | null;
  estimatedVolumeReductionPct: number | null;
  processingCostPerKg: number | null;
  efficiencyScorePct: number | null;
} {
  const {
    inputSludgeKg,
    outputSludgeKg,
    initialMoisturePct,
    finalMoisturePct,
    operationalCostInr,
  } = params;

  const moistureReductionPct =
    initialMoisturePct !== undefined &&
    initialMoisturePct !== null &&
    finalMoisturePct !== undefined &&
    finalMoisturePct !== null &&
    Number.isFinite(initialMoisturePct) &&
    Number.isFinite(finalMoisturePct)
      ? round2(initialMoisturePct - finalMoisturePct)
      : null;

  const massReductionPct =
    inputSludgeKg !== undefined &&
    inputSludgeKg !== null &&
    outputSludgeKg !== undefined &&
    outputSludgeKg !== null &&
    inputSludgeKg > 0 &&
    outputSludgeKg >= 0
      ? round2(((inputSludgeKg - outputSludgeKg) / inputSludgeKg) * 100)
      : null;

  // Estimated volume reduction accounts for water-phase density (~1000 kg/m3) vs dry-solids cake density (~1350 kg/m3)
  let estimatedVolumeReductionPct: number | null = null;
  if (
    inputSludgeKg &&
    inputSludgeKg > 0 &&
    outputSludgeKg !== undefined &&
    outputSludgeKg !== null &&
    outputSludgeKg >= 0 &&
    initialMoisturePct !== undefined &&
    initialMoisturePct !== null &&
    finalMoisturePct !== undefined &&
    finalMoisturePct !== null
  ) {
    const rhoIn = 1000 + (100 - initialMoisturePct) * 3.5;
    const rhoOut = 1000 + (100 - finalMoisturePct) * 3.5;
    const volIn = inputSludgeKg / rhoIn;
    const volOut = outputSludgeKg / rhoOut;
    if (volIn > 0) {
      estimatedVolumeReductionPct = round2(((volIn - volOut) / volIn) * 100);
    }
  }

  const processingCostPerKg =
    operationalCostInr !== undefined &&
    operationalCostInr !== null &&
    inputSludgeKg &&
    inputSludgeKg > 0
      ? round2(operationalCostInr / inputSludgeKg)
      : null;

  // Processing efficiency blends achieved mass reduction against theoretical solids-preserving dewatering target
  let efficiencyScorePct: number | null = null;
  if (massReductionPct !== null && moistureReductionPct !== null) {
    const weighted = Math.max(0, Math.min(100, massReductionPct * 0.7 + Math.max(0, moistureReductionPct) * 0.3));
    efficiencyScorePct = round2(weighted);
  } else if (massReductionPct !== null) {
    efficiencyScorePct = Math.max(0, Math.min(100, massReductionPct));
  }

  return {
    moistureReductionPct,
    massReductionPct,
    estimatedVolumeReductionPct,
    processingCostPerKg,
    efficiencyScorePct,
  };
}

export function calculateStorageUtilisation(
  currentStoredKg?: number | null,
  totalCapacityKg?: number | null
): number {
  if (
    currentStoredKg === undefined ||
    currentStoredKg === null ||
    totalCapacityKg === undefined ||
    totalCapacityKg === null ||
    totalCapacityKg <= 0 ||
    currentStoredKg < 0
  ) {
    return 0;
  }
  return round2((currentStoredKg / totalCapacityKg) * 100);
}

export function calculateDaysBetween(startIso: string, endDate = new Date()): number {
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return 0;
  const diffMs = Math.max(0, endDate.getTime() - start.getTime());
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}
