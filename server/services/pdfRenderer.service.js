const PDFDocument = require('pdfkit');
const { AIRLINE_LOGOS_B64 } = require('../utils/airlineLogosBase64');

const COLORS = {
  brand: '#005cab',
  brandBright: '#0075d7',
  brandTint: '#F2F8FF',
  brandBorder: '#d3e1f6',
  skyBg: '#e0f2fe',
  skyBorder: '#bae6fd',
  text: '#1b1c1c',
  muted: '#566476',
  subtle: '#525f71',
  surface: '#fbf9f8',
  border: '#E6E6E6',
  divider: '#cbd5e1',
  success: '#047857',
  successBg: '#ecfdf5',
  successBorder: '#a7f3d0',
  amber: '#b45309',
  white: '#ffffff'
};

const AIRPORT_DIRECTORY = {
  DEL: { city: 'Delhi', name: 'Indira Gandhi International Airport', terminal: 'Terminal 3', shortTerm: 'T3' },
  BLR: { city: 'Bengaluru', name: 'Kempegowda International Airport', terminal: 'Terminal 2', shortTerm: 'T2' },
  BOM: { city: 'Mumbai', name: 'Chhatrapati Shivaji Maharaj Intl Airport', terminal: 'Terminal 2', shortTerm: 'T2' },
  MAA: { city: 'Chennai', name: 'Chennai International Airport', terminal: 'Terminal 1', shortTerm: 'T1' },
  CCU: { city: 'Kolkata', name: 'Netaji Subhash Chandra Bose Intl Airport', terminal: 'Terminal 2', shortTerm: 'T2' },
  HYD: { city: 'Hyderabad', name: 'Rajiv Gandhi International Airport', terminal: 'Terminal 1', shortTerm: 'T1' },
  AMD: { city: 'Ahmedabad', name: 'Sardar Vallabhbhai Patel Intl Airport', terminal: 'Terminal 1', shortTerm: 'T1' },
  GOI: { city: 'Goa (Dabolim)', name: 'Dabolim Airport', terminal: 'Terminal 1', shortTerm: 'T1' },
  GOX: { city: 'Goa (Mopa)', name: 'Manohar International Airport', terminal: 'Terminal 1', shortTerm: 'T1' },
  COK: { city: 'Kochi', name: 'Cochin International Airport', terminal: 'Terminal 3', shortTerm: 'T3' },
  PNQ: { city: 'Pune', name: 'Pune Airport', terminal: 'Terminal 1', shortTerm: 'T1' },
  JAI: { city: 'Jaipur', name: 'Jaipur International Airport', terminal: 'Terminal 2', shortTerm: 'T2' },
  LKO: { city: 'Lucknow', name: 'Chaudhary Charan Singh Intl Airport', terminal: 'Terminal 3', shortTerm: 'T3' },
  GAU: { city: 'Guwahati', name: 'Lokpriya Gopinath Bordoloi Intl Airport', terminal: 'Terminal 1', shortTerm: 'T1' }
};

function getAirlineLogoBuffer(carrierCode, carrierName) {
  const code = String(carrierCode || '').toUpperCase();
  const name = String(carrierName || '').toLowerCase();

  let dataUri = null;
  if (code && AIRLINE_LOGOS_B64[code]) {
    dataUri = AIRLINE_LOGOS_B64[code];
  } else if (name.includes('indiaone') || code === 'I7') {
    dataUri = AIRLINE_LOGOS_B64.I7;
  } else if (name.includes('indigo') || code === '6E') {
    dataUri = AIRLINE_LOGOS_B64['6E'];
  } else if (name.includes('air india express') || code === 'IX') {
    dataUri = AIRLINE_LOGOS_B64.IX;
  } else if (name.includes('air india') || code === 'AI') {
    dataUri = AIRLINE_LOGOS_B64.AI;
  } else if (name.includes('akasa') || code === 'QP') {
    dataUri = AIRLINE_LOGOS_B64.QP;
  } else if (name.includes('spicejet') || name.includes('spice') || code === 'SG') {
    dataUri = AIRLINE_LOGOS_B64.SG;
  } else if (name.includes('star air') || code === 'S5') {
    dataUri = AIRLINE_LOGOS_B64.S5;
  }

  if (!dataUri || typeof dataUri !== 'string') return null;
  // PDFKit natively embeds raster PNG/JPEG buffers; skip SVG data URIs gracefully
  const match = dataUri.match(/^data:image\/(png|jpe?g);base64,(.+)$/i);
  if (!match) return null;
  try {
    return Buffer.from(match[2], 'base64');
  } catch {
    return null;
  }
}

function getSsrMealCode(mealStr) {
  if (!mealStr) return 'AVML';
  const m = String(mealStr).toLowerCase();
  if (m.includes('gluten')) return 'GFML';
  if (m.includes('non-veg')) return 'NVML';
  if (m.includes('asian')) return 'AVML';
  if (m.includes('vegan')) return 'VGML';
  if (m.includes('hindu')) return 'HNML';
  if (m.includes('veg')) return 'VGML';
  return 'AVML';
}

function formatCleanMealName(mealStr) {
  if (!mealStr) return 'Standard Meal';
  const m = String(mealStr).trim();
  const lower = m.toLowerCase();
  if (lower.includes('gluten')) return 'Gluten-Free Meal';
  if (lower.includes('non-veg')) return 'Standard Non-Veg Meal';
  if (lower.includes('asian')) return 'Asian Vegetarian Meal';
  if (lower.includes('vegan')) return 'Vegan Meal';
  if (lower.includes('hindu')) return 'Hindu Meal';
  if (lower.includes('veg')) return 'Standard Vegetarian Meal';
  return m;
}

function cleanTimeDisplay(timeStr) {
  if (!timeStr) return '';
  return String(timeStr).replace(/\s*UTC/gi, '').trim();
}

