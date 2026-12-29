// Shared settings for every Optima page. All values are our own assumptions
// for a fictional car park, not measurements.
window.OPTIMA = {
  name: "Optima",
  place: "Demo Mall, Doha",
  siteUrl: "https://eng-adil.github.io/optima/", // the ticket QR code opens this
  openMin: 8 * 60,           // 8:00 am
  closeMin: 20 * 60,         // 8:00 pm
  slotLen: 15,               // minutes
  demoNow: 17 * 60 + 30,     // demo clock starts at 5:30 pm
  carsPerMin: 20,            // cars the exit can clear each minute
  safeShare: 0.9,            // plan for 90% of capacity
  followRate: 0.3,           // estimated share of drivers who use Optima
  graceMin: 5,               // minutes early or late that still count as on time
  walkMin: 5,                // walk from the mall to the car
  parkingFee: 10,            // QR, normal price
  discounts: [               // by how full the slot is
    { below: 0.5, off: 0.5, label: "Half price" },
    { below: 0.8, off: 0.25, label: "Quarter off" },
    { below: 9.9, off: 0.0, label: "Normal price" }
  ],
  demoBookings: {            // slots other drivers have already booked in the demo
    1050: 25, 1065: 155, 1095: 25, 1110: 120, 1125: 15
  },
  rushCars: 800,             // cars in the evening rush (simulation)
  idleLitresPerHour: 1.2,
  co2PerLitre: 2.31          // kg CO2 per litre of petrol
};
