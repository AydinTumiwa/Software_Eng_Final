// Builds the monthly report as an A4 PDF file and downloads it, so it can be
// saved, shared or printed. It is drawn from the report's numbers (not a
// screenshot), so the text stays sharp and selectable and the layout is the
// same on any screen. jsPDF is loaded only when someone exports.

import { APP_NAME, BOOKING_TYPE_LABELS, ORGANIZATION, VM_CATEGORY_LABELS } from '@shared/config';
import { formatDate, todayISO } from '@shared/dates';
import type { MonthlyReport } from '@shared/types';

type RGB = [number, number, number];
// DESIGN: colours used in the exported PDF, written as red, green, blue
// amounts from 0 to 255. The PDF can't read src/styles/theme.css, so if the
// website's blue changes, change `primary` here too: 37, 99, 235 is the same
// blue as #2563EB. primaryLight is the paler blue for earlier months in the
// 6-month trend; the current month is in `primary`.
const COLORS = {
  text: [15, 23, 42] as RGB,
  muted: [100, 116, 139] as RGB,
  border: [226, 232, 240] as RGB,
  track: [241, 245, 249] as RGB,
  primary: [37, 99, 235] as RGB,
  primaryLight: [147, 180, 245] as RGB,
  violet: [139, 92, 246] as RGB,
  emerald: [16, 185, 129] as RGB,
  amber: [217, 119, 6] as RGB,
};

// A4 portrait, in millimetres.
const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 14;
const WIDTH = PAGE_W - 2 * MARGIN;
const FOOTER = 10;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

// The PDF's built-in font only has Western European letters and common
// punctuation. Other letters lose their accents (ễ → e) or become "?", so a
// name never turns into unreadable symbols.
const WIN_ANSI_EXTRAS = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const pdfSafe = (text: string) =>
  [...text]
    .map((ch) => {
      if (ch.charCodeAt(0) <= 0xff || WIN_ANSI_EXTRAS.includes(ch)) return ch;
      const base = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
      return base.length === 1 && base.charCodeAt(0) <= 0xff ? base : '?';
    })
    .join('');

