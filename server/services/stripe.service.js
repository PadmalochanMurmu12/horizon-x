let stripe = null;

function getStripeInstance() {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey || secretKey.includes('placeholder') || secretKey === 'sk_test_...') {
    return null;
  }
  if (!stripe) {
    try {
      const StripeLib = require('stripe');
      stripe = StripeLib(secretKey);
    } catch {
      console.warn('⚠️ Stripe package is not yet installed. Run "npm install stripe" to enable real Stripe Checkout.');
      return null;
    }
  }
  return stripe;
}

/**
 * Creates a Stripe Checkout Session for flight ticket purchases.
 * Enforces one-shot payment (no EMIs) as per specification.
 */
async function createStripeSession({ booking, passengers, legs, clientBaseUrl, platformFee, walletRedeemed = 0, hasAdjustments = false }) {
  const stripeClient = getStripeInstance();
  const originUrl = clientBaseUrl || process.env.CLIENT_ORIGIN || 'http://localhost:5173';
  const redeemed = Number(walletRedeemed || 0);
  const netPayable = Math.max(0, Math.round((Number(booking.totalAmount) - redeemed) * 100) / 100);

  // 1. Live connection to Stripe API (using your test/live secret key)
  if (stripeClient) {
    let line_items;

    if (redeemed > 0 || hasAdjustments) {
      // Single authoritative line item matching Checkout Review & Fare Summary down to the paisa
      const paxNames = passengers.map(p => [p.firstName, p.lastName].filter(Boolean).join(' ')).join(', ');
      const segmentSummary = (legs || [])
        .map(l => `${l.airlineName || l.airlineCode || 'Carrier'} (${l.flightNumber}) ${l.originAirportCode}->${l.destinationAirportCode}`)
        .join(' | ');
      const feePart = platformFee && Number(platformFee) > 0
        ? ` | Conv. Fee: ₹${Number(platformFee).toLocaleString('en-IN')}`
        : '';
      line_items = [
        {
          price_data: {
            currency: (booking.currency || 'INR').toLowerCase(),
            product_data: {
              name: `Horizon-X Flight Booking (${booking.pnr})`,
              description: redeemed > 0
                ? `${segmentSummary}${feePart} | Total ₹${Number(booking.totalAmount).toLocaleString('en-IN')} - Wallet ₹${redeemed.toLocaleString('en-IN')} = Net ₹${netPayable.toLocaleString('en-IN')} | Pax: ${paxNames}`
                : `${booking.tripType} • ${booking.cabinClass} | ${segmentSummary}${feePart} | Pax: ${paxNames}`,
              metadata: {
                bookingId: booking.id,
                pnr: booking.pnr,
                walletRedeemed: String(redeemed),
                netPayable: String(netPayable)
              }
            },
            unit_amount: Math.round(netPayable * 100),
          },
          quantity: 1,
        }
      ];
    } else {
      // Build line items for each flight leg in the journey (direct, 1-stop, or 2-stop)
      line_items = legs.map((leg, index) => {
        // In INR, Stripe expects integer subunits (paise): 1 INR = 100 paise
        const unitAmountInPaise = Math.round(Number(leg.perPassengerFareWithTax) * 100);
        const aircraftInfo = leg.aircraftType || leg.aircraft ? ` • ${leg.aircraftType || leg.aircraft}` : '';

        return {
          price_data: {
            currency: (booking.currency || 'INR').toLowerCase(),
            product_data: {
              name: `Sector ${index + 1}: ${leg.airlineName || 'Aviation Fleet'} (${leg.flightNumber})`,
              description: `${leg.originAirportCode} ➔ ${leg.destinationAirportCode}${aircraftInfo} | Cabin: ${booking.cabinClass} | Passenger(s): ${passengers.map(p => `${p.firstName} ${p.lastName}`).join(', ')}`,
              metadata: {
                flightId: leg.flightId,
                flightNumber: leg.flightNumber
              }
            },
            unit_amount: unitAmountInPaise,
          },
          quantity: passengers.length,
        };
      });

      // Add Convenience & Platform Fee line item
      if (platformFee && Number(platformFee) > 0) {
        line_items.push({
          price_data: {
            currency: (booking.currency || 'INR').toLowerCase(),
            product_data: {
              name: 'Convenience & Platform Fee'
            },
            unit_amount: Math.round(Number(platformFee) * 100),
          },
          quantity: 1,
        });
      }
    }

    const successUrl = `${originUrl}/booking/success?pnr=${booking.pnr}&session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = `${originUrl}/checkout?cancelled=true&pnr=${booking.pnr}`;

    try {
      const session = await stripeClient.checkout.sessions.create({
        line_items,
        mode: 'payment', // One-shot payment only
        customer_email: booking.contactEmail,
        client_reference_id: booking.id,
        metadata: {
          bookingId: booking.id,
          pnr: booking.pnr,
          tripType: booking.tripType,
          cabinClass: booking.cabinClass,
          passengerCount: String(passengers.length)
        },
        success_url: successUrl,
        cancel_url: cancelUrl,
      });

      return {
        paymentGateway: 'STRIPE_TEST_SANDBOX',
        isOfflineSimulation: false,
        sessionId: session.id,
        checkoutUrl: session.url,
        successUrl: `${originUrl}/booking/success?pnr=${booking.pnr}&session_id=${session.id}`,
        cancelUrl
      };
    } catch (stripeErr) {
      console.warn('Stripe gateway error in sandbox environment, falling back to simulation:', stripeErr.message);
    }
  }

  // 2. Offline Simulation Fallback (used when STRIPE_SECRET_KEY is missing or Stripe test sandbox is resetting)
  const mockSessionId = `mock_cs_${Date.now()}_${booking.pnr}`;
  const mockCheckoutUrl = `${originUrl}/booking/success?pnr=${booking.pnr}&session_id=${mockSessionId}&mode=mock_sandbox`;
  const fallbackCancelUrl = `${originUrl}/checkout?cancelled=true&pnr=${booking.pnr}`;

  return {
    paymentGateway: 'OFFLINE_LOCAL_SIMULATION',
    isOfflineSimulation: true,
    sessionId: mockSessionId,
    checkoutUrl: mockCheckoutUrl,
    successUrl: mockCheckoutUrl,
    cancelUrl: fallbackCancelUrl,
    notice: 'Stripe Secret Key is pending in .env. Operating in Offline Local Simulation Mode.'
  };
}

module.exports = { createStripeSession, getStripeInstance };