function cleanIssueDate(dateStr) {
  if (!dateStr) return 'N/A';
  const clean = String(dateStr).replace(/\s*UTC/gi, '').trim();
  if (clean.includes(',')) return clean.split(',')[0].trim();
  const d = new Date(clean);
  if (!isNaN(d.getTime())) {
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  return clean;
}

function calculateFlightTimes(timeStr) {
  let hours = 21;
  let mins = 10;
  if (timeStr) {
    const timeMatch = String(timeStr).match(/(\d{1,2}):(\d{2})/);
    if (timeMatch) {
      hours = parseInt(timeMatch[1], 10);
      mins = parseInt(timeMatch[2], 10);
    }
  }
  const depTotal = hours * 60 + mins;
  const boardTotal = (depTotal - 45 + 1440) % 1440;
  const closeTotal = (depTotal - 20 + 1440) % 1440;
  return {
    departureTime: `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`,
    boardingTime: `${String(Math.floor(boardTotal / 60)).padStart(2, '0')}:${String(boardTotal % 60).padStart(2, '0')}`,
    gateCloseTime: `${String(Math.floor(closeTotal / 60)).padStart(2, '0')}:${String(closeTotal % 60).padStart(2, '0')}`
  };
}

function formatMoney(amount, isUsd) {
  const num = Number(amount || 0);
  const formatted = num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  // Standard Helvetica does not contain U+20B9 (₹); use clear ASCII ISO prefix for INR
  return isUsd ? `$${formatted}` : `INR ${formatted}`;
}

function drawVectorPlaneIcon(doc, x, y, size, color) {
  doc.save();
  doc.translate(x, y);
  const s = size / 24;
  doc.scale(s);
  doc.path('M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z')
    .fill(color);
  doc.restore();
}

function draw1DBarcode(doc, code, x, y, width, height) {
  const str = String(code || 'HX-ETKT');
  const sequence = [2, 1, 1, 2, 1];
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    sequence.push((c % 3) + 1);
    sequence.push(((c >> 1) % 2) + 1);
    sequence.push(((c >> 2) % 3) + 1);
    sequence.push(((c >> 3) % 2) + 1);
  }
  sequence.push(2, 3, 2, 1, 2);

  const totalUnits = sequence.reduce((acc, v) => acc + v, 0);
  const unitW = width / totalUnits;
  let curX = x;
  let isBar = true;

  doc.save();
  for (let i = 0; i < sequence.length; i++) {
    const barW = sequence[i] * unitW;
    if (isBar) {
      doc.rect(curX, y, barW, height).fill('#0f172a');
    }
    curX += barW;
    isBar = !isBar;
  }
  doc.restore();
}

function draw2DMatrixBarcode(doc, dataString, x, y, size) {
  const str = String(dataString || 'M1TRAVELER/NAME');
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }

  const gridSize = 27;
  const pad = 3;
  const inner = size - pad * 2;
  const mod = inner / gridSize;
  const center = Math.floor(gridSize / 2);

  doc.save();
  doc.roundedRect(x, y, size, size, 3).fill(COLORS.white);
  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      const dist = Math.max(Math.abs(r - center), Math.abs(c - center));
      let isDark;
      if (dist === 0 || dist === 2 || dist === 4) {
        isDark = true;
      } else if (dist === 1 || dist === 3) {
        isDark = false;
      } else {
        const pseudoBit = Math.sin(r * 12.9898 + c * 78.233 + (hash % 1000)) * 43758.5453;
        isDark = (pseudoBit - Math.floor(pseudoBit)) > 0.46;
      }
      if (isDark) {
        doc.rect(x + pad + c * mod, y + pad + r * mod, mod + 0.1, mod + 0.1).fill('#0f172a');
      }
    }
  }
  doc.restore();
}

function drawPill(doc, text, x, y, opts = {}) {
  const {
    fontSize = 7.5,
    font = 'Helvetica-Bold',
    textColor = COLORS.brand,
    bgColor = COLORS.brandTint,
    borderColor = null,
    padX = 6,
    padY = 3,
    radius = 3
  } = opts;
  doc.font(font).fontSize(fontSize);
  const tw = doc.widthOfString(text);
  const w = tw + padX * 2;
  const h = fontSize + padY * 2;
  doc.save();
  doc.roundedRect(x, y, w, h, radius);
  if (bgColor && borderColor) {
    doc.fillAndStroke(bgColor, borderColor);
  } else if (bgColor) {
    doc.fill(bgColor);
  } else if (borderColor) {
    doc.stroke(borderColor);
  }
  doc.fillColor(textColor).text(text, x + padX, y + padY, { lineBreak: false });
  doc.restore();
  return { width: w, height: h };
}

function drawDashedLine(doc, x1, y1, x2, y2, color = COLORS.divider, dash = 4) {
  doc.save();
  doc.strokeColor(color).lineWidth(1).dash(dash, { space: 3 }).moveTo(x1, y1).lineTo(x2, y2).stroke();
  doc.undash();
  doc.restore();
}

function collectPdfBuffer(doc) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
}

function safeStr(val, fallback = '') {
  if (val === null || val === undefined) return fallback;
  return String(val);
}

/**
 * Generates a pure-Node vector PDF Buffer for an E-Ticket Receipt (A4 portrait).
 * Zero headless browser / Chromium dependency.
 */
