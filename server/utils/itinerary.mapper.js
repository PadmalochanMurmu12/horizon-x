const { MAX_RESULTS_PER_LEG } = require('../constants/searchRules');
const { resolveTerminalByAirportAndCarrier } = require('./document.generator');

function calculateDurationMinutes(start, end) {
  if (!start || !end) return 0;
  return Math.round((new Date(end) - new Date(start)) / 60000);
}

function getAircraftByAirline(airlineCode) {
  switch (airlineCode) {
    case 'IX': return 'Boeing 737-800';
    case 'QP': return 'Boeing 737 MAX 8';
    case 'SG': return 'Boeing 737-800';
    case '6E': return 'Airbus A320neo';
    case 'AI': return 'Airbus A320-200';
    case '9I': return 'ATR 72-600';
    case 'S5': return 'Embraer E175';
    case 'IC': return 'ATR 72-600';
    default:   return 'Airbus A320-200';
  }
}

function calculateFare(flightFares = [], paxCounts = {}) {
  const { adults = 1, children = 0, infants = 0 } = paxCounts;

  const totalBase = flightFares.reduce((sum, fare) => {
    const baseFare = Number(fare?.baseFare || 0);
    const adultChildCost = (adults + children) * baseFare;
    const infantCost = infants * (baseFare * 0.2); // Aviation industry standard: infant lap fare is 20%
    return sum + adultChildCost + infantCost;
  }, 0);

  const taxRate = Number(flightFares[0]?.taxPercentage || 18);
  const totalTax = totalBase * (taxRate / 100);

  return {
    baseFare: Math.round(totalBase),
    tax: Math.round(totalTax),
    totalFare: Math.round(totalBase + totalTax),
    currency: 'INR'
  };
}

function formatItinerary(legs, paxCounts) {
  // Guard 1: Abort if legs is missing, empty, or legs[0] is undefined
  if (!Array.isArray(legs) || legs.length === 0 || !legs[0]) {
    return null;
  }

  const isDirect = legs.length === 1;
  const departure = legs[0]?.scheduledDeparture;
  const arrival = legs[legs.length - 1]?.scheduledArrival;

  // Guard 2: Abort if timestamps are missing
  if (!departure || !arrival) {
    return null;
  }

  const totalDuration = calculateDurationMinutes(departure, arrival);
  const fares = legs.map(leg => leg?.fares?.[0] || leg?.FlightFares?.[0] || {});
  const flightNumJoined = legs.map(l => l.flightNumber).join('-');
  const depTimestamp = new Date(departure).getTime();
  const uniqueId = `${flightNumJoined}_${depTimestamp}_${legs[0]?.id?.slice(0, 8) || 'seg'}`;

  return {
    id: uniqueId,
    flightNumber: flightNumJoined,
    isDirect,
    stops: legs.length - 1,
    totalDuration,
    departureTime: departure,
    arrivalTime: arrival,
    layovers: isDirect
      ? []
      : legs.slice(0, -1).map((leg, idx) => ({
          airport: leg.destinationAirportCode,
          duration: calculateDurationMinutes(leg.scheduledArrival, legs[idx + 1]?.scheduledDeparture)
        })),
    segments: legs.map(leg => {
      const fare = leg?.fares?.[0] || {};
      const airlineName = leg?.airlineData?.name || leg?.Airline?.name || leg?.airlineCode || 'Horizon-X Fleet';

      return {
        flightId: leg.id,
        flightNumber: leg.flightNumber,
        airline: {
          code: leg.airlineCode,
          name: airlineName
        },
        aircraft: leg.aircraftType || getAircraftByAirline(leg.airlineCode),
        origin: leg.originAirportCode,
        destination: leg.destinationAirportCode,
        originTerminal: resolveTerminalByAirportAndCarrier(leg.originAirportCode, leg.airlineCode),
        destinationTerminal: resolveTerminalByAirportAndCarrier(leg.destinationAirportCode, leg.airlineCode),
        departureTime: leg.scheduledDeparture,
        arrivalTime: leg.scheduledArrival,
        durationMinutes: calculateDurationMinutes(leg.scheduledDeparture, leg.scheduledArrival),
        cabinClass: fare.cabinClass || 'ECONOMY',
        baggage: fare.baggageAllowance || '15 KG'
      };
    }),
    pricing: calculateFare(fares, paxCounts)
  };
}

function deduplicateItineraries(itineraries = []) {
  const seen = new Set();
  const unique = [];

  for (const it of itineraries) {
    if (!it) continue;
    const segmentsKey = (it.segments || []).map((seg, idx) => {
      const carrier = (seg.airline?.code || '').trim().toUpperCase();
      const fn = (seg.flightNumber || '').trim().toUpperCase();
      const origin = (seg.origin || '').trim().toUpperCase();
      const dest = (seg.destination || '').trim().toUpperCase();
      const dep = seg.departureTime ? new Date(seg.departureTime).toISOString() : '';
      const arr = seg.arrivalTime ? new Date(seg.arrivalTime).toISOString() : '';
      const cabin = (seg.cabinClass || '').trim().toUpperCase();
      return `${idx}_${carrier}_${fn}_${origin}_${dest}_${dep}_${arr}_${cabin}`;
    }).join('|');

    const fareKey = `${it.pricing?.totalFare || 0}_${it.segments?.[0]?.cabinClass || 'ECONOMY'}`;
    const key = `${segmentsKey}#${fareKey}`;

    if (!seen.has(key)) {
      seen.add(key);
      unique.push(it);
    }
  }

  return unique;
}

function buildClientResponse(direct = [], layovers = [], paxCounts = {}) {
  const safeDirect = Array.isArray(direct) ? direct : [];
  const safeLayovers = Array.isArray(layovers) ? layovers : [];

  // Filter out null/undefined direct flights before mapping
  const formattedDirect = safeDirect
    .filter(flight => Boolean(flight))
    .map(flight => formatItinerary([flight], paxCounts))
    .filter(Boolean);

  // Filter out empty or incomplete layover pairs before mapping
  const formattedLayovers = safeLayovers
    .filter(pair => Array.isArray(pair) && pair.length > 0 && pair.every(Boolean))
    .map(pair => formatItinerary(pair, paxCounts))
    .filter(Boolean);

  const combined = [...formattedDirect, ...formattedLayovers];
  const deduplicated = deduplicateItineraries(combined);

  return deduplicated
    .sort((a, b) => a.pricing.totalFare - b.pricing.totalFare || a.totalDuration - b.totalDuration)
    .slice(0, MAX_RESULTS_PER_LEG);
}

module.exports = { buildClientResponse };
