import { Router } from 'express';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { db } from '../db/repository.ts';
import { authenticateToken, writeAuditLog, type AuthenticatedRequest } from '../middleware/auth.ts';
import { round2 } from '../utils/calculations.ts';

const router = Router();
router.use(authenticateToken);

export type ReportType =
  | 'daily-sludge-generation'
  | 'monthly-sludge-generation'
  | 'sludge-characterisation'
  | 'moisture-content-analysis'
  | 'processing-efficiency'
  | 'volume-reduction'
  | 'storage'
  | 'transportation'
  | 'disposal'
  | 'compliance'
  | 'cost-analysis';

function inDateRange(dateStr: string, from?: string, to?: string): boolean {
  const ts = new Date(dateStr).getTime();
  if (Number.isNaN(ts)) return true;
  if (from && ts < new Date(from).getTime()) return false;
  if (to) {
    const end = new Date(to);
    end.setHours(23, 59, 59, 999);
    if (ts > end.getTime()) return false;
  }
  return true;
}

async function buildReportDataset(reportType: ReportType, from?: string, to?: string, industryId?: string) {
  const filter = industryId && industryId !== 'all' ? { industryId } : {};

  switch (reportType) {
    case 'daily-sludge-generation':
    case 'moisture-content-analysis': {
      const rows = (await db.sludgeRecords.find(filter)).filter((r) => inDateRange(r.recordedAt, from, to));
      return {
        title:
          reportType === 'daily-sludge-generation'
            ? 'Daily Sludge Generation Report'
            : 'Moisture Content Analysis Report',
        columns: ['Date', 'Industry', 'ETP Unit', 'Wastewater (m3)', 'Sludge (kg)', 'Rate (kg/m3)', 'Moisture (%)'],
        rows: rows.map((r) => [
          r.recordedAt.slice(0, 10),
          r.industryName,
          r.etpUnitCode,
          r.wastewaterTreatedM3,
          r.sludgeGeneratedKg,
          r.generationRateKgPerM3 ?? 'N/A',
          r.moistureContentPct,
        ]),
      };
    }
    case 'monthly-sludge-generation': {
      const rows = (await db.sludgeRecords.find(filter)).filter((r) => inDateRange(r.recordedAt, from, to));
      const map = new Map<string, { month: string; ww: number; sludge: number; mcSum: number; count: number }>();
      for (const r of rows) {
        const m = r.recordedAt.slice(0, 7);
        const cur = map.get(m) || { month: m, ww: 0, sludge: 0, mcSum: 0, count: 0 };
        cur.ww = round2(cur.ww + r.wastewaterTreatedM3);
        cur.sludge = round2(cur.sludge + r.sludgeGeneratedKg);
        cur.mcSum += r.moistureContentPct;
        cur.count += 1;
        map.set(m, cur);
      }
      return {
        title: 'Monthly Sludge Generation Report',
        columns: ['Month', 'Total Wastewater (m3)', 'Total Sludge (kg)', 'Avg Rate (kg/m3)', 'Avg Moisture (%)'],
        rows: Array.from(map.values()).map((m) => [
          m.month,
          m.ww,
          m.sludge,
          m.ww > 0 ? round2(m.sludge / m.ww) : 'N/A',
          round2(m.mcSum / m.count),
        ]),
      };
    }
    case 'sludge-characterisation': {
      const rows = (await db.characterisationRecords.find(filter)).filter((r) => inDateRange(r.sampleDate, from, to));
      return {
        title: 'Sludge Characterisation Laboratory Report',
        columns: ['Sample ID', 'Date', 'Industry', 'TS (%)', 'Moisture (%)', 'pH', 'COD (mg/L)', 'Status'],
        rows: rows.map((r) => [
          r.sampleId,
          r.sampleDate,
          r.industryName,
          r.totalSolidsPct,
          r.moistureContentPct,
          r.pH,
          r.codMgL,
          r.attentionRequired ? 'Attention Required' : 'Within Limits',
        ]),
      };
    }
    case 'processing-efficiency':
    case 'volume-reduction': {
      const rows = (await db.processingRecords.find(filter)).filter((r) => inDateRange(r.processedAt, from, to));
      return {
        title:
          reportType === 'processing-efficiency'
            ? 'Sludge Processing Efficiency Report'
            : 'Sludge Volume & Mass Reduction Report',
        columns: [
          'Batch ID',
          'Stage',
          'Input (kg)',
          'Output (kg)',
          'Mass Red (%)',
          'Moisture Red (%)',
          'Est Vol Red (%)',
          'Cost/kg (INR)',
        ],
        rows: rows.map((r) => [
          r.batchId,
          r.processStage,
          r.inputSludgeKg,
          r.outputSludgeKg,
          r.massReductionPct ?? 'N/A',
          r.moistureReductionPct ?? 'N/A',
          r.estimatedVolumeReductionPct ?? 'N/A',
          r.processingCostPerKg ?? 'N/A',
        ]),
      };
    }
    case 'storage': {
      const rows = await db.storageRecords.find(filter);
      return {
        title: 'Sludge Storage & Containment Report',
        columns: ['Bay Code', 'Industry', 'Location', 'Stored (kg)', 'Capacity (kg)', 'Utilisation (%)', 'Status'],
        rows: rows.map((r) => [
          r.bayCode,
          r.industryName,
          r.storageLocation,
          r.currentQuantityKg,
          r.capacityKg,
          r.utilisationPct,
          r.status,
        ]),
      };
    }
    case 'transportation': {
      const rows = (await db.transportationRecords.find(filter)).filter((r) => inDateRange(r.dispatchDateTime, from, to));
      return {
        title: 'Hazardous Sludge Transportation Manifest Report',
        columns: ['Manifest #', 'Dispatch Date', 'Industry', 'Vehicle', 'Quantity (kg)', 'Destination', 'Status'],
        rows: rows.map((r) => [
          r.manifestNumber,
          r.dispatchDateTime.slice(0, 10),
          r.industryName,
          r.vehicleRegistration,
          r.sludgeQuantityKg,
          r.destinationFacility,
          r.shipmentStatus,
        ]),
      };
    }
    case 'disposal': {
      const rows = (await db.disposalRecords.find(filter)).filter((r) => inDateRange(r.disposalDate, from, to));
      return {
        title: 'Final Sludge Disposal & Verification Report',
        columns: ['Disposal Ref', 'Date', 'Manifest #', 'Facility', 'Method', 'Quantity (kg)', 'Status'],
        rows: rows.map((r) => [
          r.disposalRefNo,
          r.disposalDate,
          r.manifestNumber,
          r.disposalFacilityName,
          r.disposalMethod,
          r.quantityDisposedKg,
          r.verificationStatus,
        ]),
      };
    }
    case 'compliance': {
      const rows = await db.complianceRecords.find(filter);
      return {
        title: 'CPCB / KSPCB Environmental Compliance Report',
        columns: ['Code', 'Authority', 'Industry', 'Title', 'Reference #', 'Expiry Date', 'Status'],
        rows: rows.map((r) => [
          r.recordCode,
          r.authority,
          r.industryName,
          r.title,
          r.referenceNumber,
          r.expiryDate,
          r.status,
        ]),
      };
    }
    case 'cost-analysis': {
      const [proc, disp, settings] = await Promise.all([
        db.processingRecords.find(filter),
        db.disposalRecords.find(filter),
        db.systemSettings.findOne({ key: 'default' }),
      ]);
      const rate = settings?.baselineDisposalCostPerKgInr ?? 14.5;
      const rows = proc.map((p) => {
        const massSaved = Math.max(0, p.inputSludgeKg - p.outputSludgeKg);
        const grossSaved = round2(massSaved * rate);
        const net = round2(grossSaved - p.operationalCostInr);
        return [
          p.batchId,
          p.processStage,
          p.inputSludgeKg,
          p.operationalCostInr,
          p.processingCostPerKg ?? 0,
          grossSaved,
          net,
        ];
      });
      const dispTotal = round2(disp.reduce((a, d) => a + d.quantityDisposedKg * rate, 0));
      rows.push(['DISPOSAL-EST', 'Final TSDF/Kiln Disposal', disp.reduce((a, d) => a + d.quantityDisposedKg, 0), dispTotal, rate, 0, -dispTotal]);
      return {
        title: 'Sludge Processing & Disposal Cost Analysis Report',
        columns: ['Batch/Ref', 'Stage', 'Quantity (kg)', 'Cost (INR)', 'Cost/kg (INR)', 'Avoided Disposal (INR)', 'Net Impact (INR)'],
        rows,
      };
    }
  }
}