export async function downloadReportPdf(r: MonthlyReport, exportedBy: string) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setProperties({ title: `${APP_NAME} monthly report - ${r.label}`, creator: APP_NAME });
  let y = MARGIN;

  // --- Drawing helpers -----------------------------------------------------

  const font = (size: number, style: 'normal' | 'bold' = 'normal', color: RGB = COLORS.text) => {
    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };
  const write = (text: string, x: number, top: number, align: 'left' | 'right' = 'left') =>
    doc.text(pdfSafe(text), x, top, { baseline: 'top', align });
  // Shortens text that would not fit in `width`.
  const fit = (text: string, width: number) => {
    let t = pdfSafe(text);
    if (doc.getTextWidth(t) <= width) return t;
    while (t.length > 1 && doc.getTextWidth(`${t}...`) > width) t = t.slice(0, -1);
    return `${t}...`;
  };
  // Starts a new page when `height` more millimetres would not fit.
  const ensure = (height: number) => {
    if (y + height > PAGE_H - MARGIN - FOOTER) {
      doc.addPage();
      y = MARGIN;
    }
  };
  const box = (x: number, top: number, w: number, h: number) => {
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, top, w, h, 2, 2, 'S');
  };
  // Same rule as the bars on the Reports page: at least 2% when above zero.
  const bar = (x: number, top: number, w: number, value: number, max: number, color: RGB) => {
    const h = 2.4;
    doc.setFillColor(...COLORS.track);
    doc.roundedRect(x, top, w, h, h / 2, h / 2, 'F');
    if (value <= 0 || max <= 0) return;
    const filled = Math.max(h, (w * Math.max(2, Math.round((value / max) * 100))) / 100);
    doc.setFillColor(...color);
    doc.roundedRect(x, top, filled, h, h / 2, h / 2, 'F');
  };
  const sectionTitle = (title: string, description: string, x = MARGIN, top = y) => {
    font(12, 'bold');
    write(title, x, top);
    font(8.5, 'normal', COLORS.muted);
    write(description, x, top + 5.5);
    return 12;
  };

  // --- Title -----------------------------------------------------------------

  font(9, 'normal', COLORS.muted);
  write(`${APP_NAME} · ${ORGANIZATION}`, MARGIN, y);
  font(18, 'bold');
  write(`Monthly report – ${r.label}`, MARGIN, y + 5);
  font(9, 'normal', COLORS.muted);
  write(
    `${formatDate(r.startDate)} – ${formatDate(r.endDate)} · Exported ${formatDate(todayISO())} by ${exportedBy}`,
    MARGIN,
    y + 13,
  );
  y += 19;
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.4);
  doc.line(MARGIN, y, PAGE_W - MARGIN, y);
  y += 6;

  // --- Summary numbers -------------------------------------------------------

  const kpis: { label: string; value: string; hint?: string }[] = [
    { label: 'Booking requests', value: String(r.totals.requests), hint: 'made this month' },
    { label: 'VM-days booked', value: String(r.totals.bookedDays), hint: `across ${r.totals.vmsCounted} VMs` },
    { label: 'Utilisation', value: `${r.totals.utilisation}%`, hint: 'of all VM-days' },
    { label: 'Bookings using a VM', value: String(r.totals.bookingsInUse) },
    { label: 'Joined backup queue', value: String(r.totals.queueJoins) },
    {
      label: 'Ended early / cancelled / rejected',
      value: `${r.totals.endedEarly} / ${r.totals.cancelled} / ${r.totals.rejected}`,
    },
  ];
  const kpiW = (WIDTH - 8) / 3;
  const kpiH = 20;
  kpis.forEach((k, i) => {
    const x = MARGIN + (i % 3) * (kpiW + 4);
    const top = y + Math.floor(i / 3) * (kpiH + 4);
    box(x, top, kpiW, kpiH);
    font(8, 'normal', COLORS.muted);
    write(fit(k.label, kpiW - 8), x + 4, top + 3.5);
    font(15, 'bold');
    write(k.value, x + 4, top + 8);
    if (k.hint) {
      font(7.5, 'normal', COLORS.muted);
      write(k.hint, x + 4, top + 15);
    }
  });
  y += 2 * kpiH + 4 + 6;

  // --- Highlights ------------------------------------------------------------

  const typeSummary = r.byType
    .map((t) => `${t.requests} ${BOOKING_TYPE_LABELS[t.type].split(' ')[0].toLowerCase()}`)
    .join(' and ');
  const highlights = [
    {
      color: COLORS.amber,
      label: 'Most booked VM',
      value: r.mostBookedVm ? r.mostBookedVm.name : 'No bookings',
      detail: r.mostBookedVm ? `${r.mostBookedVm.bookedDays} of ${r.daysInMonth} days booked` : '',
    },
    {
      color: COLORS.primary,
      label: 'Most requested category',
      value: r.mostRequestedCategory ? VM_CATEGORY_LABELS[r.mostRequestedCategory.category] : 'No requests',
      detail: r.mostRequestedCategory
        ? `${plural(r.mostRequestedCategory.requests, 'request')} · ${typeSummary} requests this month`
        : '',
    },
  ];
  const hiW = (WIDTH - 4) / 2;
  const hiH = 24;
  highlights.forEach((h, i) => {
    const x = MARGIN + i * (hiW + 4);
    box(x, y, hiW, hiH);
    doc.setFillColor(...h.color);
    doc.circle(x + 8, y + hiH / 2, 3, 'F');
    const textX = x + 15;
    const textW = hiW - 19;
    font(8, 'normal', COLORS.muted);
    write(h.label, textX, y + 3.5);
    font(12, 'bold');
    write(fit(h.value, textW), textX, y + 8);
    if (h.detail) {
      // Up to two lines, so the sentence is not cut short.
      font(7.5, 'normal', COLORS.muted);
      const lines = doc.splitTextToSize(pdfSafe(h.detail), textW).slice(0, 2);
      doc.text(lines, textX, y + 14.5, { baseline: 'top', lineHeightFactor: 1.25 });
    }
  });
  y += hiH + 9;

  // --- Usage by virtual machine ----------------------------------------------

  const cols = { vm: MARGIN, category: MARGIN + 42, bookings: MARGIN + 110, days: MARGIN + 126, bar: MARGIN + 132 };
  const barW = PAGE_W - MARGIN - 14 - cols.bar;
  const rowH = 7;
  const maxVmDays = Math.max(0, ...r.byVm.map((v) => v.bookedDays));
  const tableHeader = () => {
    font(8.5, 'bold', COLORS.muted);
    write('VM', cols.vm, y);
    write('Category', cols.category, y);
    write('Bookings', cols.bookings, y, 'right');
    write('Days', cols.days, y, 'right');
    write('Utilisation', cols.bar, y);
    y += 5;
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.3);
    doc.line(MARGIN, y, PAGE_W - MARGIN, y);
    y += 1.5;
  };

  ensure(12 + 7 + rowH * Math.min(3, r.byVm.length));
  y += sectionTitle('Usage by virtual machine', `Days each VM was booked in ${r.label}, most booked first.`);
  tableHeader();
  for (const v of r.byVm) {
    if (y + rowH > PAGE_H - MARGIN - FOOTER) {
      doc.addPage();
      y = MARGIN;
      tableHeader();
    }
    font(9, 'bold');
    write(fit(v.name, 40), cols.vm, y + 1.5);
    font(9);
    write(fit(VM_CATEGORY_LABELS[v.category], 44), cols.category, y + 1.5);
    write(String(v.bookings), cols.bookings, y + 1.5, 'right');
    write(String(v.bookedDays), cols.days, y + 1.5, 'right');
    bar(cols.bar, y + 2.2, barW, v.bookedDays, maxVmDays, COLORS.primary);
    font(8.5, 'normal', COLORS.muted);
    write(`${v.utilisation}%`, PAGE_W - MARGIN, y + 1.5, 'right');
    y += rowH;
  }
  if (!r.byVm.length) {
    font(9, 'normal', COLORS.muted);
    write('No virtual machines to show.', MARGIN, y + 1.5);
    y += rowH;
  }
  y += 8;

  // --- Demand by category and the last 6 months, side by side ---------------

  const colW = (WIDTH - 8) / 2;
  const listRowH = 10;
  const listHeight = 12 + Math.max(r.byCategory.length, r.trend.length) * listRowH;
  ensure(listHeight);
  const listTop = y;
  const barList = (
    x: number,
    rows: { label: string; detail: string; value: number; color: RGB; bold?: boolean }[],
  ) => {
    const max = Math.max(0, ...rows.map((row) => row.value));
    rows.forEach((row, i) => {
      const top = listTop + 12 + i * listRowH;
      font(9, row.bold ? 'bold' : 'normal');
      write(row.label, x, top);
      font(8.5, 'normal', COLORS.muted);
      write(row.detail, x + colW, top, 'right');
      bar(x, top + 5, colW, row.value, max, row.color);
    });
  };

  sectionTitle('Demand by category', `Requests made and days booked in ${r.label}.`, MARGIN, listTop);
  barList(
    MARGIN,
    r.byCategory.map((c) => ({
      label: VM_CATEGORY_LABELS[c.category],
      detail: `${plural(c.requests, 'request')} · ${plural(c.bookedDays, 'day')}`,
      value: c.requests,
      color: COLORS.violet,
    })),
  );
  const rightX = MARGIN + colW + 8;
  sectionTitle('Last 6 months', 'VM-days booked per month.', rightX, listTop);
  barList(
    rightX,
    r.trend.map((t) => ({
      label: t.label,
      detail: `${plural(t.bookedDays, 'day')} · ${plural(t.requests, 'request')}`,
      value: t.bookedDays,
      color: t.month === r.month ? COLORS.primary : COLORS.primaryLight,
      bold: t.month === r.month,
    })),
  );
  y = listTop + listHeight + 8;

  // --- VMs in use each day ---------------------------------------------------

  const chartH = 35;
  ensure(12 + chartH + 12);
  y += sectionTitle('VMs in use each day', `Out of ${r.totals.vmsCounted} VMs. The busiest days show the peak demand.`);
  const maxDaily = Math.max(1, r.totals.vmsCounted);
  const gap = 0.6;
  const dayW = (WIDTH - gap * (r.dailyInUse.length - 1)) / Math.max(1, r.dailyInUse.length);
  // Guide line at the top of the scale: every VM in use.
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.2);
  doc.line(MARGIN, y, PAGE_W - MARGIN, y);
  font(7, 'normal', COLORS.muted);
  write(`All ${maxDaily} VMs`, PAGE_W - MARGIN, y - 3.2, 'right');
  doc.setFillColor(...COLORS.emerald);
  r.dailyInUse.forEach((d, i) => {
    const h = (chartH * Math.max(2, (d.inUse / maxDaily) * 100)) / 100;
    doc.rect(MARGIN + i * (dayW + gap), y + chartH - h, dayW, h, 'F');
  });
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.3);
  doc.line(MARGIN, y + chartH, PAGE_W - MARGIN, y + chartH);
  y += chartH + 1.5;
  font(7.5, 'normal', COLORS.muted);
  write(formatDate(r.startDate), MARGIN, y);
  write(formatDate(r.endDate), PAGE_W - MARGIN, y, 'right');
  const busiest = r.dailyInUse.reduce<(typeof r.dailyInUse)[number] | null>(
    (best, d) => (d.inUse > (best?.inUse ?? 0) ? d : best),
    null,
  );
  if (busiest) {
    font(8.5, 'normal', COLORS.muted);
    write(`Busiest day: ${formatDate(busiest.date)} (${busiest.inUse} of ${r.totals.vmsCounted} VMs)`, MARGIN, y + 5);
  }

  // --- Footer on every page ----------------------------------------------------

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    font(7.5, 'normal', COLORS.muted);
    write(`${APP_NAME} · Monthly report ${r.label}`, MARGIN, PAGE_H - MARGIN + 2);
    write(`Page ${p} of ${pages}`, PAGE_W - MARGIN, PAGE_H - MARGIN + 2, 'right');
  }

  doc.save(`lab-booking-report-${r.month}.pdf`);
}