async function generateTicketPdfBuffer(ticket = {}) {
  const pnr = safeStr(ticket.pnr, 'HX0000').toUpperCase();
  const passengers = Array.isArray(ticket.passengers) ? ticket.passengers : [];
  const primaryPax = passengers[0] || {};
  const sectors = Array.isArray(ticket.sectors) && ticket.sectors.length > 0 ? ticket.sectors : [{}];
  const primarySector = sectors[0] || {};

  const sectorCardH = sectors.length >= 3 ? 98 : 114;
  const totalItinH = sectors.length * sectorCardH + Math.max(0, sectors.length - 1) * 10;
  const requiredHeight = Math.max(841.89, 540 + totalItinH);
  const doc = new PDFDocument({
    size: [595.28, requiredHeight],
    margin: 0,
    info: {
      Title: `E-Ticket Receipt - ${safeStr(ticket.pnr, 'HORIZONX')}`,
      Author: 'Horizon-X OTA',
      Subject: 'Electronic Ticket Receipt & Tax Invoice'
    }
  });
  const bufferPromise = collectPdfBuffer(doc);

  const pageW = 595.28;
  const padX = 32;
  const contentW = pageW - padX * 2;
  let y = 24;

  const originCode = safeStr(primarySector.origin || primarySector.originAirportCode, 'DEL').toUpperCase();
  const destCode = safeStr(primarySector.destination || primarySector.destinationAirportCode, 'BLR').toUpperCase();

  const flightNo = safeStr(primarySector.flightNumber, 'HX-101');
  const airline = safeStr(primarySector.airline, 'Horizon-X Partner Carrier');
  const airlineCode = safeStr(primarySector.airlineCode || flightNo.split('-')[0], 'HX').toUpperCase();
  const aircraft = safeStr(primarySector.aircraft, 'Airbus A321neo');
  const cabin = safeStr(ticket.cabinClass, 'ECONOMY').toUpperCase();
  const fareBasis = safeStr(ticket.fareBasis || primarySector.fareBasis, 'YFLX26 / Standard Saver');
  const ticketNo = safeStr(primaryPax.ticketNumber || ticket.eTicketNumber, '000-0000000000-01');
  const agencyBookingId = safeStr(ticket.agencyBookingId, `HX-${pnr}`);
  const issueDateOnly = cleanIssueDate(ticket.issueDate || ticket.bookingDate);

  const paxLegalName = safeStr(
    primaryPax.legalName,
    `${safeStr(primaryPax.lastName, 'PASSENGER').toUpperCase()} / ${safeStr(primaryPax.firstName, 'GUEST').toUpperCase()} ${primaryPax.gender === 'FEMALE' ? 'MS' : 'MR'}`
  );
  const paxType = safeStr(
    primaryPax.passengerType,
    primaryPax.age && primaryPax.age < 12 ? 'CHD (Child)' : 'ADT (Adult / 18+)'
  );
  const contactEmail = safeStr(ticket.contactInfo?.email, 'Not provided');
  const contactPhone = safeStr(ticket.contactInfo?.phone, 'Not provided');
  const seatAssigned = safeStr(primaryPax.seatNumber || primaryPax.seatNo, 'Assigned at Check-in');
  const fullMealName = formatCleanMealName(primaryPax.foodOption || primaryPax.mealPreference || 'Standard Meal');

  const isUsd = String(ticket.currency || '').toUpperCase() === 'USD';
  const currencyCode = isUsd ? 'USD' : 'INR';
  const totalAmountNum = Number(ticket.totalAmount || 0);
  const platformFeeNum = Number(ticket.fareBreakdown?.platformFee || ticket.platformFee || 0);
  const baseFareNum = Number(
    ticket.fareBreakdown?.baseFare !== undefined
      ? ticket.fareBreakdown.baseFare
      : Math.max(0, totalAmountNum - platformFeeNum)
  );

  // ── Header Branding: Horizon-X E-TICKET ────────────────────────────────────
  doc.roundedRect(padX, y, 36, 36, 7).fill(COLORS.brand);
  drawVectorPlaneIcon(doc, padX + 8, y + 8, 20, COLORS.white);

  doc.font('Helvetica-Bold').fontSize(20).fillColor(COLORS.brand)
    .text('Horizon-X', padX + 46, y + 2, { lineBreak: false });
  const hxWidth = doc.widthOfString('Horizon-X');
  drawPill(doc, 'E-TICKET', padX + 46 + hxWidth + 8, y + 5, {
    fontSize: 8,
    textColor: COLORS.brand,
    bgColor: COLORS.brandTint,
    borderColor: COLORS.brandBorder,
    padX: 7,
    padY: 3,
    radius: 4
  });
  doc.font('Helvetica').fontSize(9).fillColor(COLORS.muted)
    .text('Official Electronic Ticket Receipt & Tax Invoice', padX + 46, y + 24, { lineBreak: false });

  // Confirmed badge right
  const statusLabel = 'CONFIRMED (PAID)';
  doc.font('Helvetica-Bold').fontSize(8.5);
  const stW = doc.widthOfString(statusLabel) + 18;
  drawPill(doc, statusLabel, pageW - padX - stW, y + 9, {
    fontSize: 8.5,
    textColor: COLORS.success,
    bgColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
    padX: 9,
    padY: 4,
    radius: 4
  });

  y += 46;
  doc.moveTo(padX, y).lineTo(pageW - padX, y).lineWidth(2).stroke(COLORS.brand);
  y += 12;

  // ── 1. Booking & Identification Grid ───────────────────────────────────────
  const idBoxH = 48;
  doc.roundedRect(padX, y, contentW, idBoxH, 7).fillAndStroke(COLORS.brandTint, COLORS.brandBorder);
  const idCols = [
    { label: 'BOOKING REF (PNR)', val: pnr, size: 14, color: COLORS.brand },
    { label: 'E-TICKET NUMBER', val: ticketNo, size: 9.5, color: COLORS.text },
    { label: 'AGENCY BOOKING ID', val: agencyBookingId, size: 9.5, color: COLORS.text },
    { label: 'ISSUE DATE', val: issueDateOnly, size: 9.5, color: COLORS.text }
  ];
  const idColW = (contentW - 24) / 4;
  idCols.forEach((col, i) => {
    const cx = padX + 12 + i * idColW;
    doc.font('Helvetica-Bold').fontSize(6.5).fillColor(COLORS.muted)
      .text(col.label, cx, y + 10, { width: idColW - 6, lineBreak: false });
    doc.font('Helvetica-Bold').fontSize(col.size).fillColor(col.color)
      .text(col.val, cx, y + 23, { width: idColW - 6, ellipsis: true, lineBreak: false });
  });
  y += idBoxH + 14;

  // ── 2. Passenger Details ───────────────────────────────────────────────────
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.brand)
    .text('1. PASSENGER DETAILS', padX, y, { lineBreak: false });
  y += 13;

  const paxRowH = Math.max(46, Math.min(passengers.length, 3) * 14 + 34);
  const paxDisplayList = passengers.length > 0 ? passengers : [primaryPax];
  doc.roundedRect(padX, y, contentW, paxRowH, 6).fillAndStroke(COLORS.surface, COLORS.border);

  const px1 = padX + 12;
  const px2 = padX + contentW * 0.42;
  const px3 = padX + contentW * 0.65;

  doc.font('Helvetica-Bold').fontSize(6.5).fillColor(COLORS.muted)
    .text('FULL LEGAL NAME', px1, y + 8, { lineBreak: false })
    .text('PASSENGER TYPE', px2, y + 8, { lineBreak: false })
    .text('CONTACT INFORMATION', px3, y + 8, { lineBreak: false });

  doc.font('Helvetica-Bold').fontSize(10.5).fillColor(COLORS.text)
    .text(paxLegalName, px1, y + 20, { width: contentW * 0.39, ellipsis: true, lineBreak: false });
  if (paxDisplayList.length > 1) {
    const extraNames = paxDisplayList.slice(1, 3).map((p) => `${safeStr(p.firstName)} ${safeStr(p.lastName)}`.trim()).filter(Boolean).join(', ');
    if (extraNames) {
      doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.muted)
        .text(`+${paxDisplayList.length - 1} traveller(s): ${extraNames}`, px1, y + 34, { width: contentW * 0.39, ellipsis: true, lineBreak: false });
    }
  } else {
    doc.font('Helvetica-Bold').fontSize(7).fillColor(COLORS.brand)
      .text('Govt ID Verification Required at Airport', px1, y + 34, { lineBreak: false });
  }

  doc.font('Helvetica-Bold').fontSize(9.5).fillColor(COLORS.text)
    .text(paxType, px2, y + 21, { width: contentW * 0.21, ellipsis: true, lineBreak: false });

  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.text)
    .text(contactEmail, px3, y + 19, { width: contentW * 0.32, ellipsis: true, lineBreak: false });
  doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.muted)
    .text(contactPhone, px3, y + 32, { width: contentW * 0.32, ellipsis: true, lineBreak: false });

  y += paxRowH + 14;

  // ── 3. Flight Itinerary & Timetable ────────────────────────────────────────
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.brand)
    .text('2. FLIGHT ITINERARY & TIMETABLE', padX, y, { lineBreak: false });
  drawPill(doc, 'CONFIRMED / OK', pageW - padX - 84, y - 3, {
    fontSize: 7,
    textColor: COLORS.brand,
    bgColor: COLORS.brandBorder,
    padX: 7,
    padY: 2.5,
    radius: 3
  });
  y += 14;

  doc.roundedRect(padX, y, contentW, totalItinH, 7).fillAndStroke(COLORS.white, COLORS.border);

  sectors.forEach((sec, sIdx) => {
    const sy = y + sIdx * (sectorCardH + 10);
    if (sIdx > 0) {
      drawDashedLine(doc, padX + 12, sy - 5, pageW - padX - 12, sy - 5, COLORS.divider, 3);
    }

    const sOriginCode = safeStr(sec.origin || sec.originAirportCode, originCode).toUpperCase();
    const sDestCode = safeStr(sec.destination || sec.destinationAirportCode, destCode).toUpperCase();
    const sOriginInfo = AIRPORT_DIRECTORY[sOriginCode] || { city: safeStr(sec.originCity, sOriginCode), name: `${sOriginCode} Airport`, terminal: 'Terminal 3' };
    const sDestInfo = AIRPORT_DIRECTORY[sDestCode] || { city: safeStr(sec.destinationCity, sDestCode), name: `${sDestCode} Airport`, terminal: 'Terminal 2' };
    const sFlightNo = safeStr(sec.flightNumber, flightNo);
    const sAirline = safeStr(sec.airline, airline);
    const sAirlineCode = safeStr(sec.airlineCode || sFlightNo.split('-')[0], airlineCode).toUpperCase();
    const sAircraft = safeStr(sec.aircraft, aircraft);
    const sDepTime = cleanTimeDisplay(sec.departureTime || primarySector.departureTime || '');
    const sArrTime = cleanTimeDisplay(sec.arrivalTime || primarySector.arrivalTime || '');
    const sDuration = sec.durationMinutes ? `${Math.floor(sec.durationMinutes / 60)}h ${sec.durationMinutes % 60}m` : 'Non-stop';
    const sOriginTerminal = safeStr(sec.originTerminal || sOriginInfo.terminal, 'Terminal 3');
    const sDestTerminal = safeStr(sec.destinationTerminal || sDestInfo.terminal, 'Terminal 2');
    const sLabel = sec.legLabel || (sectors.length === 2 ? (sIdx === 0 ? 'Departure' : 'Return') : (sectors.length >= 3 ? `Leg ${sIdx + 1}` : null));
    const sLogoBuf = getAirlineLogoBuffer(sAirlineCode, sAirline);

    let hx = padX + 14;
    if (sLabel && sectors.length >= 2) {
      const lbl = drawPill(doc, sLabel.toUpperCase(), hx, sy + 10, {
        fontSize: 6.5,
        textColor: COLORS.white,
        bgColor: COLORS.brand,
        padX: 5,
        padY: 2.5,
        radius: 3
      });
      hx += lbl.width + 6;
    }
    if (sLogoBuf) {
      try {
        doc.image(sLogoBuf, hx, sy + 8, { fit: [34, 16] });
        hx += 38;
      } catch {
        // Fallback to text badge if image buffer is malformed
      }
    }
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor(COLORS.brand)
      .text(`Flight ${sFlightNo}`, hx, sy + 11, { lineBreak: false });
    const fnW = doc.widthOfString(`Flight ${sFlightNo}`);
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.text)
      .text(`${sAircraft}`, hx + fnW + 8, sy + 11.5, { lineBreak: false });
    const acW = doc.widthOfString(sAircraft);
    doc.font('Helvetica').fontSize(8).fillColor(COLORS.muted)
      .text(`• ${sAirline}`, hx + fnW + acW + 14, sy + 12, { width: 140, ellipsis: true, lineBreak: false });

    doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.muted)
      .text(`Cabin: ${cabin} (${fareBasis})`, padX + 14, sy + 12, { width: contentW - 28, align: 'right', lineBreak: false });

    doc.moveTo(padX + 14, sy + 28).lineTo(pageW - padX - 14, sy + 28).lineWidth(0.75).stroke(COLORS.border);

    // Origin
    const colW = (contentW - 28) * 0.36;
    const midX = padX + 14 + colW;
    const midW = (contentW - 28) * 0.28;
    const rightX = midX + midW;

    doc.font('Helvetica-Bold').fontSize(24).fillColor(COLORS.text)
      .text(sOriginCode, padX + 14, sy + 36, { lineBreak: false });
    doc.font('Helvetica-Bold').fontSize(10).fillColor(COLORS.text)
      .text(sOriginInfo.city, padX + 14, sy + 62, { width: colW, ellipsis: true, lineBreak: false });
    doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.muted)
      .text(sOriginInfo.name, padX + 14, sy + 74, { width: colW, ellipsis: true, lineBreak: false });
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor(COLORS.brand)
      .text(sDepTime, padX + 14, sy + 85, { width: colW, ellipsis: true, lineBreak: false });
    drawPill(doc, `${sOriginTerminal} (Departure)`, padX + 14, sy + 97, {
      fontSize: 6.5,
      textColor: COLORS.brand,
      bgColor: COLORS.skyBg,
      borderColor: COLORS.skyBorder,
      padX: 5,
      padY: 2,
      radius: 3
    });

    // Middle indicator
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor(COLORS.subtle)
      .text(`${sDuration} • Non-Stop`, midX, sy + 52, { width: midW, align: 'center', lineBreak: false });
    const lineY = sy + 68;
    doc.moveTo(midX + 10, lineY).lineTo(midX + midW / 2 - 10, lineY).lineWidth(1.2).stroke(COLORS.divider);
    drawVectorPlaneIcon(doc, midX + midW / 2 - 6, lineY - 6, 12, COLORS.brand);
    doc.moveTo(midX + midW / 2 + 10, lineY).lineTo(midX + midW - 10, lineY).lineWidth(1.2).stroke(COLORS.divider);
    doc.font('Helvetica-Bold').fontSize(7).fillColor(COLORS.success)
      .text('Direct Flight', midX, sy + 77, { width: midW, align: 'center', lineBreak: false });

    // Destination
    doc.font('Helvetica-Bold').fontSize(24).fillColor(COLORS.text)
      .text(sDestCode, rightX, sy + 36, { width: colW, align: 'right', lineBreak: false });
    doc.font('Helvetica-Bold').fontSize(10).fillColor(COLORS.text)
      .text(sDestInfo.city, rightX, sy + 62, { width: colW, align: 'right', ellipsis: true, lineBreak: false });
    doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.muted)
      .text(sDestInfo.name, rightX, sy + 74, { width: colW, align: 'right', ellipsis: true, lineBreak: false });
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor(COLORS.brand)
      .text(sArrTime, rightX, sy + 85, { width: colW, align: 'right', ellipsis: true, lineBreak: false });

    const destTermLabel = `${sDestTerminal} (Arrival)`;
    doc.font('Helvetica-Bold').fontSize(6.5);
    const dtW = doc.widthOfString(destTermLabel) + 10;
    drawPill(doc, destTermLabel, pageW - padX - 14 - dtW, sy + 97, {
      fontSize: 6.5,
      textColor: COLORS.brand,
      bgColor: COLORS.skyBg,
      borderColor: COLORS.skyBorder,
      padX: 5,
      padY: 2,
      radius: 3
    });
  });

  y += totalItinH + 14;

  // ── 4. Baggage & Seating Assignment ────────────────────────────────────────
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.brand)
    .text('3. BAGGAGE & SEATING ASSIGNMENT', padX, y, { lineBreak: false });
  y += 13;

  const bagGap = 8;
  const bagW = (contentW - bagGap * 3) / 4;
  const bagH = 44;
  const bagCards = [
    { label: 'CHECKED BAGGAGE', val: '1 Piece (15 kg)', sub: 'Included with Fare', subColor: COLORS.success },
    { label: 'CARRY-ON BAGGAGE', val: '7 kg + Personal', sub: 'Standard Overhead Bin', subColor: COLORS.muted },
    { label: 'SEAT ASSIGNED', val: seatAssigned, sub: 'Standard Pitch', subColor: COLORS.muted, valColor: COLORS.brand },
    { label: 'MEAL PREFERENCE', val: fullMealName, sub: 'Confirmed with Catering', subColor: COLORS.success }
  ];
  bagCards.forEach((card, i) => {
    const bx = padX + i * (bagW + bagGap);
    doc.roundedRect(bx, y, bagW, bagH, 5).fillAndStroke(COLORS.surface, COLORS.border);
    doc.font('Helvetica-Bold').fontSize(6.3).fillColor(COLORS.muted)
      .text(card.label, bx + 8, y + 7, { width: bagW - 16, lineBreak: false });
    doc.font('Helvetica-Bold').fontSize(9).fillColor(card.valColor || COLORS.text)
      .text(card.val, bx + 8, y + 18, { width: bagW - 16, ellipsis: true, lineBreak: false });
    doc.font('Helvetica-Bold').fontSize(6.5).fillColor(card.subColor)
      .text(card.sub, bx + 8, y + 31, { width: bagW - 16, ellipsis: true, lineBreak: false });
  });
  y += bagH + 14;

  // ── 5. Fare & Payment Breakdown ────────────────────────────────────────────
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.brand)
    .text('4. FARE & PAYMENT BREAKDOWN', padX, y, { lineBreak: false });
  y += 13;

  const fareH = 90;
  doc.roundedRect(padX, y, contentW, fareH, 7).fillAndStroke(COLORS.surface, COLORS.border);
  const leftW = contentW * 0.58;
  const rx = padX + leftW + 16;

  let fy = y + 12;
  doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.text)
    .text('Air Transportation Base Fare', padX + 14, fy, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.text)
    .text(formatMoney(baseFareNum, isUsd), padX + 14, fy, { width: leftW - 20, align: 'right', lineBreak: false });
  fy += 15;
  doc.moveTo(padX + 14, fy).lineTo(padX + leftW - 6, fy).lineWidth(0.5).stroke(COLORS.border);
  fy += 6;

  doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.text)
    .text('Convenience & Platform Fee (Admin Capped)', padX + 14, fy, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.text)
    .text(formatMoney(platformFeeNum, isUsd), padX + 14, fy, { width: leftW - 20, align: 'right', lineBreak: false });
  fy += 15;
  doc.moveTo(padX + 14, fy).lineTo(padX + leftW - 6, fy).lineWidth(0.5).stroke(COLORS.border);
  fy += 6;

  doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.muted)
    .text('Seat Selection', padX + 14, fy, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.success)
    .text(`Included (${formatMoney(0, isUsd)})`, padX + 14, fy, { width: leftW - 20, align: 'right', lineBreak: false });
  fy += 16;
  doc.font('Helvetica-Oblique').fontSize(6.8).fillColor(COLORS.muted)
    .text(`Fare Basis: ${fareBasis} | Non-endorsable. Changes eligible up to 24h prior to departure.`, padX + 14, fy, { width: leftW - 20, lineBreak: false });

  doc.moveTo(padX + leftW + 4, y + 10).lineTo(padX + leftW + 4, y + fareH - 10).lineWidth(0.75).stroke(COLORS.border);

  doc.font('Helvetica-Bold').fontSize(7).fillColor(COLORS.muted)
    .text('TOTAL AMOUNT INVOICED', rx, y + 16, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(17).fillColor(COLORS.brand)
    .text(`${formatMoney(totalAmountNum, isUsd)}`, rx, y + 29, { width: contentW - leftW - 28, lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.text)
    .text(currencyCode, rx, y + 49, { lineBreak: false });
  drawPill(doc, 'PAID IN FULL', rx, y + 63, {
    fontSize: 7.5,
    textColor: COLORS.success,
    bgColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
    padX: 8,
    padY: 3,
    radius: 3
  });

  y += fareH + 14;

  // ── 6. Legal Notices & Barcode ─────────────────────────────────────────────
  doc.moveTo(padX, y).lineTo(pageW - padX, y).lineWidth(0.75).stroke(COLORS.border);
  y += 8;
  doc.font('Helvetica-Bold').fontSize(7).fillColor(COLORS.text)
    .text('NOTICE OF CARRIAGE CONDITIONS & MONTREAL CONVENTION 1999:', padX, y, { lineBreak: false });
  y += 10;
  doc.font('Helvetica').fontSize(6.8).fillColor(COLORS.muted)
    .text(
      'Air carriage is subject to the conditions of carriage and liability rules established by the Montreal Convention 1999. Valid for travel for 1 year from date of issue. Baggage claims must be reported within codified limits.',
      padX,
      y,
      { width: contentW, lineGap: 1.5 }
    );
  y += 22;
  doc.font('Helvetica-Bold').fontSize(6.8).fillColor(COLORS.text)
    .text('• Check-in counters close 60 mins before departure   • Lithium batteries in carry-on only   • Government Photo ID mandatory', padX, y, { lineBreak: false });
  y += 14;

  drawDashedLine(doc, padX, y, pageW - padX, y, COLORS.divider, 4);
  y += 10;
  draw1DBarcode(doc, `*HX-${pnr}-${ticketNo}*`, pageW / 2 - 140, y, 280, 34);
  doc.font('Helvetica').fontSize(6.5).fillColor(COLORS.muted)
    .text(`HX-${pnr}-${ticketNo}`, 0, y + 38, { width: pageW, align: 'center', lineBreak: false });

  doc.end();
  return bufferPromise;
}

function drawBoardingPassCard(doc, bp, leg, yOffset, showBadge, legIdx) {
  const source = leg || bp;
  const cardW = 840;
  const cardH = 395;
  const x = 0;
  const y = yOffset;

  const pnr = safeStr(bp.pnr, 'HX0000').toUpperCase();
  const passengerName = safeStr(bp.passengerName, 'PASSENGER / GUEST').toUpperCase();
  const carrier = safeStr(source.carrier || bp.carrier, 'Horizon-X Partner');
  const flightNumber = safeStr(source.flightNumber || bp.flightNumber, 'HX-101');
  const carrierCode = safeStr(source.carrierCode || bp.carrierCode || flightNumber.split('-')[0], 'HX').toUpperCase();
  const carrierBrand = carrier.replace(/\s*\([A-Z0-9]+\)/gi, '').trim();
  const legLabel = showBadge ? safeStr(source.legLabel, legIdx === 0 ? 'Departure' : 'Return') : null;

  const originCode = safeStr(source.origin || bp.origin, 'DEL').toUpperCase();
  const destCode = safeStr(source.destination || bp.destination, 'BLR').toUpperCase();
  const originInfo = AIRPORT_DIRECTORY[originCode] || { city: safeStr(source.originCity || bp.originCity, originCode), terminal: 'Terminal 3' };
  const destInfo = AIRPORT_DIRECTORY[destCode] || { city: safeStr(source.destinationCity || bp.destinationCity, destCode), terminal: 'Terminal 2' };

  const seatNumber = safeStr(source.seatNumber || bp.seatNumber, '14A');
  const cabinClass = safeStr(bp.cabinClass, 'ECONOMY').toUpperCase();
  const flightTimes = calculateFlightTimes(source.departureTime || source.scheduledDeparture || bp.departureTime || '21:10');
  const departureDate = cleanIssueDate(source.departureDate || bp.departureDate);
  const boardingTime = safeStr(source.boardingTime, flightTimes.boardingTime);
  const gateCloseTime = safeStr(source.gateCloseTime, flightTimes.gateCloseTime);
  const durationMins = Number(source.durationMinutes || bp.durationMinutes || 120);
  const durationLabel = `${Math.floor(durationMins / 60)}h ${durationMins % 60}m`;

  // Authoritative per-leg boarding pass terminal & destination terminal
  const terminal = safeStr(source.terminal || source.originTerminal || originInfo.terminal, 'Terminal 3');
  const destinationTerminal = safeStr(source.destinationTerminal || destInfo.terminal, 'Terminal 2');
  const gate = safeStr(source.gate || bp.gate, 'TBD');
  const boardingGroup = safeStr(source.boardingGroup || bp.boardingGroup, 'ZONE 2');
  const seqNumber = safeStr(bp.seqNumber, '0042');
  const ticketNumber = safeStr(bp.ticketNumber, '000-0000000000');
  const foodOption = safeStr(bp.foodOption || bp.mealPreference, 'Standard Meal');
  const cleanMeal = formatCleanMealName(foodOption);
  const ssrMealCode = safeStr(bp.ssrCode, getSsrMealCode(foodOption));
  const rawBagTag = safeStr(source.baggageTag || bp.baggageTag, `HX-${pnr}-BAG`);
  const bagTagRef = rawBagTag.replace(/\s*•\s*CABIN:\s*\d+KG/gi, '').trim();
  const logoBuf = getAirlineLogoBuffer(carrierCode, carrier);

  const cleanPnr = pnr.padEnd(7, ' ').substring(0, 7);
  const cleanFlight = String(flightNumber).replace(/[^0-9]/g, '').padStart(4, '0').substring(0, 4);
  const bcbpCode = safeStr(
    source.barcodeString || bp.barcodeString,
    `M1${passengerName.padEnd(20, ' ').substring(0, 20)}E${cleanPnr} ${originCode}${destCode}${carrierCode.padEnd(3, ' ')} ${cleanFlight} 285Y0${seatNumber}0042 147>2180`
  );

  // Card background & outer border
  doc.roundedRect(x + 1, y + 1, cardW - 2, cardH - 2, 10).fillAndStroke(COLORS.white, COLORS.divider);
  // Top accent bar
  doc.save();
  doc.roundedRect(x + 1, y + 1, cardW - 2, cardH - 2, 10).clip();
  doc.rect(x, y, cardW, 6).fill(COLORS.brand);
  // Right stub background
  const stubX = 576;
  doc.rect(stubX, y + 6, cardW - stubX, cardH - 6).fill(COLORS.surface);
  doc.restore();

  // Dashed tear line
  drawDashedLine(doc, stubX, y + 8, stubX, y + cardH - 8, COLORS.divider, 5);

  // ── Left Main Section ──────────────────────────────────────────────────────
  const lx = 24;
  const lw = stubX - lx - 24;

  // Header row
  let hx = lx;
  if (logoBuf) {
    try {
      doc.image(logoBuf, hx, y + 18, { fit: [64, 28] });
      hx += 72;
    } catch {
      doc.roundedRect(hx, y + 18, 32, 28, 6).fill(COLORS.brand);
      drawVectorPlaneIcon(doc, hx + 8, y + 24, 16, COLORS.white);
      hx += 40;
    }
  } else {
    doc.roundedRect(hx, y + 18, 32, 28, 6).fill(COLORS.brand);
    drawVectorPlaneIcon(doc, hx + 8, y + 24, 16, COLORS.white);
    hx += 40;
  }

  doc.font('Helvetica-Bold').fontSize(13).fillColor(COLORS.brand)
    .text(carrier.toUpperCase(), hx, y + 19, { width: 220, ellipsis: true, lineBreak: false });
  if (legLabel) {
    const cw = Math.min(220, doc.widthOfString(carrier.toUpperCase()));
    drawPill(doc, legLabel.toUpperCase(), hx + cw + 8, y + 20, {
      fontSize: 7,
      textColor: COLORS.white,
      bgColor: COLORS.brand,
      padX: 5,
      padY: 2.5,
      radius: 3
    });
  }
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.text)
    .text(`FLIGHT ${flightNumber} • ${departureDate}`, hx, y + 36, { lineBreak: false });

  // Badges right
  let bx = stubX - 24;
  const badges = [
    { t: `SSR: ${ssrMealCode}`, bg: '#d1fae5', fg: '#065f46' },
    { t: 'SKY PRIORITY', bg: COLORS.brandBorder, fg: COLORS.brand },
    { t: 'DOCS OK', bg: COLORS.brand, fg: COLORS.white }
  ];
  badges.forEach((b) => {
    doc.font('Helvetica-Bold').fontSize(7.5);
    const bw = doc.widthOfString(b.t) + 12;
    bx -= bw;
    drawPill(doc, b.t, bx, y + 24, {
      fontSize: 7.5,
      textColor: b.fg,
      bgColor: b.bg,
      padX: 6,
      padY: 3,
      radius: 3
    });
    bx -= 6;
  });

  doc.moveTo(lx, y + 58).lineTo(lx + lw, y + 58).lineWidth(1).stroke(COLORS.border);

  // Passenger row
  doc.font('Helvetica-Bold').fontSize(7).fillColor(COLORS.muted)
    .text('PASSENGER NAME', lx, y + 68, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(16).fillColor(COLORS.text)
    .text(passengerName, lx, y + 79, { width: 245, ellipsis: true, lineBreak: false });

  // Right-aligned E-Ticket & PNR laid out right-to-left (avoids PDFKit continued+align overlap)
  let rxCursor = lx + lw;
  doc.font('Helvetica-Bold').fontSize(11);
  const pnrW = doc.widthOfString(pnr);
  rxCursor -= pnrW;
  doc.fillColor(COLORS.brand).text(pnr, rxCursor, y + 81.5, { lineBreak: false });

  doc.font('Helvetica').fontSize(9.5);
  const pnrLblW = doc.widthOfString('PNR: ');
  rxCursor -= pnrLblW;
  doc.fillColor(COLORS.muted).text('PNR: ', rxCursor, y + 83, { lineBreak: false });

  rxCursor -= 10;
  doc.font('Helvetica-Bold').fontSize(9.5);
  const tktValW = doc.widthOfString(ticketNumber);
  rxCursor -= tktValW;
  doc.fillColor(COLORS.text).text(ticketNumber, rxCursor, y + 83, { lineBreak: false });

  doc.font('Helvetica').fontSize(9.5);
  const tktLblW = doc.widthOfString('E-Ticket: ');
  rxCursor -= tktLblW;
  doc.fillColor(COLORS.muted).text('E-Ticket: ', rxCursor, y + 83, { lineBreak: false });

  // Route box
  const ry = y + 106;
  const rh = 100;
  doc.roundedRect(lx, ry, lw, rh, 8).fillAndStroke(COLORS.brandTint, COLORS.brandBorder);

  doc.font('Helvetica-Bold').fontSize(7.5).fillColor(COLORS.muted)
    .text('ORIGIN', lx + 20, ry + 12, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(30).fillColor(COLORS.text)
    .text(originCode, lx + 20, ry + 23, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(11).fillColor(COLORS.text)
    .text(originInfo.city, lx + 20, ry + 56, { width: 170, ellipsis: true, lineBreak: false });
  drawPill(doc, terminal, lx + 20, ry + 72, {
    fontSize: 8,
    textColor: COLORS.brand,
    bgColor: COLORS.skyBg,
    borderColor: COLORS.skyBorder,
    padX: 7,
    padY: 3,
    radius: 3
  });

  // Middle arc indicator
  const midStart = lx + lw / 2 - 70;
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.subtle)
    .text('NON-STOP', midStart, ry + 28, { width: 140, align: 'center', lineBreak: false });
  doc.moveTo(midStart + 10, ry + 48).lineTo(lx + lw / 2 - 12, ry + 48).lineWidth(1.5).stroke(COLORS.brand);
  drawVectorPlaneIcon(doc, lx + lw / 2 - 8, ry + 40, 16, COLORS.brand);
  doc.moveTo(lx + lw / 2 + 12, ry + 48).lineTo(midStart + 130, ry + 48).lineWidth(1.5).stroke(COLORS.brand);
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.muted)
    .text(durationLabel, midStart, ry + 58, { width: 140, align: 'center', lineBreak: false });

  // Destination
  const dx = lx + lw - 190;
  doc.font('Helvetica-Bold').fontSize(7.5).fillColor(COLORS.muted)
    .text('DESTINATION', dx, ry + 12, { width: 170, align: 'right', lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(30).fillColor(COLORS.text)
    .text(destCode, dx, ry + 23, { width: 170, align: 'right', lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(11).fillColor(COLORS.text)
    .text(destInfo.city, dx, ry + 56, { width: 170, align: 'right', ellipsis: true, lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(8);
  const dtW = doc.widthOfString(destinationTerminal) + 14;
  drawPill(doc, destinationTerminal, lx + lw - 20 - dtW, ry + 72, {
    fontSize: 8,
    textColor: COLORS.brand,
    bgColor: COLORS.skyBg,
    borderColor: COLORS.skyBorder,
    padX: 7,
    padY: 3,
    radius: 3
  });

  // 4-metric grid: Gate | Boarding Time | Zone | Seat
  const gy = y + 220;
  const gh = 68;
  const gGap = 8;
  const gw = (lw - gGap * 3) / 4;

  // Boarding Gate
  doc.roundedRect(lx, gy, gw, gh, 6).fillAndStroke(COLORS.surface, COLORS.border);
  doc.font('Helvetica-Bold').fontSize(7).fillColor(COLORS.muted)
    .text('BOARDING GATE', lx, gy + 12, { width: gw, align: 'center', lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(20).fillColor(COLORS.text)
    .text(gate, lx, gy + 28, { width: gw, align: 'center', lineBreak: false });

  // Boarding Time Highlight
  const gx2 = lx + gw + gGap;
  doc.roundedRect(gx2, gy, gw, gh, 6).fill(COLORS.brandBright);
  doc.font('Helvetica-Bold').fontSize(7).fillColor(COLORS.white)
    .text('BOARDING TIME', gx2, gy + 9, { width: gw, align: 'center', lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(19).fillColor(COLORS.white)
    .text(boardingTime, gx2, gy + 22, { width: gw, align: 'center', lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#e0f2fe')
    .text(`Closes ${gateCloseTime}`, gx2, gy + 47, { width: gw, align: 'center', lineBreak: false });

  // Zone / Group
  const gx3 = gx2 + gw + gGap;
  doc.roundedRect(gx3, gy, gw, gh, 6).fillAndStroke(COLORS.surface, COLORS.border);
  doc.font('Helvetica-Bold').fontSize(7).fillColor(COLORS.muted)
    .text('ZONE / GROUP', gx3, gy + 10, { width: gw, align: 'center', lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(16).fillColor(COLORS.subtle)
    .text(boardingGroup, gx3, gy + 25, { width: gw, align: 'center', lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(7.5).fillColor(COLORS.muted)
    .text(`SEQ ${seqNumber}`, gx3, gy + 47, { width: gw, align: 'center', lineBreak: false });

  // Seat
  const gx4 = gx3 + gw + gGap;
  doc.save();
  doc.lineWidth(2);
  doc.roundedRect(gx4, gy, gw, gh, 6).fillAndStroke(COLORS.surface, COLORS.brand);
  doc.restore();
  doc.font('Helvetica-Bold').fontSize(7).fillColor(COLORS.brand)
    .text('SEAT', gx4, gy + 10, { width: gw, align: 'center', lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(20).fillColor(COLORS.brand)
    .text(seatNumber, gx4, gy + 24, { width: gw, align: 'center', lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(7).fillColor(COLORS.text)
    .text(cabinClass, gx4, gy + 48, { width: gw, align: 'center', lineBreak: false });

  // Footer with 2D matrix barcode
  doc.moveTo(lx, y + 302).lineTo(lx + lw, y + 302).lineWidth(0.75).stroke(COLORS.border);
  doc.roundedRect(lx, y + 312, 68, 68, 4).fill(COLORS.text);
  draw2DMatrixBarcode(doc, bcbpCode, lx + 2, y + 314, 64);

  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.brand)
    .text('SECURE ELECTRONIC BOARDING PASS', lx + 80, y + 320, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.text)
    .text(`BAG TAG: ${bagTagRef} • CABIN: 7KG`, lx + 80, y + 336, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.success)
    .text(`${cleanMeal} (${ssrMealCode})`, lx + 80, y + 351, { lineBreak: false });

  doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.text)
    .text('Gate closes 20 min prior', lx + 300, y + 330, { width: lw - 300, align: 'right', lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.amber)
    .text('Valid Govt Photo ID Required', lx + 300, y + 345, { width: lw - 300, align: 'right', lineBreak: false });

  // ── Right Stub Section ─────────────────────────────────────────────────────
  const sx = stubX + 20;
  const sw = cardW - stubX - 40;

  doc.font('Helvetica-Bold').fontSize(12).fillColor(COLORS.brand)
    .text(carrierBrand, sx, y + 24, { width: sw - 70, ellipsis: true, lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(7.5).fillColor(COLORS.brand)
    .text(legLabel ? legLabel.toUpperCase() : 'FLIGHT STUB', sx, y + 28, { width: sw, align: 'right', lineBreak: false });

  doc.moveTo(sx, y + 48).lineTo(sx + sw, y + 48).lineWidth(0.75).stroke(COLORS.border);

  doc.font('Helvetica-Bold').fontSize(6.5).fillColor(COLORS.muted)
    .text('PASSENGER', sx, y + 60, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(11).fillColor(COLORS.text)
    .text(passengerName, sx, y + 71, { width: sw, ellipsis: true, lineBreak: false });

  const sHalf = sw / 2;
  doc.font('Helvetica-Bold').fontSize(6.5).fillColor(COLORS.muted)
    .text('FLIGHT', sx, y + 96, { lineBreak: false })
    .text('DATE', sx + sHalf, y + 96, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(9.5).fillColor(COLORS.text)
    .text(flightNumber, sx, y + 107, { width: sHalf - 6, ellipsis: true, lineBreak: false })
    .text(departureDate, sx + sHalf, y + 107, { width: sHalf, ellipsis: true, lineBreak: false });

  doc.font('Helvetica-Bold').fontSize(6.5).fillColor(COLORS.muted)
    .text('ROUTE', sx, y + 132, { lineBreak: false })
    .text('GATE', sx + sHalf, y + 132, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(9.5).fillColor(COLORS.text)
    .text(`${originCode} -> ${destCode}`, sx, y + 143, { width: sHalf - 6, lineBreak: false })
    .text(gate, sx + sHalf, y + 143, { width: sHalf, lineBreak: false });

  doc.roundedRect(sx, y + 170, sw, 64, 7).fillAndStroke(COLORS.white, COLORS.border);
  doc.font('Helvetica-Bold').fontSize(7).fillColor(COLORS.brand)
    .text('SEAT', sx + 12, y + 180, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(20).fillColor(COLORS.brand)
    .text(seatNumber, sx + 12, y + 194, { lineBreak: false });

  doc.font('Helvetica-Bold').fontSize(7).fillColor(COLORS.muted)
    .text('BOARDING', sx + sHalf + 4, y + 180, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(19).fillColor(COLORS.text)
    .text(boardingTime, sx + sHalf + 4, y + 194, { lineBreak: false });

  doc.font('Helvetica').fontSize(8).fillColor(COLORS.muted)
    .text(`PNR: ${pnr}   SEQ: ${seqNumber}   ${boardingGroup}`, sx, y + 252, { width: sw, align: 'center', lineBreak: false });

  doc.moveTo(sx, y + 302).lineTo(sx + sw, y + 302).lineWidth(0.75).stroke(COLORS.border);
  const stubCode = `${carrierCode} ${ticketNumber.replace(/[^0-9]/g, '').substring(0, 10)} ${seatNumber}`;
  draw1DBarcode(doc, stubCode, sx + (sw - 190) / 2, y + 318, 190, 42);
  doc.font('Helvetica').fontSize(6.5).fillColor(COLORS.muted)
    .text(stubCode, sx, y + 365, { width: sw, align: 'center', lineBreak: false });
}

/**
 * Generates a pure-Node vector PDF Buffer for Boarding Pass(es).
 * Zero headless browser / Chromium dependency.
 */
async function generateBoardingPassPdfBuffer(bp = {}) {
  const bpLegs = Array.isArray(bp.legs) && bp.legs.length > 0 ? bp.legs : [bp];
  const cardH = 395;
  const gap = 12;
  const totalHeight = bpLegs.length * cardH + Math.max(0, bpLegs.length - 1) * gap;

  const doc = new PDFDocument({
    size: [840, totalHeight],
    margin: 0,
    info: {
      Title: `Boarding Pass - ${safeStr(bp.pnr, 'HORIZONX')}`,
      Author: 'Horizon-X OTA',
      Subject: 'Electronic Boarding Pass'
    }
  });
  const bufferPromise = collectPdfBuffer(doc);

  bpLegs.forEach((leg, idx) => {
    drawBoardingPassCard(doc, bp, leg, idx * (cardH + gap), bpLegs.length >= 2, idx);
  });

  doc.end();
  return bufferPromise;
}

module.exports = {
  generateTicketPdfBuffer,
  generateBoardingPassPdfBuffer
};
