const { Flight, FlightFare, sequelize } = require('../models');

async function cleanDuplicates() {
  const flights = await Flight.findAll({ order: [['createdAt', 'ASC']] });
  const map = new Map();
  const toDelete = [];

  for (const f of flights) {
    const key = `${f.flightNumber}_${f.originAirportCode}_${f.destinationAirportCode}_${new Date(f.scheduledDeparture).getTime()}`;
    if (map.has(key)) {
      toDelete.push(f.id);
    } else {
      map.set(key, f.id);
    }
  }

  console.log('Duplicates found:', toDelete.length);
  if (toDelete.length > 0) {
    await sequelize.transaction(async (t) => {
      await FlightFare.destroy({ where: { flightId: toDelete }, transaction: t });
      await Flight.destroy({ where: { id: toDelete }, transaction: t });
    });
    console.log('Cleaned', toDelete.length, 'duplicate flights from SQLite');
  }
}

cleanDuplicates().catch(console.error);