router.get('/analytics', async (req, res) => {
  try {
    const from = req.query.from ? String(req.query.from) : undefined;
    const to = req.query.to ? String(req.query.to) : undefined;
    const industryId = req.query.industryId ? String(req.query.industryId) : undefined;
    const filter = industryId && industryId !== 'all' ? { industryId } : {};

    const [sludge, proc, disp, stor, comp, chars] = await Promise.all([
      db.sludgeRecords.find(filter),
      db.processingRecords.find(filter),
      db.disposalRecords.find(filter),
      db.storageRecords.find(filter),
      db.complianceRecords.find(filter),
      db.characterisationRecords.find(filter),
    ]);

    const filteredSludge = sludge
      .filter((r) => inDateRange(r.recordedAt, from, to))
      .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime());
    const filteredProc = proc.filter((r) => inDateRange(r.processedAt, from, to));
    const filteredDisp = disp.filter((r) => inDateRange(r.disposalDate, from, to));

    res.json({
      success: true,
      data: {
        totals: {
          sludgeGeneratedKg: round2(filteredSludge.reduce((a, r) => a + r.sludgeGeneratedKg, 0)),
          wastewaterTreatedM3: round2(filteredSludge.reduce((a, r) => a + r.wastewaterTreatedM3, 0)),
          processedInputKg: round2(filteredProc.reduce((a, r) => a + r.inputSludgeKg, 0)),
          processedOutputKg: round2(filteredProc.reduce((a, r) => a + r.outputSludgeKg, 0)),
          processingCostInr: round2(filteredProc.reduce((a, r) => a + r.operationalCostInr, 0)),
          disposedKg: round2(filteredDisp.reduce((a, r) => a + r.quantityDisposedKg, 0)),
          storedKg: round2(stor.reduce((a, r) => a + r.currentQuantityKg, 0)),
          verifiedComplianceCount: comp.filter((c) => c.status === 'Verified').length,
          totalComplianceCount: comp.length,
          flaggedLabSamples: chars.filter((c) => c.attentionRequired).length,
        },
        generationSeries: filteredSludge.map((r) => ({
          date: r.recordedAt.slice(0, 10),
          sludgeKg: r.sludgeGeneratedKg,
          moisturePct: r.moistureContentPct,
          rateKgM3: r.generationRateKgPerM3 ?? 0,
        })),
        processingSeries: filteredProc.map((p) => ({
          batchId: p.batchId,
          stage: p.processStage,
          massReductionPct: p.massReductionPct ?? 0,
          moistureReductionPct: p.moistureReductionPct ?? 0,
          costInr: p.operationalCostInr,
        })),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

router.get('/reports/export', async (req: AuthenticatedRequest, res) => {
  try {
    const reportType = (req.query.reportType as ReportType) || 'daily-sludge-generation';
    const format = String(req.query.format || 'pdf').toLowerCase();
    const from = req.query.from ? String(req.query.from) : undefined;
    const to = req.query.to ? String(req.query.to) : undefined;
    const industryId = req.query.industryId ? String(req.query.industryId) : undefined;

    const dataset = await buildReportDataset(reportType, from, to, industryId);

    await writeAuditLog(
      req.user,
      'EXPORT_REPORT',
      'Analytics & Reports',
      `Exported ${dataset.title} (${format.toUpperCase()})`
    );

    if (format === 'excel' || format === 'xlsx') {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'SludgeWise';
      workbook.created = new Date();
      const sheet = workbook.addWorksheet('Report');

      sheet.addRow([dataset.title]);
      sheet.addRow([`Generated: ${new Date().toISOString()} | Generated by: ${req.user?.name || 'SludgeWise'}`]);
      sheet.addRow([]);
      const headerRow = sheet.addRow(dataset.columns);
      headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF087F78' } };

      for (const row of dataset.rows) {
        sheet.addRow(row);
      }

      sheet.columns.forEach((col) => {
        col.width = 20;
      });

      const buffer = await workbook.xlsx.writeBuffer();
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="sludgewise_${reportType}.xlsx"`);
      res.send(Buffer.from(buffer));
      return;
    }

    // PDF export via PDFKit
    const doc = new PDFDocument({ margin: 36, size: 'A4', layout: 'landscape' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="sludgewise_${reportType}.pdf"`);
    doc.pipe(res);

    doc.fontSize(16).fillColor('#087F78').text('SludgeWise — Industrial ETP Sludge Report');
    doc.moveDown(0.3);
    doc.fontSize(13).fillColor('#202B32').text(dataset.title);
    doc
      .fontSize(9)
      .fillColor('#55656E')
      .text(
        `Generated: ${new Date().toLocaleString()} | User: ${req.user?.name} (${req.user?.role})${
          from || to ? ` | Period: ${from || 'Start'} to ${to || 'Present'}` : ''
        }`
      );
    doc.moveDown(1);

    const colCount = dataset.columns.length;
    const pageWidth = doc.page.width - 72;
    const colWidth = pageWidth / colCount;

    // Table header
    let y = doc.y;
    doc.rect(36, y, pageWidth, 22).fill('#087F78');
    doc.fillColor('#FFFFFF').fontSize(8.5);
    dataset.columns.forEach((col, i) => {
      doc.text(String(col), 40 + i * colWidth, y + 6, { width: colWidth - 8, ellipsis: true });
    });
    y += 24;

    doc.fillColor('#202B32').fontSize(8.5);
    if (dataset.rows.length === 0) {
      doc.text('No records matched the selected filter range.', 40, y + 6);
    } else {
      dataset.rows.forEach((row, idx) => {
        if (y > doc.page.height - 50) {
          doc.addPage();
          y = 36;
        }
        if (idx % 2 === 1) {
          doc.rect(36, y, pageWidth, 20).fill('#F3F8F7');
        }
        doc.fillColor('#202B32');
        row.forEach((cell, i) => {
          doc.text(String(cell), 40 + i * colWidth, y + 5, { width: colWidth - 8, ellipsis: true });
        });
        y += 20;
      });
    }

    doc.end();
  } catch (err) {
    res.status(500).json({ success: false, message: (err as Error).message });
  }
});

export default router;
