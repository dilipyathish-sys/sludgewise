import { Router } from 'express';
import { db } from '../db/repository.ts';
import { authenticateToken } from '../middleware/auth.ts';
import { round2 } from '../utils/calculations.ts';

const router = Router();
router.use(authenticateToken);

router.get('/problem-analysis', async (req, res) => {
  try {
    const industryId = req.query.industryId ? String(req.query.industryId) : undefined;
    const filter = industryId && industryId !== 'all' ? { industryId } : {};

    const [
      industries,
      sludge,
      chars,
      proc,
      stor,
      trans,
      disp,
      comp,
      safety,
      settings,
    ] = await Promise.all([
      db.industries.find(industryId && industryId !== 'all' ? { _id: industryId } : {}),
      db.sludgeRecords.find(filter),
      db.characterisationRecords.find(filter),
      db.processingRecords.find(filter),
      db.storageRecords.find(filter),
      db.transportationRecords.find(filter),
      db.disposalRecords.find(filter),
      db.complianceRecords.find(filter),
      db.safetyInspections.find(filter),
      db.systemSettings.findOne({ key: 'default' }),
    ]);

    // 1. Sludge Generation per m³ of wastewater treated
    const totalWastewaterM3 = round2(sludge.reduce((a, r) => a + r.wastewaterTreatedM3, 0));
    const totalSludgeKg = round2(sludge.reduce((a, r) => a + r.sludgeGeneratedKg, 0));
    const overallRateKgPerM3 =
      totalWastewaterM3 > 0 ? round2(totalSludgeKg / totalWastewaterM3) : 0;
    const avgSlurryMoisturePct = sludge.length
      ? round2(sludge.reduce((a, r) => a + r.moistureContentPct, 0) / sludge.length)
      : 0;
    const drySolidsEstimatedKg = round2(totalSludgeKg * ((100 - avgSlurryMoisturePct) / 100));

    const unitMap = new Map<
      string,
      {
        etpUnitCode: string;
        industryName: string;
        wastewaterM3: number;
        sludgeKg: number;
        moistureSum: number;
        count: number;
        sources: Set<string>;
        chemicals: Set<string>;
      }
    >();

    for (const r of sludge) {
      const key = `${r.industryName}::${r.etpUnitCode}`;
      const entry = unitMap.get(key) || {
        etpUnitCode: r.etpUnitCode,
        industryName: r.industryName,
        wastewaterM3: 0,
        sludgeKg: 0,
        moistureSum: 0,
        count: 0,
        sources: new Set<string>(),
        chemicals: new Set<string>(),
      };
      entry.wastewaterM3 = round2(entry.wastewaterM3 + r.wastewaterTreatedM3);
      entry.sludgeKg = round2(entry.sludgeKg + r.sludgeGeneratedKg);
      entry.moistureSum += r.moistureContentPct;
      entry.count += 1;
      if (r.generationSource) entry.sources.add(r.generationSource);
      if (r.treatmentChemicalsUsed) entry.chemicals.add(r.treatmentChemicalsUsed);
      unitMap.set(key, entry);
    }

    const unitBreakdown = Array.from(unitMap.values()).map((u) => ({
      etpUnitCode: u.etpUnitCode,
      industryName: u.industryName,
      wastewaterM3: u.wastewaterM3,
      sludgeKg: u.sludgeKg,
      rateKgPerM3: u.wastewaterM3 > 0 ? round2(u.sludgeKg / u.wastewaterM3) : 0,
      avgMoisturePct: u.count > 0 ? round2(u.moistureSum / u.count) : 0,
      sources: Array.from(u.sources).join(', '),
      chemicals: Array.from(u.chemicals).join('; '),
    }));

    // 2. Sludge Characterisation (Physical & Chemical)
    const lim = settings?.characterisationLimits;
    const avgLabMoisturePct = chars.length
      ? round2(chars.reduce((a, c) => a + c.moistureContentPct, 0) / chars.length)
      : 0;
    const avgTotalSolidsPct = chars.length
      ? round2(chars.reduce((a, c) => a + c.totalSolidsPct, 0) / chars.length)
      : 0;
    const avgDensityKgM3 = chars.length
      ? round2(chars.reduce((a, c) => a + c.sludgeDensityKgM3, 0) / chars.length)
      : 0;

    const avgOrMax = (vals: number[]) =>
      vals.length
        ? {
            avg: round2(vals.reduce((a, b) => a + b, 0) / vals.length),
            min: round2(Math.min(...vals)),
            max: round2(Math.max(...vals)),
          }
        : { avg: 0, min: 0, max: 0 };

    const phStats = avgOrMax(chars.map((c) => c.pH));
    const codStats = avgOrMax(chars.map((c) => c.codMgL));
    const ogStats = avgOrMax(chars.map((c) => c.oilAndGreaseMgKg));
    const phenolStats = avgOrMax(chars.map((c) => c.phenolMgKg));
    const sulphideStats = avgOrMax(chars.map((c) => c.sulphideMgKg));
    const crStats = avgOrMax(chars.map((c) => c.heavyMetals?.chromiumMgKg ?? 0));
    const pbStats = avgOrMax(chars.map((c) => c.heavyMetals?.leadMgKg ?? 0));

    const chemicalParameters = [
      {
        parameter: 'pH',
        unit: 'pH units',
        avg: phStats.avg,
        peak: phStats.max,
        range: `${phStats.min} – ${phStats.max}`,
        limitText: lim ? `${lim.pH.min ?? 0} – ${lim.pH.max ?? 14}` : 'Configured in Settings',
        exceedances: lim
          ? chars.filter(
              (c) =>
                (lim.pH.min !== undefined && c.pH < lim.pH.min) ||
                (lim.pH.max !== undefined && c.pH > lim.pH.max)
            ).length
          : 0,
      },
      {
        parameter: 'COD',
        unit: 'mg/L',
        avg: codStats.avg,
        peak: codStats.max,
        range: `${codStats.min} – ${codStats.max}`,
        limitText: lim?.codMgL.max !== undefined ? `≤ ${lim.codMgL.max}` : '—',
        exceedances:
          lim?.codMgL.max !== undefined
            ? chars.filter((c) => c.codMgL > lim.codMgL.max!).length
            : 0,
      },
      {
        parameter: 'Oil & Grease',
        unit: 'mg/kg',
        avg: ogStats.avg,
        peak: ogStats.max,
        range: `${ogStats.min} – ${ogStats.max}`,
        limitText: lim?.oilAndGreaseMgKg.max !== undefined ? `≤ ${lim.oilAndGreaseMgKg.max}` : '—',
        exceedances:
          lim?.oilAndGreaseMgKg.max !== undefined
            ? chars.filter((c) => c.oilAndGreaseMgKg > lim.oilAndGreaseMgKg.max!).length
            : 0,
      },
      {
        parameter: 'Phenol',
        unit: 'mg/kg',
        avg: phenolStats.avg,
        peak: phenolStats.max,
        range: `${phenolStats.min} – ${phenolStats.max}`,
        limitText: lim?.phenolMgKg.max !== undefined ? `≤ ${lim.phenolMgKg.max}` : '—',
        exceedances:
          lim?.phenolMgKg.max !== undefined
            ? chars.filter((c) => c.phenolMgKg > lim.phenolMgKg.max!).length
            : 0,
      },
      {
        parameter: 'Sulphide',
        unit: 'mg/kg',
        avg: sulphideStats.avg,
        peak: sulphideStats.max,
        range: `${sulphideStats.min} – ${sulphideStats.max}`,
        limitText: lim?.sulphideMgKg.max !== undefined ? `≤ ${lim.sulphideMgKg.max}` : '—',
        exceedances:
          lim?.sulphideMgKg.max !== undefined
            ? chars.filter((c) => c.sulphideMgKg > lim.sulphideMgKg.max!).length
            : 0,
      },
      {
        parameter: 'Chromium (Total)',
        unit: 'mg/kg',
        avg: crStats.avg,
        peak: crStats.max,
        range: `${crStats.min} – ${crStats.max}`,
        limitText: lim?.chromiumMgKg.max !== undefined ? `≤ ${lim.chromiumMgKg.max}` : '—',
        exceedances:
          lim?.chromiumMgKg.max !== undefined
            ? chars.filter((c) => (c.heavyMetals?.chromiumMgKg ?? 0) > lim.chromiumMgKg.max!).length
            : 0,
      },
      {
        parameter: 'Lead',
        unit: 'mg/kg',
        avg: pbStats.avg,
        peak: pbStats.max,
        range: `${pbStats.min} – ${pbStats.max}`,
        limitText: lim?.leadMgKg.max !== undefined ? `≤ ${lim.leadMgKg.max}` : '—',
        exceedances:
          lim?.leadMgKg.max !== undefined
            ? chars.filter((c) => (c.heavyMetals?.leadMgKg ?? 0) > lim.leadMgKg.max!).length
            : 0,
      },
    ];

    // 3. Handling Difficulties
    const dewateringBatches = proc.filter((p) => p.processStage === 'Sludge Dewatering');
    const dryingBatches = proc.filter((p) => p.processStage === 'Sludge Drying');
    const avgFinalCakeMoisturePct = dewateringBatches.length
      ? round2(
          dewateringBatches.reduce((a, b) => a + b.finalMoisturePct, 0) / dewateringBatches.length
        )
      : proc.length
      ? round2(proc.reduce((a, b) => a + b.finalMoisturePct, 0) / proc.length)
      : 0;
    const totalChemicalKg = round2(proc.reduce((a, p) => a + p.chemicalConsumptionKg, 0));
    const totalProcCostInr = round2(proc.reduce((a, p) => a + p.operationalCostInr, 0));
    const totalProcInputKg = round2(proc.reduce((a, p) => a + p.inputSludgeKg, 0));
    const totalProcOutputKg = round2(proc.reduce((a, p) => a + p.outputSludgeKg, 0));
    const avgProcCostPerKg = totalProcInputKg > 0 ? round2(totalProcCostInr / totalProcInputKg) : 0;

    const disposalRate = settings?.baselineDisposalCostPerKgInr ?? 14.5;
    const totalDisposedKg = round2(disp.reduce((a, d) => a + d.quantityDisposedKg, 0));
    const estDisposalSpendInr = round2(totalDisposedKg * disposalRate);
    const totalStoredKg = round2(stor.reduce((a, s) => a + s.currentQuantityKg, 0));
    const totalCapacityKg = round2(stor.reduce((a, s) => a + s.capacityKg, 0));
    const storageUtilisationPct =
      totalCapacityKg > 0 ? round2((totalStoredKg / totalCapacityKg) * 100) : 0;

    let leachateEvents = 0;
    let odourEvents = 0;
    for (const b of stor) {
      leachateEvents += b.leachateLogs.filter((l) => l.detected).length;
      odourEvents += b.odourLogs.filter(
        (o) => o.intensity === 'Moderate' || o.intensity === 'Severe'
      ).length;
    }

    const nearCapBays = stor.filter((s) => s.utilisationPct >= (settings?.storageCapacityAlertPct ?? 80));
    const durationWarnBays = stor.filter(
      (s) => s.storageDurationDays >= (settings?.storageDurationWarningDays ?? 75)
    );
    const maxStorageDays = stor.length ? Math.max(...stor.map((s) => s.storageDurationDays)) : 0;

    const avgStoredMoisturePct = stor.length
      ? round2(stor.reduce((a, s) => a + s.moistureContentPct, 0) / stor.length)
      : avgFinalCakeMoisturePct || 68;
    const waterHaulingCostInr = round2(totalDisposedKg * (avgStoredMoisturePct / 100) * disposalRate);

    // 4. Compliance & Regulatory Issues
    const now = Date.now();
    const expiringCompliance = comp.filter((c) => {
      const days = Math.ceil((new Date(c.expiryDate).getTime() - now) / 86400000);
      return days <= 30;
    });
    const pendingCompliance = comp.filter((c) => c.status !== 'Verified');
    const pendingDisposal = disp.filter((d) => d.verificationStatus !== 'Verified');
    const inTransitShipments = trans.filter(
      (t) => t.shipmentStatus === 'In Transit' || t.shipmentStatus === 'Scheduled'
    );
    const avgPpePct = safety.length
      ? round2(safety.reduce((a, s) => a + s.ppeCompliancePct, 0) / safety.length)
      : 100;
    const safetyIssuesCount = safety.filter(
      (s) => !s.leachateContainmentOk || !s.ventilationOdourControlOk || s.incidentReported
    ).length;

    // 5. Volume Reduction Metrics
    const massReducedKg = round2(Math.max(0, totalProcInputKg - totalProcOutputKg));
    const overallMassReductionPct =
      totalProcInputKg > 0 ? round2((massReducedKg / totalProcInputKg) * 100) : 0;
    const avgMoistureDropPts = proc.length
      ? round2(proc.reduce((a, p) => a + (p.moistureReductionPct ?? 0), 0) / proc.length)
      : 0;
    const avgVolumeReductionPct = proc.length
      ? round2(proc.reduce((a, p) => a + (p.estimatedVolumeReductionPct ?? 0), 0) / proc.length)
      : 0;
    const netSavingsEstimateInr = round2(massReducedKg * disposalRate - totalProcCostInr);

    // 6. Auto-Detected Gaps in Current Practice
    const gaps: Array<{
      id: string;
      area: string;
      severity: 'critical' | 'warning' | 'info';
      gapTitle: string;
      observedEvidence: string;
      riskImpact: string;
      recommendedAction: string;
    }> = [];

    if (avgSlurryMoisturePct >= (settings?.moistureAlertThresholdPct ?? 95)) {
      gaps.push({
        id: 'gap-moisture',
        area: 'Thickening & Dewatering',
        severity: 'warning',
        gapTitle: 'High incoming slurry moisture (>95%) overloading mechanical dewatering',
        observedEvidence: `Average raw ETP slurry moisture is ${avgSlurryMoisturePct}% (${overallRateKgPerM3} kg/m³ generation intensity).`,
        riskImpact: 'Increases filter cycle time, chemical polymer demand, and pump hydraulic load.',
        recommendedAction:
          'Add gravity picket-fence thickening with jar-tested polyelectrolyte conditioning prior to filter press feed.',
      });
    }

    if (dryingBatches.length === 0 || avgFinalCakeMoisturePct > 55) {
      gaps.push({
        id: 'gap-drying',
        area: 'Cake Drying & Cost',
        severity: 'warning',
        gapTitle: 'Dewatered cake retains ~65–72% moisture without thermal/solar post-drying',
        observedEvidence: `${dryingBatches.length} drying batch(es) logged; average post-dewatering cake moisture is ${avgFinalCakeMoisturePct}% (water accounts for ~₹${waterHaulingCostInr.toLocaleString()} in disposal spend).`,
        riskImpact: 'High haulage weight to TSDF, elevated ₹/ton disposal expenditure, and leachate risk during storage.',
        recommendedAction:
          'Integrate enclosed paddle drying or covered solar drying beds to reach 25–35% moisture for cement kiln co-processing.',
      });
    }

    const flaggedLabCount = chars.filter((c) => c.attentionRequired).length;
    if (flaggedLabCount > 0 || ogStats.max > (lim?.oilAndGreaseMgKg.max ?? 4000)) {
      gaps.push({
        id: 'gap-characterisation',
        area: 'Sludge Characterisation',
        severity: 'critical',
        gapTitle: 'Elevated oil, grease, organics, or heavy metals in lab samples',
        observedEvidence: `${flaggedLabCount} of ${chars.length} lab sample(s) exceeded configured limits (peak Oil & Grease: ${ogStats.max} mg/kg, peak COD: ${codStats.max} mg/L).`,
        riskImpact: 'Oil & grease blinds filter press cloths; heavy metals restrict reuse and trigger Schedule-I hazardous norms.',
        recommendedAction:
          'Install upstream DAF/oil-skimmer before coagulation and segregate high-metal chemical sludge streams.',
      });
    }

    if (leachateEvents > 0 || odourEvents > 0 || safetyIssuesCount > 0) {
      gaps.push({
        id: 'gap-odour-leachate',
        area: 'Odour, Leachate & EHS Safety',
        severity: 'critical',
        gapTitle: 'Active odour emissions, leachate seepage, or containment deficiencies',
        observedEvidence: `${odourEvents} Moderate/Severe odour event(s), ${leachateEvents} leachate detection(s), and ${safetyIssuesCount} EHS containment/ventilation issue(s) recorded.`,
        riskImpact: 'Anaerobic H₂S/mercaptan nuisance, groundwater contamination risk, and operator respiratory exposure.',
        recommendedAction:
          'Retrofit covered HDPE-lined bays with closed leachate return sumps to ETP equalization and activated-carbon H₂S scrubbers.',
      });
    }

    if (nearCapBays.length > 0 || durationWarnBays.length > 0) {
      gaps.push({
        id: 'gap-storage-rules',
        area: 'Storage & CPCB/KSPCB Rules',
        severity: 'critical',
        gapTitle: 'Storage bay capacity or 90-day statutory retention limit at risk',
        observedEvidence: `${nearCapBays.length} bay(s) ≥${settings?.storageCapacityAlertPct ?? 80}% full (overall ${storageUtilisationPct}%); ${durationWarnBays.length} bay(s) ≥${settings?.storageDurationWarningDays ?? 75} days (max ${maxStorageDays} days vs 90-day rule).`,
        riskImpact: 'Breach of Hazardous Waste Rules Rule 8 (90-day storage cap) and risk of unplanned ETP shutdown.',
        recommendedAction:
          'Trigger priority Form-10 TSDF manifest dispatch for oldest bays and automate 75-day dispatch scheduling.',
      });
    }

    if (pendingCompliance.length > 0 || expiringCompliance.length > 0 || pendingDisposal.length > 0) {
      gaps.push({
        id: 'gap-compliance-docs',
        area: 'Regulatory Documentation',
        severity: expiringCompliance.length > 0 ? 'critical' : 'warning',
        gapTitle: 'Pending compliance checklists, expiring CTO/authorisations, or unverified disposals',
        observedEvidence: `${pendingCompliance.length} unverified compliance record(s), ${expiringCompliance.length} expiring within 30 days, and ${pendingDisposal.length} disposal certificate(s) awaiting verification.`,
        riskImpact: 'Non-compliance penalties during KSPCB/CPCB inspection and gaps in Form-4 / Form-10 audit trail.',
        recommendedAction:
          'Enforce pre-dispatch Form-10 manifest verification and upload signed TSDF disposal certificates within 7 days.',
      });
    }

    if (gaps.length === 0) {
      gaps.push({
        id: 'gap-baseline-opt',
        area: 'Continuous Optimisation',
        severity: 'info',
        gapTitle: 'No critical compliance breaches; opportunity to reduce cake moisture further',
        observedEvidence: `Current dewatering achieves ${overallMassReductionPct}% mass reduction with ${avgFinalCakeMoisturePct}% cake moisture.`,
        riskImpact: 'Transporting residual moisture still adds avoidable TSDF disposal fees.',
        recommendedAction:
          'Evaluate membrane squeeze filter plates or waste-heat sludge drying to qualify cake for cement kiln co-processing.',
      });
    }

    // 7. System Selection Comparison Matrix (Technical Feasibility, Cost, Environmental Compliance)
    const highOilLoad = ogStats.avg > 2500;
    const highFlow = totalWastewaterM3 / Math.max(1, industries.length) > 300;

    const systemComparison = [
      {
        id: 'sys-filter-press',
        name: 'Gravity Thickener + Recessed-Plate Membrane Filter Press',
        category: 'Batch Mechanical Dewatering',
        achievableCakeMoisturePct: '60 – 66%',
        achievableMassReductionPct: '85 – 90%',
        technicalFeasibility: {
          score: highOilLoad ? 82 : 90,
          summary: 'High cake dryness with membrane squeeze; tolerates chemical & metal hydroxide sludges well.',
          pros: 'Lowest cake moisture among mechanical units; clear filtrate return to ETP.',
          cons: 'Batch cycle requires operator attendance & periodic cloth washing if oil & grease >3,000 mg/kg.',
        },
        costProfile: {
          score: 84,
          capexTier: 'Moderate (₹18–32 Lakhs)',
          opexInrPerTonWet: '₹850 – ₹1,250 / ton',
          summary: 'Moderate capital cost, low power draw, strong TSDF weight savings.',
        },
        environmentalCompliance: {
          score: 86,
          odourControl: 'Semi-enclosed hood option',
          leachateControl: 'Drip tray + filtrate sump return',
          regulatoryFit: 'Meets CPCB TSDF landfill criteria (<70% moisture); drip-free transport.',
        },
        plantFitNote: highOilLoad
          ? `Recommended with upstream DAF/oil removal given avg Oil & Grease of ${ogStats.avg} mg/kg.`
          : `Strong baseline fit for current ${overallRateKgPerM3} kg/m³ sludge rate and ${avgSlurryMoisturePct}% moisture.`,
      },
      {
        id: 'sys-centrifuge',
        name: 'Rotary Drum Thickener + High-G Decanter Centrifuge',
        category: 'Continuous Enclosed Mechanical',
        achievableCakeMoisturePct: '70 – 76%',
        achievableMassReductionPct: '78 – 84%',
        technicalFeasibility: {
          score: highFlow ? 88 : 80,
          summary: 'Continuous automated operation with small footprint; handles high oil/grease without cloth blinding.',
          pros: 'Fully enclosed, continuous 24/7 throughput, minimal cloth fouling on oily sludge.',
          cons: 'Slightly wetter cake than membrane filter press; higher polymer dosing & bearing wear on grit.',
        },
        costProfile: {
          score: 70,
          capexTier: 'High (₹35–55 Lakhs)',
          opexInrPerTonWet: '₹1,350 – ₹1,850 / ton',
          summary: 'Higher capital, power, and polymer cost; offset by lower labour requirements.',
        },
        environmentalCompliance: {
          score: 91,
          odourControl: 'Sealed rotating bowl + vent ducting',
          leachateControl: 'Zero-spill centrate pipe return',
          regulatoryFit: 'Superior odour & H₂S containment for sulphide/phenol-rich industrial sludges.',
        },
        plantFitNote:
          sulphideStats.max > 80 || highOilLoad
            ? `Strong fit to contain sulphide (${sulphideStats.max} mg/kg peak) and oily sludge without cloth blinding.`
            : 'Best suited when continuous 24/7 operation and minimal footprint outweigh higher CAPEX.',
      },
      {
        id: 'sys-belt-solar',
        name: 'Belt Filter Press + Covered Solar Sludge Drying Bed',
        category: 'Low-Energy Hybrid Dewatering & Drying',
        achievableCakeMoisturePct: '35 – 50% (post-solar)',
        achievableMassReductionPct: '90 – 94%',
        technicalFeasibility: {
          score: 72,
          summary: 'Simple mechanical press followed by greenhouse solar evaporation; weather & land dependent.',
          pros: 'Very low thermal energy cost; reaches <45% moisture in dry seasons.',
          cons: 'Requires large covered shed footprint; drying rate drops sharply during monsoon.',
        },
        costProfile: {
          score: 88,
          capexTier: 'Low–Moderate (₹14–26 Lakhs)',
          opexInrPerTonWet: '₹650 – ₹950 / ton',
          summary: 'Lowest operating energy cost if plant has spare industrial shed/roof area.',
        },
        environmentalCompliance: {
          score: 74,
          odourControl: 'Requires forced air + bio-filter on greenhouse',
          leachateControl: 'HDPE liner + underdrain sump required',
          regulatoryFit: 'Must maintain enclosed impermeable cover under KSPCB rules to prevent rainwater leachate.',
        },
        plantFitNote:
          storageUtilisationPct >= 75
            ? `Caution: current storage bays are ${storageUtilisationPct}% full — multi-day solar retention may strain space.`
            : 'Viable only if covered, leachate-lined greenhouse area is available on site.',
      },
      {
        id: 'sys-press-thermal',
        name: 'Membrane Filter Press + Indirect Thermal Paddle Dryer',
        category: 'Two-Stage High-Dryness & Co-Processing',
        achievableCakeMoisturePct: '20 – 30%',
        achievableMassReductionPct: '93 – 96%',
        technicalFeasibility: {
          score: 91,
          summary: 'Maximum mass/volume reduction; produces stable, friable granules suitable for cement kiln co-processing.',
          pros: 'Cuts final disposal tonnage by >93%; converts wet hazardous cake into co-processable fuel/raw material.',
          cons: 'Requires steam/thermic-fluid heat source (or boiler waste heat) and vapour condenser.',
        },
        costProfile: {
          score: 76,
          capexTier: 'High (₹48–75 Lakhs)',
          opexInrPerTonWet: '₹1,450 – ₹2,100 / ton (less with waste heat)',
          summary: `High upfront CAPEX, but avoids ~₹${disposalRate}/kg TSDF fees for maximum net savings on high-tonnage plants.`,
        },
        environmentalCompliance: {
          score: 95,
          odourControl: 'Closed-loop vapour condenser + scrubber',
          leachateControl: 'Eliminates free moisture & storage leachate',
          regulatoryFit: 'Highest CPCB alignment — promotes circular cement-kiln co-processing over landfilling.',
        },
        plantFitNote: `Can reduce your ${totalProcInputKg.toLocaleString()} kg wet feed down to ~${round2(totalProcInputKg * 0.06).toLocaleString()} kg dried solids for co-processing.`,
      },
    ];

    res.json({
      success: true,
      data: {
        scopeName:
          industries.length === 1 ? industries[0].name : `All Registered Industries (${industries.length})`,
        generationAnalysis: {
          totalWastewaterM3,
          totalSludgeKg,
          overallRateKgPerM3,
          avgSlurryMoisturePct,
          drySolidsEstimatedKg,
          recordCount: sludge.length,
          unitBreakdown,
        },
        characterisationAnalysis: {
          sampleCount: chars.length,
          flaggedCount: flaggedLabCount,
          avgMoisturePct: avgLabMoisturePct,
          avgTotalSolidsPct,
          avgDensityKgM3,
          observedColours: Array.from(new Set(chars.map((c) => c.colour))).filter(Boolean),
          observedTextures: Array.from(new Set(chars.map((c) => c.texture))).filter(Boolean),
          observedOdours: Array.from(new Set(chars.map((c) => c.odour))).filter(Boolean),
          chemicalParameters,
        },
        handlingDifficulties: {
          avgRawMoisturePct: avgSlurryMoisturePct,
          avgFinalCakeMoisturePct,
          totalChemicalKg,
          totalProcCostInr,
          avgProcCostPerKg,
          estDisposalSpendInr,
          disposalRatePerKgInr: disposalRate,
          waterHaulingCostInr,
          storageUtilisationPct,
          totalStoredKg,
          totalCapacityKg,
          nearCapacityBaysCount: nearCapBays.length,
          durationWarningBaysCount: durationWarnBays.length,
          maxStorageDays,
          leachateEvents,
          odourEvents,
          dryingBatchesCount: dryingBatches.length,
        },
        complianceAnalysis: {
          totalRecords: comp.length,
          verifiedCount: comp.filter((c) => c.status === 'Verified').length,
          pendingCount: pendingCompliance.length,
          expiringSoonCount: expiringCompliance.length,
          inTransitShipmentsCount: inTransitShipments.length,
          pendingDisposalCount: pendingDisposal.length,
          durationBreachCount: durationWarnBays.length,
          avgPpePct,
          safetyIssuesCount,
        },
        volumeReductionAnalysis: {
          totalProcInputKg,
          totalProcOutputKg,
          massReducedKg,
          overallMassReductionPct,
          avgMoistureDropPts,
          avgVolumeReductionPct,
          netSavingsEstimateInr,
        },
        expectedOutcome: {
          gapsInCurrentPractice: gaps,
          systemComparison,
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

export default router;
